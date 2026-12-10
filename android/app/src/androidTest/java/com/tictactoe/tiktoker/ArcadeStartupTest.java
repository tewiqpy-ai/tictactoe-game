package com.tictactoe.tiktoker;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.os.SystemClock;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class ArcadeStartupTest {
    @Test public void opensOfflineHubAndAllGameEntryPoints() throws Exception {
        try (ActivityScenario<MainActivity> app = ActivityScenario.launch(MainActivity.class)) {
            app.onActivity(activity -> activity.getBridge().getWebView().setNetworkAvailable(false));
            await(app, "location.pathname === '/hub/index.html' && window.ArcadePortal && "
                + "!!document.querySelector('flt-glass-pane') && !document.querySelector('#loading')");
            assertEquals("\"https://localhost\"", evaluate(app, "location.origin"));
            await(app, "!!window.Capacitor?.Plugins?.AppUpdates");
            evaluate(app, "localStorage.setItem('after-siren-v1', JSON.stringify({ supplies: 120, "
                + "levels: { toolbench: 2 }, updated: Date.now() }))");
            evaluate(app, "location.hash = '/play/ttt'");
            await(app, "location.hash === '#/play/ttt' && !!document.querySelector('flt-glass-pane')");
            evaluate(app, "window.ArcadePortal.command('open', JSON.stringify({id:'survival',entry:'clicker-game.html'}))");
            await(app, "location.pathname === '/siren/index.html' && "
                + "JSON.parse(localStorage.getItem('after-siren-v1')).recovery?.rooms.toolbench === 2 "
                + "&& !!document.querySelector('#gather')");
            evaluate(app, "location.assign('../menu.html')");
            await(app, "location.pathname === '/hub/index.html' && !!window.ArcadePortal");
            evaluate(app, "window.ArcadePortal.command('open', JSON.stringify({id:'cosmo',entry:'cosmo-match/index.html'}))");
            await(app, "location.pathname === '/cosmo-match/index.html' && !!document.querySelector('.hero') "
                + "&& document.querySelector('.launch')?.disabled === false");
            assertEquals("\"https://localhost\"", evaluate(app, "location.origin"));
        }
    }

    private static void await(ActivityScenario<MainActivity> app, String condition) throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 45000;
        do {
            if ("true".equals(evaluate(app, "Boolean(" + condition + ")"))) return;
            SystemClock.sleep(300);
        } while (SystemClock.elapsedRealtime() < deadline);
        throw new AssertionError("WebView did not reach expected state: " + condition
            + ", URL: " + evaluate(app, "location.href")
            + ", page: " + evaluate(app, "document.body?.innerText?.slice(0, 250)"));
    }

    private static String evaluate(ActivityScenario<MainActivity> app, String expression) throws Exception {
        CountDownLatch completed = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        app.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(expression, value -> {
            result.set(value);
            completed.countDown();
        }));
        assertTrue("evaluateJavascript callback was lost", completed.await(5, TimeUnit.SECONDS));
        return result.get();
    }
}
