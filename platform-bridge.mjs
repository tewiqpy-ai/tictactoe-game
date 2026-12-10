import { initializeUpdates, updateCommand, updateSnapshot } from './android-updates.mjs';

const key = 'arcade-launcher-v1';
const ids = ['ttt', 'survival', 'cosmo'];
const defaults = { language: 'ru', music: 60, effects: 80, quality: 'medium', fps: 60,
  motion: true, background: true, contrast: false, vibration: true, autoSync: false };
const readLocal = (name) => {
  try { return JSON.parse(localStorage.getItem(name)); } catch { return null; }
};
const writeLocal = (name, value) => localStorage.setItem(name, JSON.stringify(value));
const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const list = value => Array.isArray(value) ? value : [];
function readHub() {
  const saved = record(readLocal(key));
  return { ...saved, favorites: list(saved.favorites).filter(id => ids.includes(id)),
    preferences: list(saved.preferences), recent: record(saved.recent), profile: record(saved.profile) };
}
const ownerKey = key + ':owner';
const autoKey = key + ':auto';
const settingsKey = key + ':settings';
const appRoot = new URL('./', import.meta.url);
let firebasePromise, account, observed = false, syncing;
let cloudStatus = '';

function firebase() {
  firebasePromise ??= import('./firebase-config.js').catch(error => {
    firebasePromise = undefined;
    throw error;
  });
  return firebasePromise;
}

async function observe() {
  const api = await firebase();
  if (!observed) {
    observed = true;
    api.onAuthStateChanged(api.auth, user => {
      account = user;
      notify();
      autoSync();
    });
  }
  await api.auth.authStateReady();
  account = api.auth.currentUser;
  return api;
}

function notify() { globalThis.dispatchEvent(new Event('arcade-change')); }

function updateHub(update) {
  const value = { ...readHub(), ...update };
  writeLocal(key, value);
  notify();
  return value;
}

function cosmoStore(mode, action) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('cosmo-match', 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore('save');
    request.onerror = () => reject(request.error);
    request.onblocked = () => { blocked = true; reject(new Error('storage/blocked')); };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      try {
        const tx = db.transaction('save', mode);
        const value = action(tx.objectStore('save'));
        tx.oncomplete = () => { db.close(); resolve(value.result); };
        tx.onabort = tx.onerror = () => { db.close(); reject(tx.error); };
      } catch (error) {
        db.close();
        reject(error);
      }
    };
  });
}

async function readGame(id) {
  if (id === 'ttt') return readLocal('arcade-ttt-v1');
  if (id === 'survival') {
    const current = readLocal('after-siren-v1');
    const orbit = readLocal('orbit-save-v1');
    const cookies = readLocal('ccSave');
    return current || orbit || cookies ? { current, orbit, cookies } : null;
  }
  if (id === 'cosmo') return await cosmoStore('readonly', store => store.get('journey')) ?? null;
  throw new Error('Unknown game');
}

async function writeGame(id, value) {
  if (id === 'ttt') writeLocal('arcade-ttt-v1', value);
  if (id === 'survival') {
    for (const [field, name] of [['current', 'after-siren-v1'], ['orbit', 'orbit-save-v1'], ['cookies', 'ccSave']]) {
      if (value[field] != null) writeLocal(name, value[field]);
      else localStorage.removeItem(name);
    }
  }
  if (id === 'cosmo') await cosmoStore('readwrite', store => {
    store.put(value, value.account ? 'player:' + value.account : 'guest');
    return store.put(value, 'journey');
  });
}

function progress(id, data) {
  if (id === 'ttt') {
    const history = list(data?.history);
    return { matches: history.length, wins: history.filter(round => round?.result === 'win').length,
      hardWins: history.filter(round => round?.result === 'win' && round.difficulty === 'hard').length,
      savedAt: data?.updated ?? null, inProgress: Boolean(data?.round?.cells && !data.round.completed) };
  }
  if (id === 'survival') {
    const sectors = data?.current ? Object.keys(data.current.completed ?? {}).length : Math.min(12, data?.orbit?.stage ?? 0);
    return { sectors, achievements: Object.keys(data?.current?.recovery?.awards ?? {}).length,
      savedAt: data?.current?.updated ?? data?.orbit?.updated ?? null };
  }
  const wins = new Set(list(data?.entries).filter(entry => entry?.kind === 'win').map(entry => entry.level));
  let next = 1;
  while (wins.has(next) && next < 1000) next++;
  const runs = list(data?.runs);
  const active = runs.find(run => run && run.id === data.active && !run.awarded);
  return { levels: wins.size, savedAt: runs[0]?.updated ?? null, level: active?.level ?? next };
}

