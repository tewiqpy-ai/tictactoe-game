package com.tictactoe.tiktoker;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.Arrays;
import java.util.HashSet;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

@CapacitorPlugin(name = "AppUpdates")
public final class AppUpdatesPlugin extends Plugin {
    private static final String TAG = "ArcadeUpdates";
    private static final long CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000L;
    private static final long CACHE_LIFETIME_MS = 24 * 60 * 60 * 1000L;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private SharedPreferences preferences;
    private File directory;
    private File readyFile;
    private File partialFile;
    private PackageInfo installed;
    private UpdateManifest update;
    private long checkedAt, lastAttempt = -1, received, bytesPerSecond, downloadStarted, reportedAt;
    private boolean fromPlay;
    private volatile boolean cancelled, destroyed;
    private String status = "idle";
    private String problem = "";

    @Override public void load() {
        Context context = getContext();
        preferences = context.getSharedPreferences("arcade-updater", Context.MODE_PRIVATE);
        checkedAt = preferences.getLong("checkedAt", 0);
        directory = new File(context.getCacheDir(), "updates");
        readyFile = new File(directory, "update.apk");
        partialFile = new File(directory, "download.part");
        delete(partialFile);
        PackageManager manager = context.getPackageManager();
        try {
            installed = manager.getPackageInfo(context.getPackageName(), signingFlags());
            fromPlay = "com.android.vending".equals(Build.VERSION.SDK_INT >= 30
                ? manager.getInstallSourceInfo(context.getPackageName()).getInstallingPackageName()
                : manager.getInstallerPackageName(context.getPackageName()));
        } catch (PackageManager.NameNotFoundException error) {
            Log.w(TAG, "Installation information unavailable");
        }
        long pendingVersion = preferences.getLong("pendingVersion", 0);
        if (installed == null || version(installed) >= pendingVersion
            || System.currentTimeMillis() - readyFile.lastModified() > CACHE_LIFETIME_MS) {
            delete(readyFile);
            preferences.edit().remove("pendingVersion").apply();
        }
        maybeCheck(false);
    }

    @Override protected void handleOnResume() { maybeCheck(false); }

    @Override protected void handleOnDestroy() {
        destroyed = true;
        cancelled = true;
        worker.shutdownNow();
    }

    @PluginMethod public void getState(PluginCall call) { call.resolve(snapshot()); }

    @PluginMethod public void check(PluginCall call) {
        maybeCheck(true);
        call.resolve(snapshot());
    }

    private synchronized void maybeCheck(boolean manual) {
        if (destroyed || installed == null || fromPlay || status.equals("checking") || status.equals("downloading")
            || status.equals("cancelling") || status.equals("ready") || status.equals("installing")) return;
        long now = SystemClock.elapsedRealtime();
        if (!manual && lastAttempt >= 0 && now - lastAttempt < CHECK_INTERVAL_MS) return;
        lastAttempt = now;
        update = null;
        change("checking", "");
        worker.execute(() -> {
            try {
                UpdateManifest result = new UpdateManifest(new JSONObject(UpdateTransport.metadata()), installed.packageName);
                synchronized (this) {
                    if (destroyed) return;
                    persistCheck();
                    if (result.versionCode <= version(installed)) change("current", "");
                    else if (result.minSdk > Build.VERSION.SDK_INT) change("incompatible", "");
                    else {
                        update = result;
                        change("available", "");
                    }
                }
            } catch (Exception error) {
                synchronized (this) {
                    if (destroyed) return;
                    persistCheck();
                    Log.w(TAG, "Update check failed (" + error.getClass().getSimpleName() + ")");
                    change("error", error instanceof UpdateTransport.HttpError ? "metadata" : "check");
                }
            }
        });
    }

    @PluginMethod public synchronized void download(PluginCall call) {
        if (destroyed || update == null || (!status.equals("available") && !status.equals("downloadError"))) {
            call.resolve(snapshot());
            return;
        }
        if (!directory.isDirectory() && !directory.mkdirs()) {
            change("downloadError", "storage");
        } else {
            UpdateManifest selected = update;
            cancelled = false;
            received = bytesPerSecond = reportedAt = 0;
            downloadStarted = SystemClock.elapsedRealtime();
            change("downloading", "");
            worker.execute(() -> download(selected));
        }
        call.resolve(snapshot());
    }

    private void download(UpdateManifest selected) {
        try {
            boolean valid = UpdateTransport.download(selected, partialFile, () -> cancelled,
                bytes -> progress(bytes, selected.bytes));
            if (!cancelled && (!valid || !matchesInstalled(partialFile, selected))) {
                throw new SecurityException("Downloaded APK failed validation");
            }
            synchronized (this) {
                if (destroyed) return;
                if (cancelled) {
                    change("available", "cancelled");
                    return;
                }
                delete(readyFile);
                if (!partialFile.renameTo(readyFile)) throw new IllegalStateException("Cannot finalize APK");
                preferences.edit().putLong("pendingVersion", selected.versionCode).apply();
                change("ready", "");
            }
        } catch (Exception error) {
            synchronized (this) {
                if (destroyed) return;
                if (cancelled) change("available", "cancelled");
                else {
                    Log.w(TAG, "Update download failed (" + error.getClass().getSimpleName() + ")");
                    change("downloadError", error instanceof SecurityException ? "integrity" : "download");
                }
            }
        } finally {
            delete(partialFile);
        }
    }

