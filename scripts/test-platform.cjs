const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { after, before, test } = require('node:test');
const { chromium, devices } = require('playwright');
const { serve } = require('./serve-platform.cjs');
const { server: capacitorServer } = require('../capacitor.config.json');

const server = createServer(serve);
let browser, base;

before(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/tictactoe-game/`;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server.close();
});

async function app(page, url = 'hub/', touch = false) {
  await page.goto(base + url);
  await page.locator('flt-glass-pane').waitFor({ state: 'attached' });
  await page.waitForFunction(() => !document.querySelector('#loading'));
  const accessibility = page.getByRole('button', { name: 'Enable accessibility' });
  if (touch) {
    if (await accessibility.count()) await accessibility.tap({ force: true });
  } else {
    await page.evaluate(() => document.querySelector('flt-semantics-placeholder')?.click());
  }
}

const bridge = (page, action, args = {}) => page.evaluate(
  async ([name, value]) => JSON.parse(await window.ArcadePortal.command(name, JSON.stringify(value))), [action, args]);
const snapshot = page => page.evaluate(async () => JSON.parse(await window.ArcadePortal.snapshot()));

async function artworkBrightness(page) {
  const screenshot = await page.screenshot({ scale: 'css' });
  return page.evaluate(async encoded => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + encoded;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(270, 205, 95, 55).data;
    return pixels.filter((_, index) => index % 4 === 2).reduce((sum, channel) => sum + channel, 0) / (pixels.length / 4);
  }, screenshot.toString('base64'));
}

async function assertArtwork(page) {
  for (let attempt = 0; attempt < 8; attempt++) {
    if (await artworkBrightness(page) > 28) return;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.fail('the hero art must remain visible behind the shader');
}

async function assertMobileScroll(page, context) {
  const cdp = await context.newCDPSession(page);
  const header = () => page.screenshot({clip: {x: 12, y: 14, width: 325, height: 80}, scale: 'css'});
  const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: y == null ? [] : [{x: 210, y}],
  });
  async function drag(from, to) {
    await touch('touchStart', from);
    for (let step = 1; step <= 8; step++) {
      await touch('touchMove', from + (to - from) * step / 8);
      await new Promise(resolve => setTimeout(resolve, 35));
    }
  }
  try {
    const top = await header();
    await drag(230, 510);
    assert((await header()).equals(top), 'pulling past the top keeps the header in place');
    await touch('touchEnd');

    await drag(370, 140);
    await touch('touchEnd');
    assert(!(await header()).equals(top), 'a swipe still scrolls down through the catalog');

    await drag(170, 680);
    await touch('touchEnd');
    assert((await header()).equals(top), 'the catalog can scroll back to the top');
    assert.equal(await page.evaluate(() => window.scrollY), 0);
  } finally { await cdp.detach(); }
}

test('desktop menu, favorites, genre preferences, Flame game and round recovery', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  try {
    await app(page, 'menu.html');
    await page.getByRole('button', { name: 'Следующая игра' }).click();
    await page.getByText('После сирены', { exact: false }).first().waitFor();
    assert.match(page.url(), /\/hub\/index\.html$/);
    await page.getByRole('button', { name: 'В избранное', exact: true }).first().click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('arcade-launcher-v1'))?.favorites.length === 1);
    await page.getByRole('button', { name: 'Избранное', exact: true }).click();
    await page.waitForURL('**/hub/index.html#/favorites');
    assert.equal((await snapshot(page)).favorites.length, 1);
    await bridge(page, 'preferences', { values: ['puzzle'] });
    await bridge(page, 'settings', { language: 'en', motion: false });
    await app(page, 'hub/#/play/ttt');
    await page.getByRole('button', { name: 'New match' }).click();
    await page.getByRole('button', { name: 'Cell 5', exact: true }).click();
    await page.waitForFunction(() => {
      const round = JSON.parse(localStorage.getItem('arcade-ttt-v1'))?.round;
      return round?.turn === 'X' && round.cells.filter(Boolean).length === 2;
    });
    const round = (await snapshot(page)).ttt.round;
    assert.equal(round.cells[4], 'X');
    await page.reload();
    await page.locator('flt-glass-pane').waitFor({ state: 'attached' });
    await page.evaluate(() => document.querySelector('flt-semantics-placeholder')?.click());
    await page.getByRole('button', { name: 'Reset match' }).waitFor();
    assert.deepEqual((await snapshot(page)).ttt.round, round);
    await page.getByRole('button', { name: 'About the game' }).click();
    await page.getByRole('button', { name: 'Match history' }).click();
    await page.getByText('Matches in the new version', { exact: false }).waitFor();
  } finally { await context.close(); }
});

test('mobile layout, preserved legacy save and offline launch from the Pages subdirectory', async () => {
  const context = await browser.newContext(devices['Pixel 7']);
  const page = await context.newPage();
  try {
    await app(page);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await assertArtwork(page);
    await assertMobileScroll(page, context);
    await page.evaluate(() => localStorage.setItem('after-siren-v1', JSON.stringify({ completed: { preserved: 42 } })));
    assert.equal((await snapshot(page)).games.survival.sectors, 1);
    await context.setOffline(true);
    await page.reload();
    await page.locator('flt-glass-pane').waitFor({ state: 'attached' });
    await page.waitForFunction(() => !document.querySelector('#loading'));
    assert.equal((await snapshot(page)).online, false);
    assert.equal(await page.evaluate(() => innerWidth), 412);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 412);
    await page.evaluate(() => window.ArcadePortal.command('open', JSON.stringify({id:'cosmo',entry:'cosmo-match/'})));
    await page.waitForURL('**/cosmo-match/index.html');
    await page.getByRole('link', {name:'Все игры'}).waitFor();
    await page.getByRole('link', {name:'Все игры'}).click();
    await page.waitForURL('**/hub/index.html');
    await page.locator('flt-glass-pane').waitFor({ state: 'attached' });
    assert((await snapshot(page)).recent.cosmo > 0);
    await page.goto(base + 'clicker-game.html');
    await page.getByRole('heading', { name: 'Заброшенное укрытие' }).waitFor();
    await page.getByRole('link', { name: /Все игры/ }).first().click();
    await page.waitForURL('**/hub/index.html');
  } finally { await context.close(); }
});

test('Android entry, all game launches and returns work with Capacitor directory routing', async () => {
  const context = await browser.newContext({...devices['Pixel 7'], serviceWorkers: 'block'});
  const errors = [];
  const directoryRequests = [];
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await context.route(url => url.origin === new URL(base).origin, route => {
    const url = new URL(route.request().url());
    if (route.request().isNavigationRequest() && /\/(hub|cosmo-match|siren)\/$/.test(url.pathname)) {
      directoryRequests.push(url.pathname);
      return route.fulfill({ path: 'www/index.html', contentType: 'text/html' });
    }
    return route.continue();
  });
  try {
    await app(page, capacitorServer.appStartPath.slice(1), true);
    await app(page, 'hub/index.html#/game/ttt', true);
    await page.getByRole('button', { name: 'Играть', exact: true }).tap();
    await page.getByRole('button', { name: 'Новая партия' }).tap();
    await page.getByRole('button', { name: 'Клетка 5', exact: true }).tap();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('arcade-ttt-v1'))?.round?.cells[4] === 'X');
    await app(page, 'hub/index.html#/game/survival', true);
    await page.getByRole('button', { name: 'Играть', exact: true }).tap();
    await page.getByRole('heading', { name: 'Заброшенное укрытие' }).waitFor();
    await page.getByRole('link', { name: 'Все игры' }).tap();
    await page.waitForURL('**/hub/index.html');
    await app(page, 'hub/index.html#/game/cosmo', true);
    await page.getByRole('button', { name: 'Играть', exact: true }).tap();
    await page.waitForURL('**/cosmo-match/index.html');
    for (const name of ['Карта', 'Задания', 'Награды', 'Ангар', 'Инвентарь']) {
      assert.equal(await page.getByRole('button', { name, exact: true }).count(), 1);
    }
    await page.getByRole('link', { name: 'Все игры' }).tap();
    await page.waitForURL('**/hub/index.html');
    assert.deepEqual(directoryRequests, []);
    assert.deepEqual(errors, []);
    assert.equal(context.pages().length, 1);
  } finally { await context.close(); }
});

test('mock cloud round-trip, conflict, restore and recovery of the displaced copy', async () => {
  const documents = new Map();
  const adapter = `
    export const auth={currentUser:{uid:'player',displayName:'QA Player'},authStateReady:async()=>{}};
    export const db={}; export const doc=(db,...path)=>path.join('/');
    export const onAuthStateChanged=(auth, callback)=>{callback(auth.currentUser)};
    export const serverTimestamp=()=>0;
    export async function runTransaction(db, callback) {
      const updates=[];
      const result=await callback({
        async get(path) { const value=await window.readCloud(path); return {data:()=>value}; },
        set(path,data) { updates.push(window.writeCloud(path,data)); },
      });
      await Promise.all(updates);
      return result;
    }
  `;
  async function player() {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    await context.exposeBinding('readCloud', (_, path) => documents.get(path) ?? null);
    await context.exposeBinding('writeCloud', (_, path, data) => documents.set(path, data) && true);
    await context.route('**/firebase-config.js', route => route.fulfill({ contentType: 'text/javascript', body: adapter }));
    const page = await context.newPage();
    await app(page);
    await bridge(page, 'session');
    return { context, page };
  }
  const one = await player();
  const two = await player();
  try {
    await bridge(one.page, 'favorite', { id: 'survival' });
    assert.equal((await bridge(one.page, 'sync')).cloudStatus, 'synced');
    await bridge(two.page, 'favorite', { id: 'cosmo' });
    assert.equal((await bridge(two.page, 'sync')).cloudStatus, 'conflict');
    assert.deepEqual((await snapshot(two.page)).favorites, ['cosmo']);
    assert.equal((await bridge(two.page, 'restore')).cloudStatus, 'synced');
    assert.deepEqual((await snapshot(two.page)).favorites, ['survival']);
    assert.equal((await snapshot(two.page)).hasBackup, true);
    assert.equal((await bridge(two.page, 'restoreBackup')).ok, true);
    assert.deepEqual((await snapshot(two.page)).favorites, ['cosmo']);
  } finally { await one.context.close(); await two.context.close(); }
});

test('After the Siren migrates a shelter and persists mobile play through a reload', async () => {
  const context = await browser.newContext(devices['Pixel 7']);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await context.addInitScript(() => {
    if (localStorage.getItem('after-siren-v1')) return;
    localStorage.setItem('after-siren-v1', JSON.stringify({
      supplies: 120, intel: 3, levels: { toolbench: 2 },
      completed: { courtyard: Date.now() }, updated: Date.now(),
    }));
  });
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('after-siren-v1')));
  const mobile = page.locator('#phone-nav');
  try {
    await page.goto(base + 'clicker-game.html');
    await page.waitForURL('**/siren/index.html');
    await page.getByRole('heading', { name: 'Восстановленное убежище' }).waitFor();
    assert.equal((await stored()).recovery.rooms.toolbench, 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const map = await page.locator('#scene').boundingBox();
    const cameraControls = await page.getByRole('group', { name: 'Камера' }).boundingBox();
    assert(cameraControls.y >= map.y + map.height, 'mobile zoom controls stay below the room markers');
    await page.getByRole('button', { name: 'Собрать металлолом' }).tap();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('after-siren-v1'))?.recovery?.stats?.clicks === 1);
    await page.goto(base + 'siren/index.html#build');
    await page.waitForURL('**/siren/index.html#production');
    await page.getByRole('heading', { name: 'Производство' }).waitFor();
    assert.equal(await mobile.getByRole('button', { name: 'Производство' }).count(), 1);
    await mobile.getByRole('button', { name: 'Ещё' }).tap();
    assert.equal(await page.getByRole('dialog').getByRole('button', { name: 'Строительство' }).count(), 0);
    await page.getByRole('dialog').getByRole('button', { name: 'Закрыть' }).tap();
    const generator = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Генераторная' }) });
    await generator.getByRole('button', { name: 'Улучшить ×1' }).tap();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('after-siren-v1'))?.recovery?.rooms?.generator === 1);
    await mobile.getByRole('button', { name: 'Экспедиции' }).tap();
    await page.getByRole('button', { name: 'Отправить группу' }).tap();
    await page.locator('#mission-time').waitFor();
    await page.reload();
    await page.locator('#mission-time').waitFor();
    assert.equal((await stored()).recovery.mission.id, 'homes');
    await mobile.getByRole('button', { name: 'Ещё' }).tap();
    await page.getByRole('dialog').getByRole('button', { name: 'Инвентарь' }).tap();
    await page.getByLabel('Поиск').fill('контейнер');
    await page.getByRole('button', { name: /Контейнер/ }).tap();
    await page.getByRole('button', { name: 'Использовать' }).tap();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('after-siren-v1'))?.recovery?.items?.cache === 0);
    assert.equal((await stored()).completed.courtyard > 0, true);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('After the Siren outputs Web Audio offline, bounds rapid cues and resumes the same score', async () => {
  const context = await browser.newContext(devices['Pixel 7']);
  await context.addInitScript(() => {
    const makeLimiter = AudioContext.prototype.createWaveShaper;
    const makeSource = AudioContext.prototype.createBufferSource;
    const probe = window.shelterAudio = { loops: [], effects: [], active: 0, peakVoices: 0 };
    AudioContext.prototype.createWaveShaper = function () {
      const limiter = makeLimiter.call(this);
      probe.context = this;
      const meter = this.createAnalyser();
      limiter.connect(meter);
      const samples = new Float32Array(meter.fftSize);
      probe.peak = () => {
        meter.getFloatTimeDomainData(samples);
        return samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
      };
      return limiter;
    };
    AudioContext.prototype.createBufferSource = function () {
      const source = makeSource.call(this);
      const start = source.start.bind(source);
      source.start = (...args) => {
        if (source.loop) probe.loops.push({ duration: source.loopEnd, start: args[0] });
        else {
          probe.effects.push({ time: args[0], offset: args[1] });
          probe.peakVoices = Math.max(probe.peakVoices, ++probe.active);
          source.addEventListener('ended', () => probe.active--);
        }
        return start(...args);
      };
      return source;
    };
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(base + 'siren/index.html');
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    const gather = page.getByRole('button', { name: 'Собрать металлолом' });
    await gather.waitFor();
    assert.equal(await page.evaluate(() => !!window.shelterAudio.context), false);
    await gather.tap();
    await page.waitForFunction(() => shelterAudio.loops.length === 11 && shelterAudio.peak() > .001);

    await page.evaluate(() => {
      for (let i = 0; i < 50; i++) document.querySelector('#gather').click();
    });
    await page.waitForFunction(() => shelterAudio.effects.some(cue => cue.offset === 0));
    const production = page.getByRole('button', { name: 'Производство', exact: true });
    const science = page.getByRole('button', { name: 'Исследования', exact: true });
    for (let i = 0; i < 3; i++) {
      await production.tap();
      await science.tap();
    }
    const playback = await page.evaluate(() => ({
      loops: shelterAudio.loops, effects: shelterAudio.effects, peakVoices: shelterAudio.peakVoices,
    }));
    assert.equal(playback.loops.length, 11);
    const score = playback.loops.filter(loop => loop.duration === 224);
    assert.equal(score.length, 4, JSON.stringify(playback.loops));
    assert.equal(new Set(score.map(loop => loop.start)).size, 1);
    assert(playback.peakVoices <= 4);
    const clicks = playback.effects.filter(cue => cue.offset === 0);
    assert(clicks.every((cue, i) => i === 0 || cue.time - clicks[i - 1].time >= .169));

    await page.getByRole('button', { name: 'Ещё' }).tap();
    await page.getByRole('dialog').getByRole('button', { name: 'Настройки' }).tap();
    const sliders = page.getByRole('slider');
    assert.deepEqual(await sliders.evaluateAll(inputs => inputs.map(input => Number(input.value))), [50, 35, 25, 20, 15]);
    await page.getByRole('slider', { name: 'Общая громкость' }).press('Home');
    await page.getByRole('checkbox', { name: 'Мягкий звук' }).check();
    await page.waitForFunction(() => shelterAudio.peak() < .00001);
    await page.waitForFunction(() => {
      const settings = JSON.parse(localStorage.getItem('after-siren-v1')).recovery.settings;
      return settings.master === 0 && settings.softAudio;
    });
    await page.reload();
    await page.getByRole('slider', { name: 'Общая громкость' }).press('End');
    await page.waitForFunction(() => shelterAudio.loops.length === 11 && shelterAudio.peak() > .001);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForFunction(() => shelterAudio.context.state === 'suspended');
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForFunction(() => shelterAudio.context.state === 'running' && shelterAudio.peak() > .001);
    assert.equal(await page.evaluate(() => shelterAudio.loops.length), 11);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('Android update dialog handles progress, cancel, retry and installer permission', async () => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(() => {
    let listeners = [];
    let state = { status: 'idle', versionName: '1.4.0', versionCode: 11, received: 0, speed: 0, allowed: false };
    const update = { versionName: '1.4.1', versionCode: 12, bytes: 10485760,
      notes: '<img src=x onerror=alert(1)>', compatibility: 'Android 7+' };
    const change = value => {
      state = { ...state, ...value };
      for (const listener of listeners) listener(state);
      return state;
    };
    window.setNativeUpdate = change;
    window.Capacitor = { isNativePlatform: () => true, Plugins: { AppUpdates: {
      addListener: async (_name, listener) => { listeners.push(listener); },
      getState: async () => state,
      check: async () => change({ status: 'available', update, lastCheckedAt: Date.now() }),
      download: async () => change({ status: 'downloading', problem: '', received: 5242880, speed: 2097152 }),
      cancel: async () => change({ status: 'available', problem: 'cancelled' }),
      install: async () => state.allowed
        ? change({ status: 'current', update: null, problem: '' })
        : change({ status: 'ready', allowed: true, problem: '' }),
    } } };
  });
  const page = await context.newPage();
  try {
    await app(page, 'hub/index.html#/settings/about');
    await page.getByRole('button', { name: 'Проверить обновления' }).click();
    const dialog = page.getByRole('dialog', { name: 'Доступно обновление' });
    await dialog.getByText('1.4.0 → 1.4.1 · 10 МБ').waitFor();
    assert.equal(await dialog.locator('img').count(), 0);
    await dialog.getByRole('button', { name: 'Обновить', exact: true }).click();
    await dialog.getByText('50% · 5 МБ из 10 МБ · 2 МБ/с').waitFor();
    await dialog.getByRole('button', { name: 'Отменить' }).click();
    await dialog.getByText('Загрузка отменена.').waitFor();
    await dialog.getByRole('button', { name: 'Обновить', exact: true }).click();
    await page.evaluate(() => window.setNativeUpdate({ status: 'downloadError', problem: 'download' }));
    await dialog.getByRole('button', { name: 'Повторить загрузку' }).click();
    await page.evaluate(() => window.setNativeUpdate({ status: 'ready' }));
    await dialog.getByRole('button', { name: 'Настройки Android' }).click();
    await dialog.getByRole('button', { name: 'Установить', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.getByText(/Установлена последняя версия/).first().waitFor();
  } finally { await context.close(); }
});