let cosmoMetrics = progress('cosmo', null);
let cosmoRead;
let cosmoFetchedAt = 0;
function refreshCosmo() {
  if (cosmoRead || Date.now() - cosmoFetchedAt < 1000) return;
  cosmoRead = readGame('cosmo').then(data => {
    const metrics = progress('cosmo', data);
    if (JSON.stringify(metrics) !== JSON.stringify(cosmoMetrics)) {
      cosmoMetrics = metrics;
      notify();
    }
  }).catch(() => {}).finally(() => {
    cosmoRead = undefined;
    cosmoFetchedAt = Date.now();
  });
}

async function snapshot() {
  const hub = readHub();
  const games = await Promise.all(['ttt', 'survival'].map(async id => [id, progress(id, await readGame(id).catch(() => null))]));
  refreshCosmo();
  const ttt = record(readLocal('arcade-ttt-v1'));
  return JSON.stringify({ ...hub, settings: { ...defaults, ...hub.settings, ...readLocal(settingsKey),
    autoSync: Boolean(account && readLocal(autoKey) === account.uid) }, games: { ...Object.fromEntries(games), cosmo: cosmoMetrics },
    ttt: { ...ttt, history: list(ttt.history), round: record(ttt.round) }, online: navigator.onLine, cloudStatus,
    app: updateSnapshot(),
    hasBackup: Boolean(account && Object.keys(localStorage).some(name => name.startsWith(key + ':backup:' + account.uid + ':'))),
    account: account ? { name: account.displayName, email: account.email, photo: account.photoURL } : null });
}

function nativeAuth() { return globalThis.Capacitor?.Plugins?.FirebaseAuthentication; }

async function credential(api) {
  const plugin = nativeAuth();
  if (!plugin) throw new Error('Native Firebase plugin unavailable');
  const result = await plugin.signInWithGoogle();
  return api.GoogleAuthProvider.credential(result.credential?.idToken, result.credential?.accessToken);
}

async function login() {
  const api = await observe();
  if (globalThis.Capacitor?.isNativePlatform()) {
    await api.signInWithCredential(api.auth, await credential(api));
  } else {
    await api.signInWithPopup(api.auth, api.googleProvider);
  }
}

async function logout() {
  const api = await observe();
  await api.signOut(api.auth);
  await nativeAuth()?.signOut().catch(() => {});
  cloudStatus = '';
  notify();
}

