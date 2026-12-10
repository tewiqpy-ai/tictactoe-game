const plugin = () => globalThis.Capacitor?.Plugins?.AppUpdates;
const initialState = Object.freeze({ status: 'web' });
let state = initialState;
let history = [];
let dialog;
let offeredVersion = 0;
try { offeredVersion = Number(sessionStorage.getItem('arcade-update-offered')) || 0; } catch {}
let primed = false;
let notify = () => {};
const root = new URL('./', import.meta.url);
const formatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const displaySize = bytes => `${formatter.format(bytes / 1048576)} МБ`;

const errors = {
  metadata: 'Сведения об обновлении пока недоступны на GitHub.',
  check: 'Не удалось проверить обновления. Проверьте подключение и повторите попытку.',
  download: 'Загрузка прервалась. Можно скачать файл заново.',
  integrity: 'APK не прошёл проверку целостности, версии или подписи.',
  storage: 'Не удалось открыть хранилище для обновления.',
  permission: 'Разрешите установку из этого источника в настройках Android.',
  installer: 'Не удалось открыть системный установщик.',
  installerCancelled: 'Установка отменена. Проверенный APK можно открыть ещё раз.',
  cancelled: 'Загрузка отменена.',
};

function template() {
  const element = document.createElement('dialog');
  element.id = 'app-update';
  element.setAttribute('aria-labelledby', 'app-update-title');
  element.innerHTML = `
    <div class="update-mark" aria-hidden="true">↑</div>
    <h2 id="app-update-title">Доступно обновление</h2>
    <p data-detail="versions"></p>
    <p data-detail="compatibility"></p>
    <pre data-detail="notes"></pre>
    <div data-detail="transfer" hidden>
      <progress max="100" value="0" aria-label="Прогресс обновления"></progress>
      <p data-detail="progress"></p>
    </div>
    <p role="status" data-detail="message"></p>
    <div class="update-actions">
      <button type="button" data-action="discard" hidden>Отменить</button>
      <button type="button" data-action="later">Позже</button>
      <button type="button" data-action="primary">Обновить</button>
    </div>`;
  element.querySelector('[data-action=later]').addEventListener('click', dismiss);
  element.querySelector('[data-action=discard]').addEventListener('click', () => void run('cancel'));
  element.querySelector('[data-action=primary]').addEventListener('click', () => {
    void run(state.status === 'ready' ? 'install' : 'download');
  });
  document.body.append(element);
  return element;
}

function dismiss() {
  if (!dialog?.open) return false;
  dialog.close();
  return true;
}

function draw() {
  const update = state.update;
  if (!dialog || !update) return;
  const query = field => dialog.querySelector(`[data-detail="${field}"]`);
  const control = key => dialog.querySelector(`[data-action="${key}"]`);
  query('versions').textContent = `${state.versionName} → ${update.versionName} · ${displaySize(update.bytes)}`;
  query('notes').textContent = update.notes;
  query('compatibility').textContent = update.compatibility;
  const downloading = state.status === 'downloading' || state.status === 'cancelling';
  const progress = Math.min(100, Math.floor(100 * state.received / update.bytes));
  query('transfer').hidden = !downloading;
  dialog.querySelector('progress').value = progress;
  query('progress').textContent = `${progress}% · ${displaySize(state.received)} из ${displaySize(update.bytes)} · ${displaySize(state.speed)}/с`;
  query('message').textContent = errors[state.problem] ??
    (state.status === 'ready' ? 'APK проверен и готов к установке.' : '');
  control('discard').hidden = !downloading && state.status !== 'ready';
  control('discard').disabled = state.status === 'cancelling';
  control('later').textContent = downloading ? 'Свернуть' : 'Позже';
  control('primary').hidden = downloading || state.status === 'installing';
  control('primary').textContent = state.status === 'ready' ? (state.allowed ? 'Установить' : 'Настройки Android')
    : state.status === 'downloadError' ? 'Повторить загрузку' : 'Обновить';
}

function receive(next) {
  state = next ?? initialState;
  if (state.status === 'current') dismiss();
  draw();
  notify();
  if (primed && state.status === 'available' && state.update?.versionCode > offeredVersion) {
    offeredVersion = state.update.versionCode;
    try { sessionStorage.setItem('arcade-update-offered', String(offeredVersion)); } catch {}
    open();
  }
}

function open() {
  if (!state.update) return false;
  dialog ??= template();
  draw();
  if (!dialog.open) dialog.showModal();
  return true;
}

async function run(action) {
  try {
    if (plugin()) receive(await plugin()[action]());
  } catch {
    receive({ ...state, status: state.update ? 'downloadError' : 'error', problem: action === 'check' ? 'check' : 'installer' });
  }
}

let about = {};
export function updateSnapshot() {
  return { ...about, ...state, history, message: errors[state.problem] ?? '' };
}

export async function updateCommand(action) {
  if (action === 'updateOpen') open();
  if (action === 'updateCheck') {
    await run('check');
    if (state.update) open();
  }
}

export function initializeUpdates(onChange) {
  notify = onChange;
  globalThis.ArcadeUpdates = { dismiss };
  void fetch(new URL('release-info.json', root)).then(response => response.ok ? response.json() : null).then(info => {
    if (!info) return;
    about = { versionName: info.versionName, versionCode: info.versionCode, releasedAt: info.releasedAt ?? '' };
    history = Array.isArray(info.history) ? info.history : [];
    notify();
  }).catch(() => {});
  const native = plugin();
  if (!native) return;
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('android-updates.css', root);
  document.head.append(style);
  const launch = () => {
    primed = true;
    if (state.update && state.status === 'available') receive(state);
  };
  globalThis.addEventListener('flutter-first-frame', launch, { once: true });
  void (async () => {
    await native.addListener('stateChanged', receive);
    await run('getState');
  })().catch(() => receive({ ...state, status: 'error', problem: 'check' }));
}
