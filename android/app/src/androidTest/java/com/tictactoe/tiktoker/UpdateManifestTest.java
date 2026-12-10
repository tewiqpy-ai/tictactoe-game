package com.tictactoe.tiktoker;

import static org.junit.Assert.*;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.net.URI;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class UpdateManifestTest {
    @Test public void checksStableMetadataAndHttpsRedirectPolicy() throws Exception {
        JSONObject data = new JSONObject()
            .put("channel", "stable").put("applicationId", "com.tictactoe.tiktoker")
            .put("versionName", "1.4.0").put("versionCode", 11).put("minSdk", 24)
            .put("bytes", 25000000).put("sha256", "a".repeat(64))
            .put("url", "https://github.com/" + UpdateManifest.REPOSITORY + "/releases/download/v1.4.0/app-release.apk")
            .put("name", "v1.4.0").put("releasedAt", "2026-12-10T00:00:00Z")
            .put("compatibility", "Android 7+").put("notes", "Local startup");
        assertEquals(11, new UpdateManifest(data, "com.tictactoe.tiktoker").versionCode);
        assertThrows(IllegalArgumentException.class, () -> new UpdateManifest(data, "foreign.package"));
        data.put("channel", "preview");
        assertThrows(IllegalArgumentException.class, () -> new UpdateManifest(data, "com.tictactoe.tiktoker"));
        assertTrue(UpdateManifest.trusted(UpdateManifest.ENDPOINT));
        assertTrue(UpdateManifest.trusted(URI.create("https://release-assets.githubusercontent.com/asset?token=example")));
        assertFalse(UpdateManifest.trusted(URI.create("http://github.com/tewiqpy-ai/tictactoe-game/releases/latest")));
        assertFalse(UpdateManifest.trusted(URI.create("https://github.com.attacker.invalid/release")));
        assertFalse(UpdateManifest.trusted(URI.create("https://github.com/tewiqpy-ai/other/releases/latest")));
    }
}