    private synchronized void progress(long bytes, long total) {
        if (destroyed || cancelled) return;
        received = bytes;
        long now = SystemClock.elapsedRealtime();
        if (now - reportedAt < 300 && bytes < total) return;
        reportedAt = now;
        bytesPerSecond = 1000 * bytes / Math.max(1, now - downloadStarted);
        notifyListeners("stateChanged", snapshot());
    }

    @PluginMethod public synchronized void cancel(PluginCall call) {
        if (status.equals("downloading")) {
            cancelled = true;
            change("cancelling", "");
        } else if (status.equals("ready")) {
            delete(readyFile);
            preferences.edit().remove("pendingVersion").apply();
            change("available", "cancelled");
        }
        call.resolve(snapshot());
    }

    @PluginMethod public void install(PluginCall call) {
        getActivity().runOnUiThread(() -> handoff(call));
    }

    private synchronized void handoff(PluginCall call) {
        if (!status.equals("ready") || !readyFile.isFile()) {
            call.resolve(snapshot());
            return;
        }
        if (!allowedToInstall()) {
            try {
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + installed.packageName));
                startActivityForResult(call, settings, "permissionResult");
            } catch (RuntimeException error) {
                change("ready", "installer");
                call.resolve(snapshot());
            }
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(getContext(), installed.packageName + ".fileprovider", readyFile);
            Intent install = new Intent(Intent.ACTION_INSTALL_PACKAGE, uri)
                .putExtra(Intent.EXTRA_RETURN_RESULT, true)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            change("installing", "");
            startActivityForResult(call, install, "installationResult");
        } catch (RuntimeException error) {
            change("ready", "installer");
            call.resolve(snapshot());
        }
    }

    @ActivityCallback private synchronized void permissionResult(PluginCall call, ActivityResult result) {
        change("ready", allowedToInstall() ? "" : "permission");
        if (call != null) call.resolve(snapshot());
    }

    @ActivityCallback private synchronized void installationResult(PluginCall call, ActivityResult result) {
        if (result.getResultCode() == Activity.RESULT_OK) {
            delete(readyFile);
            preferences.edit().remove("pendingVersion").apply();
            change("current", "");
        } else change("ready", "installerCancelled");
        if (call != null) call.resolve(snapshot());
    }

    private boolean matchesInstalled(File apk, UpdateManifest selected) {
        PackageInfo candidate = getContext().getPackageManager().getPackageArchiveInfo(apk.getAbsolutePath(), signingFlags());
        if (candidate == null || !installed.packageName.equals(candidate.packageName)
            || version(candidate) != selected.versionCode || version(candidate) <= version(installed)
            || !selected.versionName.equals(candidate.versionName) || candidate.applicationInfo == null
            || candidate.applicationInfo.minSdkVersion != selected.minSdk || selected.minSdk > Build.VERSION.SDK_INT) return false;
        if (Build.VERSION.SDK_INT >= 28) {
            if (installed.signingInfo == null || candidate.signingInfo == null) return false;
            Signature[] existing = installed.signingInfo.getApkContentsSigners();
            Signature[] next = candidate.signingInfo.getApkContentsSigners();
            if (sameSignatures(existing, next)) return true;
            Signature[] history = candidate.signingInfo.getSigningCertificateHistory();
            // Android's installer also verifies the lineage and its update capabilities.
            return existing != null && existing.length == 1 && next != null && next.length == 1
                && history != null && Arrays.asList(history).contains(existing[0]);
        }
        return sameSignatures(installed.signatures, candidate.signatures);
    }

    private static boolean sameSignatures(Signature[] installed, Signature[] candidate) {
        return installed != null && candidate != null && installed.length > 0
            && new HashSet<>(Arrays.asList(installed)).equals(new HashSet<>(Arrays.asList(candidate)));
    }

    private boolean allowedToInstall() {
        return Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls();
    }

    private static int signingFlags() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }

    private static long version(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    private void persistCheck() {
        checkedAt = System.currentTimeMillis();
        preferences.edit().putLong("checkedAt", checkedAt).apply();
    }

    private void change(String next, String error) {
        status = next;
        problem = error;
        notifyListeners("stateChanged", snapshot());
    }

    private synchronized JSObject snapshot() {
        JSObject value = new JSObject();
        value.put("status", fromPlay ? "play" : installed == null ? "unknown" : status);
        value.put("problem", problem);
        value.put("lastCheckedAt", checkedAt);
        value.put("versionName", installed == null ? "" : installed.versionName);
        value.put("versionCode", installed == null ? 0 : version(installed));
        value.put("received", received);
        value.put("speed", bytesPerSecond);
        value.put("allowed", allowedToInstall());
        if (update != null) value.put("update", update.details);
        return value;
    }

    private static void delete(File file) {
        if (file.exists() && !file.delete()) Log.w(TAG, "Cannot remove cached update file");
    }
}