async function digest(value) {
  if (value == null) return '';
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function sync(mode) {
  if (syncing) return syncing;
  syncing = performSync(mode).finally(() => { syncing = null; });
  return syncing;
}

async function performSync(mode) {
  const api = await observe();
  const uid = api.auth.currentUser?.uid;
  if (!uid) throw new Error('auth/required');
  const owner = readLocal(ownerKey);
  if (owner && owner !== uid) throw new Error('save/account-mismatch');
  const ledgerKey = key + ':sync:' + uid;
  const ledger = readLocal(ledgerKey) ?? {};
  const read = id => id === 'hub' ? readLocal(key) : readGame(id);
  const conflicts = [];
  for (const id of [...ids, 'hub']) {
    const ref = api.doc(api.db, 'users', uid, 'launcher_saves', id);
    const current = await read(id);
    const hash = await digest(current);
    const result = await api.runTransaction(api.db, async tx => {
      const document = (await tx.get(ref)).data();
      const remote = document?.digest ?? '';
      if (remote === hash) return { hash };
      if (remote && (mode === 'restore' || !hash || hash === ledger[id])) {
        return { hash: remote, payload: JSON.parse(document.payload) };
      }
      if (mode === 'restore') return { hash };
      if (remote && remote !== ledger[id]) return { conflict: true };
      if (!hash) return { hash };
      const payload = JSON.stringify(current);
      if (new TextEncoder().encode(payload).length > 950_000) throw new Error('save/size-limit');
      tx.set(ref, { schema: 1, digest: hash, payload, updatedAt: api.serverTimestamp() });
      return { hash };
    });
    if (result.conflict) { conflicts.push(id); continue; }
    if (result.payload !== undefined) {
      const latest = await read(id);
      if (await digest(latest) !== hash || api.auth.currentUser?.uid !== uid) {
        conflicts.push(id);
        continue;
      }
      if (latest) writeLocal(key + ':backup:' + uid + ':' + id, latest);
      if (id === 'hub') writeLocal(key, result.payload);
      else await writeGame(id, result.payload);
    }
    ledger[id] = result.hash;
    writeLocal(ledgerKey, ledger);
  }
  writeLocal(ownerKey, uid);
  cloudStatus = conflicts.length ? 'conflict' : 'synced';
  notify();
  return cloudStatus;
}

function autoSync() {
  if (account && navigator.onLine && readLocal(autoKey) === account.uid) {
    void sync('sync').catch(() => { cloudStatus = 'error'; notify(); });
  }
}

async function removeAccount() {
  const api = await observe();
  const user = api.auth.currentUser;
  if (!user) throw new Error('auth/required');
  if (globalThis.Capacitor?.isNativePlatform()) {
    await api.reauthenticateWithCredential(user, await credential(api));
  } else {
    await api.reauthenticateWithPopup(user, api.googleProvider);
  }
  for (const name of ['launcher_saves', 'games']) {
    const collection = api.collection(api.db, 'users', user.uid, name);
    for (;;) {
      const docs = await api.getDocs(api.query(collection, api.limit(200)));
      if (docs.empty) break;
      const batch = api.writeBatch(api.db);
      docs.forEach(document => batch.delete(document.ref));
      await batch.commit();
    }
  }
  await api.deleteDoc(api.doc(api.db, 'users', user.uid));
  await api.deleteUser(user);
  if (readLocal(autoKey) === user.uid) localStorage.removeItem(autoKey);
  if (readLocal(ownerKey) === user.uid) localStorage.removeItem(ownerKey);
  for (const name of Object.keys(localStorage)) {
    if (name.startsWith(key + ':backup:' + user.uid + ':') || name === key + ':sync:' + user.uid) {
      localStorage.removeItem(name);
    }
  }
  await nativeAuth()?.signOut().catch(() => {});
}

async function restoreBackup() {
  if (!account) throw new Error('auth/required');
  for (const id of [...ids, 'hub']) {
    const name = key + ':backup:' + account.uid + ':' + id;
    const value = readLocal(name);
    if (value == null) continue;
    const current = id === 'hub' ? readLocal(key) : await readGame(id);
    if (id === 'hub') writeLocal(key, value);
    else await writeGame(id, value);
    if (current == null) localStorage.removeItem(name);
    else writeLocal(name, current);
  }
  cloudStatus = '';
  notify();
}

async function command(action, raw) {
  try {
    const args = JSON.parse(raw);
    const hub = readHub();
    switch (action) {
      case 'session': await observe(); break;
      case 'updateCheck': case 'updateOpen': await updateCommand(action); break;
      case 'login': await login(); break;
      case 'logout': await logout(); break;
      case 'sync': case 'restore': await sync(action); break;
      case 'restoreBackup': await restoreBackup(); break;
      case 'removeAccount': await removeAccount(); break;
      case 'favorite': updateHub({ favorites: hub.favorites.includes(args.id)
        ? hub.favorites.filter(id => id !== args.id) : [...hub.favorites, args.id] }); break;
      case 'preferences': updateHub({preferences: args.values}); break;
      case 'profile': updateHub({profile: {...hub.profile, ...args}}); break;
      case 'settings': {
        const { autoSync: enabled, ...values } = args;
        if (enabled === true) {
          if (!account) throw new Error('auth/required');
          await sync('sync');
          writeLocal(autoKey, account.uid);
        } else if (enabled === false) localStorage.removeItem(autoKey);
        if (Object.keys(values).length) writeLocal(settingsKey, {...readLocal(settingsKey), ...values});
        notify();
        break;
      }
      case 'visit': updateHub({recent: {...hub.recent, [args.id]: Date.now()}}); break;
      case 'ttt': writeLocal('arcade-ttt-v1', { ...args, updated: Date.now() }); notify(); autoSync(); break;
      case 'open': {
        const path = args.entry;
        if (typeof path !== 'string' || !/^(?:[\w-]+\/)*[\w-]+(?:\/|\.html)$/.test(path)) {
          throw new Error('launcher/invalid-entry');
        }
        updateHub({recent: {...hub.recent, [args.id]: Date.now()}});
        if (args.id === 'cosmo') sessionStorage.setItem('arcade-launcher-return', new URL('hub/index.html', appRoot).href);
        location.assign(new URL(path.endsWith('/') ? path + 'index.html' : path, appRoot));
        break;
      }
      case 'clearSettings': writeLocal(settingsKey, defaults); localStorage.removeItem(autoKey); notify(); break;
      case 'legacy': location.assign(new URL('legacy-menu.html', appRoot)); break;
      case 'legacyHistory': location.assign(new URL('history.html', appRoot)); break;
      default: throw new Error('launcher/unknown-command');
    }
    return JSON.stringify({ ok: true, cloudStatus });
  } catch (error) {
    return JSON.stringify({ ok: false, error: error.code ?? error.message ?? 'launcher/error' });
  }
}

globalThis.ArcadePortal = { snapshot, command };
initializeUpdates(notify);
for (const name of ['pageshow', 'online', 'offline', 'storage']) {
  globalThis.addEventListener(name, () => { notify(); if (name !== 'offline') autoSync(); });
}
globalThis.addEventListener('focus', notify);
