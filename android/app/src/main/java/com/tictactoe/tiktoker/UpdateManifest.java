package com.tictactoe.tiktoker;

import java.net.URI;
import java.util.Arrays;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

final class UpdateManifest {
    static final String REPOSITORY = "tewiqpy-ai/tictactoe-game";
    static final URI ENDPOINT = URI.create("https://github.com/" + REPOSITORY + "/releases/latest/download/update.json");
    static final long MAX_APK_BYTES = 250L * 1024 * 1024;
    private static final List<String> HOSTS = Arrays.asList(
        "github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"
    );

    final String versionName;
    final long versionCode;
    final int minSdk;
    final long bytes;
    final String sha256;
    final URI apk;
    final JSONObject details;

    UpdateManifest(JSONObject value, String packageName) throws JSONException {
        versionName = value.getString("versionName");
        versionCode = value.getLong("versionCode");
        minSdk = value.getInt("minSdk");
        bytes = value.getLong("bytes");
        sha256 = value.getString("sha256");
        apk = URI.create(value.getString("url"));
        String apkPath = "/" + REPOSITORY + "/releases/download/v" + versionName + "/app-release.apk";
        if (!"stable".equals(value.getString("channel")) || !packageName.equals(value.getString("applicationId"))
            || !versionName.matches("[0-9]+\\.[0-9]+\\.[0-9]+") || versionCode < 1
            || minSdk < 1 || bytes < 1 || bytes > MAX_APK_BYTES || !sha256.matches("[a-f0-9]{64}")
            || !apk.equals(URI.create("https://github.com" + apkPath))
            || value.getString("name").trim().isEmpty() || value.getString("releasedAt").trim().isEmpty()
            || value.getString("compatibility").trim().isEmpty() || value.getString("notes").length() > 16000) {
            throw new IllegalArgumentException("Invalid update metadata");
        }
        details = value;
    }

    static boolean trusted(URI uri) {
        if (!"https".equals(uri.getScheme()) || uri.getRawUserInfo() != null || uri.getRawFragment() != null
            || (uri.getPort() != -1 && uri.getPort() != 443) || uri.getHost() == null || !HOSTS.contains(uri.getHost())) {
            return false;
        }
        return !"github.com".equals(uri.getHost()) || (uri.normalize().equals(uri)
            && uri.getRawPath().startsWith("/" + REPOSITORY + "/releases/"));
    }
}
