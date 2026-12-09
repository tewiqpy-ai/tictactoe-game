const container = document.getElementById('auth-container');
const feedback = container.querySelector('.auth-status');
const historyStatus = document.getElementById('history-status');
const historyList = document.getElementById('game-list');
const historyStats = document.getElementById('history-stats');
const profileNoticeKey = 'arcade-profile-notice-dismissed';
const cancelCodes = new Set([
  'auth/popup-closed-by-user', 'auth/cancelled-popup-request'
]);
const authErrors = {
  'auth/popup-blocked': 'Разреши всплывающие окна для этого сайта и повтори вход.',
  'auth/unauthorized-domain': 'Этот адрес пока не добавлен в разрешённые домены Firebase.',
  'auth/operation-not-allowed': 'Вход через Google пока не включён в Firebase.',
  'auth/network-request-failed': 'Не удалось связаться с Google. Проверь подключение и повтори вход.',
  'auth/account-exists-with-different-credential': 'Для этого адреса уже используется другой способ входа.'
};

let firebase;
let currentUser = null;
let historyRequest = 0;
let profileNoticeDismissed = false;

async function initAuth() {
  try {
    firebase = await import('./firebase-config.js');
    firebase.onAuthStateChanged(firebase.auth, (user) => {
      currentUser = user;
      setFeedback('');
      renderAccount(user);
      if (historyStatus) void loadHistory(user);
      if (user) void ensureProfile(user);
    }, showUnavailable);
  } catch (error) {
    showUnavailable(error);
  }
}

function showUnavailable(error) {
  console.error('Firebase initialization failed:', error.code || error.name);
  if (!container.querySelector('.auth-login')) renderAccount(null);
  const retry = container.querySelector('.auth-login');
  retry.disabled = false;
  retry.textContent = 'Повторить подключение';
  retry.onclick = () => window.location.reload();
  setFeedback('Сервис входа временно недоступен. Проверь подключение.');
  if (historyStatus) historyStatus.textContent = 'Не удалось подключиться к сервису истории.';
}

function setFeedback(message, dismissProfileNotice = false) {
  feedback.replaceChildren();
  feedback.hidden = !message;
  if (!message) return;
  const text = document.createElement('span');
  text.textContent = message;
  feedback.append(text);
  if (!dismissProfileNotice) return;

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'auth-status-close';
  close.setAttribute('aria-label', 'Закрыть уведомление о профиле');
  close.textContent = '×';
  close.onclick = () => {
    profileNoticeDismissed = true;
    try {
      localStorage.setItem(profileNoticeKey, 'true');
    } catch {
      // The dismissal still applies while this page is open.
    }
    setFeedback('');
    container.querySelector('summary')?.focus();
  };
  feedback.append(close);
}

function isProfileNoticeDismissed() {
  try {
    return profileNoticeDismissed || localStorage.getItem(profileNoticeKey) === 'true';
  } catch {
    return profileNoticeDismissed;
  }
}

function renderAccount(user) {
  const button = document.createElement('button');
  button.type = 'button';
  if (!user) {
    button.className = 'auth-login';
    button.textContent = 'Войти через Google';
    button.onclick = () => runAuthAction(button, login);
    container.replaceChildren(button, feedback);
    return;
  }

  const account = document.createElement('details');
  account.className = 'auth-account';
  const summary = document.createElement('summary');
  if (user.photoURL?.startsWith('https://')) {
    const photo = document.createElement('img');
    photo.src = user.photoURL;
    photo.alt = '';
    photo.referrerPolicy = 'no-referrer';
    photo.addEventListener('error', () => photo.remove());
    summary.append(photo);
  }
  summary.append('Аккаунт');
  const panel = document.createElement('div');
  panel.className = 'auth-popover';
  const name = document.createElement('p');
  name.textContent = user.displayName || 'Аккаунт Google';
  const email = document.createElement('p');
  email.textContent = user.email || '';
  button.className = 'auth-logout';
  button.textContent = 'Выйти';
  button.onclick = () => runAuthAction(button, logout);
  panel.append(name, email, button);
  account.append(summary, panel);
  container.replaceChildren(account, feedback);
}

container.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const open = container.querySelector('details[open]');
  if (!open) return;
  open.open = false;
  open.querySelector('summary').focus();
});
document.addEventListener('click', (event) => {
  if (container.contains(event.target)) return;
  const open = container.querySelector('details[open]');
  if (open) open.open = false;
});

function nativeAuth() {
  const capacitor = window.Capacitor;
  return capacitor?.Plugins?.FirebaseAuthentication || capacitor?.registerPlugin?.('FirebaseAuthentication');
}

