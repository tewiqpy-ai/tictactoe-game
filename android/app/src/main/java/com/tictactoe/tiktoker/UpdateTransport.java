package com.tictactoe.tiktoker;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.function.BooleanSupplier;
import java.util.function.LongConsumer;
import javax.net.ssl.HttpsURLConnection;

final class UpdateTransport {
    private UpdateTransport() {}

    static final class HttpError extends IOException {
        final int code;
        HttpError(int code) { this.code = code; }
    }

    private static HttpsURLConnection connect(URI initial) throws IOException {
        URI uri = initial;
        for (int attempt = 0; attempt < 6; attempt++) {
            if (!UpdateManifest.trusted(uri)) throw new IOException("Untrusted update URL");
            HttpsURLConnection connection = (HttpsURLConnection) uri.toURL().openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(12000);
            connection.setUseCaches(false);
            connection.setRequestProperty("Accept-Encoding", "identity");
            int status;
            try {
                status = connection.getResponseCode();
            } catch (IOException error) {
                connection.disconnect();
                throw error;
            }
            if (status == 200) return connection;
            String location = connection.getHeaderField("Location");
            connection.disconnect();
            if ((status != 301 && status != 302 && status != 303 && status != 307 && status != 308)
                || location == null) throw new HttpError(status);
            uri = uri.resolve(location);
        }
        throw new IOException("Too many redirects");
    }

    static String metadata() throws IOException {
        HttpsURLConnection connection = connect(UpdateManifest.ENDPOINT);
        try (InputStream input = connection.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            for (int n; (n = input.read(buffer)) != -1;) {
                if (output.size() + n > 64 * 1024) throw new IOException("Manifest too large");
                output.write(buffer, 0, n);
            }
            return new String(output.toByteArray(), StandardCharsets.UTF_8);
        } finally {
            connection.disconnect();
        }
    }

    static boolean download(UpdateManifest update, File output, BooleanSupplier cancelled, LongConsumer progress)
        throws Exception {
        HttpsURLConnection connection = connect(update.apk);
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream input = connection.getInputStream(); FileOutputStream file = new FileOutputStream(output)) {
            long total = 0;
            byte[] buffer = new byte[64 * 1024];
            while (!cancelled.getAsBoolean()) {
                int count = input.read(buffer);
                if (count < 0) break;
                total += count;
                if (total > update.bytes) return false;
                file.write(buffer, 0, count);
                digest.update(buffer, 0, count);
                progress.accept(total);
            }
            if (cancelled.getAsBoolean()) throw new InterruptedIOException();
            return total == update.bytes && MessageDigest.isEqual(digest.digest(), parseHash(update.sha256));
        } finally {
            connection.disconnect();
        }
    }

    private static byte[] parseHash(String hex) {
        byte[] bytes = new byte[32];
        for (int i = 0; i < bytes.length; i++) {
            bytes[i] = (byte) Integer.parseInt(hex.substring(i * 2, i * 2 + 2), 16);
        }
        return bytes;
    }
}
