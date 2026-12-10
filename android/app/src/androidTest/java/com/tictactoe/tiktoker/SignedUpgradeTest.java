package com.tictactoe.tiktoker;

import static com.tictactoe.tiktoker.ArcadeStartupTest.await;
import static com.tictactoe.tiktoker.ArcadeStartupTest.evaluate;
import static org.junit.Assume.assumeTrue;

import android.os.SystemClock;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class SignedUpgradeTest {
    @Test public void seedOldProfile() throws Exception {
        requireMode("seed");
        try (ActivityScenario<MainActivity> app = ActivityScenario.launch(MainActivity.class)) {
            await(app, "location.origin === 'https://localhost' && !!window.ArcadePortal");
            evaluate(app, """
                (() => {
                    localStorage.setItem('arcade-launcher-v1', JSON.stringify({favorites:['survival']}));
                    localStorage.setItem('arcade-launcher-v1:settings', JSON.stringify({effects:31}));
                    localStorage.setItem('arcade-ttt-v1', JSON.stringify({round:{cells:['X','','','','O','','','',''],turn:'X'}}));
                    localStorage.setItem('after-siren-v1', JSON.stringify({supplies:128,levels:{toolbench:3}}));
                    const open = indexedDB.open('cosmo-match',1);
                    open.onupgradeneeded = () => open.result.createObjectStore('save');
                    open.onsuccess = () => {
                        const db = open.result;
                        const tx = db.transaction('save','readwrite');
                        tx.objectStore('save').put({entries:[{kind:'win',level:1}]},'journey');
                        tx.oncomplete = () => { db.close(); window.upgradeFixtureSaved = true; };
                    };
                })()
                """);
            await(app, "window.upgradeFixtureSaved === true");
            // Chromium batches Local Storage writes before the fixture is copied out of the stopped app.
            SystemClock.sleep(6000);
        }
    }

    @Test public void readsProfileAfterSignedUpgrade() throws Exception {
        requireMode("verify");
        try (ActivityScenario<MainActivity> app = ActivityScenario.launch(MainActivity.class)) {
            await(app, "location.pathname === '/hub/index.html' && !!window.ArcadePortal && !document.querySelector('#loading')");
            evaluate(app, """
                (() => {
                    const open = indexedDB.open('cosmo-match',1);
                    open.onsuccess = () => {
                        const db = open.result;
                        const request = db.transaction('save').objectStore('save').get('journey');
                        request.onsuccess = () => {
                            window.upgradeCosmoRestored = request.result?.entries?.[0]?.level === 1;
                            db.close();
                        };
                    };
                })()
                """);
            await(app, """
                window.upgradeCosmoRestored === true &&
                JSON.parse(localStorage.getItem('arcade-launcher-v1'))?.favorites?.[0] === 'survival' &&
                JSON.parse(localStorage.getItem('arcade-launcher-v1:settings'))?.effects === 31 &&
                JSON.parse(localStorage.getItem('arcade-ttt-v1'))?.round?.cells?.[4] === 'O' &&
                JSON.parse(localStorage.getItem('after-siren-v1'))?.levels?.toolbench === 3
                """);
            evaluate(app, "window.ArcadePortal.command('open', JSON.stringify({id:'survival',entry:'clicker-game.html'}))");
            await(app, "location.pathname === '/siren/index.html' && "
                + "JSON.parse(localStorage.getItem('after-siren-v1'))?.recovery?.rooms?.toolbench === 3");
        }
    }

    private static void requireMode(String mode) {
        assumeTrue(mode.equals(InstrumentationRegistry.getArguments().getString("arcadeUpgrade")));
    }
}