async function login() {
  if (!window.Capacitor?.isNativePlatform?.()) {
    await firebase.signInWithPopup(firebase.auth, firebase.googleProvider);
    return;
  }
  const plugin = nativeAuth();
  if (!plugin) throw new Error('FirebaseAuthentication plugin unavailable');
  const { credential } = await plugin.signInWithGoogle();
  if (!credential?.idToken && !credential?.accessToken) throw new Error('Google credentials missing');
  const firebaseCredential = firebase.GoogleAuthProvider.credential(credential.idToken, credential.accessToken);
  await firebase.signInWithCredential(firebase.auth, firebaseCredential);
}

async function logout() {
  if (window.Capacitor?.isNativePlatform?.()) {
    // Clear the native Google account selection as well as the Firebase JS session.
    await nativeAuth()?.signOut().catch((error) => console.error('Native logout failed:', error.code || error.name));
  }
  await firebase.signOut(firebase.auth);
}

async function runAuthAction(button, action) {
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  setFeedback('');
  try {
    await action();
  } catch (error) {
    if (!cancelCodes.has(error.code)) {
      console.error('Google authentication failed:', error.code || error.name);
      setFeedback(authErrors[error.code] || (action === login
        ? 'Не удалось войти через Google. Попробуй ещё раз.'
        : 'Не удалось выйти из аккаунта. Попробуй ещё раз.'));
    }
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

async function ensureProfile(user) {
  const profile = firebase.doc(firebase.db, 'users', user.uid);
  try {
    await firebase.runTransaction(firebase.db, async (transaction) => {
      if ((await transaction.get(profile)).exists()) return;
      transaction.set(profile, {
        displayName: user.displayName,
        email: user.email,
        photoURL: user.photoURL,
        createdAt: firebase.serverTimestamp()
      });
    });
  } catch (error) {
    console.error('Profile creation failed:', error.code || error.name);
    if (currentUser?.uid === user.uid && feedback.hidden && !isProfileNoticeDismissed()) {
      setFeedback('Вход выполнен. Не удалось загрузить или создать игровой профиль.', true);
    }
  }
}

window.addEventListener('match-result', async ({ detail }) => {
  const user = currentUser;
  if (!user) return;
  const { result, difficulty, playerMark } = detail;
  try {
    await firebase.addDoc(firebase.collection(firebase.db, 'users', user.uid, 'games'), {
      result, difficulty, playerMark, timestamp: firebase.serverTimestamp()
    });
  } catch (error) {
    console.error('Saving match failed:', error.code || error.name);
    detail.onError();
  }
});

const resultLabels = new Map([['win', 'Победа'], ['lose', 'Поражение'], ['draw', 'Ничья']]);
const difficultyLabels = new Map([['easy', 'Лёгкая'], ['medium', 'Средняя'], ['hard', 'Невозможная']]);
const markLabels = new Map([['X', 'Крестики'], ['O', 'Нолики']]);
const dateFormatter = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

async function loadHistory(user) {
  const request = ++historyRequest;
  historyStatus.hidden = false;
  historyList.hidden = historyStats.hidden = true;
  historyList.replaceChildren();
  historyStatus.textContent = user ? 'Загружаем матчи…' : 'Войди через Google, чтобы увидеть свои матчи.';
  if (!user) return;

  try {
    const games = firebase.collection(firebase.db, 'users', user.uid, 'games');
    const snapshot = await firebase.getDocs(firebase.query(games, firebase.orderBy('timestamp', 'desc'), firebase.limit(50)));
    if (request !== historyRequest) return;
    if (snapshot.empty) {
      historyStatus.textContent = 'Здесь появятся результаты после первого матча.';
      return;
    }
    const counts = { win: 0, lose: 0, draw: 0 };
    const entries = snapshot.docs.map((entry) => {
      const match = entry.data();
      if (resultLabels.has(match.result)) counts[match.result]++;
      return makeHistoryEntry(match);
    });
    Object.entries(counts).forEach(([result, count]) => {
      document.getElementById('history-' + result).textContent = count;
    });
    historyList.replaceChildren(...entries);
    historyStats.hidden = historyList.hidden = false;
    historyStatus.hidden = true;
  } catch (error) {
    if (request !== historyRequest) return;
    console.error('Loading history failed:', error.code || error.name);
    historyStatus.textContent = 'Не удалось загрузить историю. Попробуй обновить страницу.';
  }
}

function makeHistoryEntry(match) {
  const row = document.createElement('li');
  row.className = 'history-entry';
  const info = document.createElement('div');
  const result = document.createElement('strong');
  result.textContent = resultLabels.get(match.result) || 'Матч';
  const details = document.createElement('small');
  details.textContent = [difficultyLabels.get(match.difficulty), markLabels.get(match.playerMark)].filter(Boolean).join(' · ');
  info.append(result, details);
  row.append(info);
  const date = match.timestamp?.toDate?.();
  if (date && Number.isFinite(date.getTime())) {
    const time = document.createElement('time');
    time.dateTime = date.toISOString();
    time.textContent = dateFormatter.format(date);
    row.append(time);
  }
  return row;
}

void initAuth();
