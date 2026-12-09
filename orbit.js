const SAVE_KEY = 'orbit-save-v1';
const MAX_OFFLINE_SECONDS = 4 * 60 * 60;
const BOOST_CHARGE = 30;
const BOOST_DURATION = 20000;
const modules = [
  { id: 'coil', title: 'Катушка', price: 12, click: 1, rate: 0, description: '+1 энергии за клик' },
  { id: 'solar', title: 'Солнечная панель', price: 25, click: 0, rate: 1, description: '+1 энергии в секунду' },
  { id: 'battery', title: 'Импульсный блок', price: 75, click: 5, rate: 0, description: '+5 энергии за клик' },
  { id: 'antenna', title: 'Спутник-сборщик', price: 140, click: 0, rate: 7, description: '+7 энергии в секунду' },
  { id: 'laser', title: 'Лазерный коллектор', price: 18000, click: 55, rate: 70, unlock: 4, description: '+55 за клик · +70 в секунду' },
  { id: 'fusion', title: 'Термоядерный блок', price: 120000, click: 280, rate: 280, unlock: 6, description: '+280 за клик и в секунду' },
  { id: 'relay', title: 'Орбитальный ретранслятор', price: 750000, click: 900, rate: 1400, unlock: 8, description: '+900 за клик · +1 400 в секунду' },
  { id: 'array', title: 'Звёздная батарея', price: 4200000, click: 3800, rate: 5800, unlock: 10, description: '+3 800 за клик · +5 800 в секунду' }
];
const orbits = [
  { title: 'Первый запуск', target: 200 },
  { title: 'Высокая орбита', target: 650 },
  { title: 'Лунная орбита', target: 2000 },
  { title: 'Орбита Марса', target: 6000 },
  { title: 'Дальний космос', target: 18000 },
  { title: 'Пояс астероидов', target: 85000, requires: ['laser', 2] },
  { title: 'Орбита Юпитера', target: 260000, requires: ['laser', 5] },
  { title: 'Орбита Сатурна', target: 850000, requires: ['fusion', 3] },
  { title: 'Орбита Нептуна', target: 2600000, requires: ['fusion', 6] },
  { title: 'Пояс Койпера', target: 8500000, requires: ['relay', 4] },
  { title: 'Граница Солнечной системы', target: 26000000, requires: ['relay', 8] },
  { title: 'Межзвёздный перелёт', target: 85000000, requires: ['array', 6] }
];
const missions = [
  { id: 'clicks-30', title: 'Нажать на реактор 30 раз', target: 30, reward: 45, count: (save) => save.clicks },
  { id: 'modules-5', title: 'Купить 5 уровней модулей', target: 5, reward: 120, count: moduleCount },
  { id: 'boosts-3', title: 'Включить форсаж 3 раза', target: 3, reward: 350, count: (save) => save.boostsUsed },
  { id: 'launches-3', title: 'Выполнить 3 запуска', target: 3, reward: 750, count: (save) => save.stage },
  { id: 'clicks-400', title: 'Нажать на реактор 400 раз', target: 400, reward: 2200, count: (save) => save.clicks },
  { id: 'modules-35', title: 'Купить 35 уровней модулей', target: 35, reward: 9000, count: moduleCount },
  { id: 'boosts-12', title: 'Включить форсаж 12 раз', target: 12, reward: 24000, count: (save) => save.boostsUsed },
  { id: 'launches-8', title: 'Выполнить 8 запусков', target: 8, reward: 280000, count: (save) => save.stage },
  { id: 'modules-75', title: 'Купить 75 уровней модулей', target: 75, reward: 950000, count: moduleCount }
];

const byId = (id) => document.getElementById(id);
const wholeNumber = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const format = (number) => wholeNumber.format(Math.floor(number));
const ui = {
  energy: byId('energy'), click: byId('per-click'), rate: byId('per-second'),
  notice: byId('orbit-notice'), title: byId('launch-title'), description: byId('launch-description'),
  progress: byId('launch-progress'), meter: byId('launch-meter'), launch: byId('launch'),
  requirement: byId('launch-requirement'), boostProgress: byId('boost-progress'),
  boostStatus: byId('boost-status'), activateBoost: byId('activate-boost'),
  missionStatus: byId('mission-status'), launchLog: byId('launch-log'),
  logItems: byId('launch-log-items'), logEmpty: byId('launch-log-empty')
};

let storageWorks = true;
let legacyCredit = 0;
let state = readSave();
const controls = modules.map(createUpgrade);
const missionControls = missions.map(createMission);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') update(() => {});
});
window.addEventListener('storage', (event) => {
  if (event.key !== SAVE_KEY || !storageWorks) return;
  const latest = parseSave(event.newValue);
  if (latest) state = latest;
  render();
});

byId('charge').addEventListener('click', charge);
byId('charge-text').addEventListener('click', charge);
ui.launch.addEventListener('click', launch);
ui.activateBoost.addEventListener('click', activateBoost);
byId('open-launch-log').addEventListener('click', () => {
  renderLaunchLog();
  ui.launchLog.showModal();
});
if (legacyCredit) ui.notice.textContent = 'Бонус за прошлый кликер · +' + format(legacyCredit) + ' энергии.';
if (!storageWorks) ui.notice.textContent = 'Прогресс сохранится до закрытия страницы.';
update(() => {});
setInterval(() => {
  if (document.visibilityState === 'visible' && production('rate') > 0) update(() => {});
}, 15000);
setInterval(() => {
  if (document.visibilityState !== 'hidden') render();
}, 200);

function parseSave(value) {
  if (!value) return null;
  try {
    const data = JSON.parse(value);
    if (!data || !Number.isFinite(data.energy) || !Number.isFinite(data.updated)) return null;
    const clampInteger = (number, max) => Number.isInteger(number) ? Math.min(max, Math.max(0, number)) : 0;
    const now = Date.now();
    const stage = clampInteger(data.stage, orbits.length);
    return {
      energy: Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, data.energy)),
      updated: Math.max(0, Math.min(now, data.updated)),
      stage,
      levels: Object.fromEntries(modules.map(({ id }) => [id, clampInteger(data.levels?.[id], 60)])),
      clicks: clampInteger(data.clicks, Number.MAX_SAFE_INTEGER),
      boostsUsed: clampInteger(data.boostsUsed, Number.MAX_SAFE_INTEGER),
      boostCharge: clampInteger(data.boostCharge, BOOST_CHARGE),
      boostUntil: clampInteger(data.boostUntil, now + BOOST_DURATION),
      claimed: missions.filter(({ id }) => Array.isArray(data.claimed) && data.claimed.includes(id)).map(({ id }) => id),
      launchDates: Array.from({ length: stage }, (_, index) => clampInteger(data.launchDates?.[index], now))
    };
  } catch {
    return null;
  }
}

function readSave() {
  let initialEnergy = 0;
  try {
    const saved = parseSave(localStorage.getItem(SAVE_KEY));
    if (saved) return saved;
    const legacy = JSON.parse(localStorage.getItem('ccSave'));
    const cookies = legacy?.totalCookies;
    if (Number.isFinite(cookies) && cookies > 0) {
      initialEnergy = Math.min(150, Math.floor(Math.sqrt(cookies)));
      legacyCredit = initialEnergy;
    }
  } catch (error) {
    if (error.name !== 'SyntaxError') storageWorks = false;
  }
  return {
    energy: initialEnergy, updated: Date.now(), stage: 0, levels: {},
    clicks: 0, boostsUsed: 0, boostCharge: 0, boostUntil: 0, claimed: [], launchDates: []
  };
}

function persist(next) {
  if (!storageWorks) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(next));
  } catch {
    storageWorks = false;
  }
}

function production(field) {
  const base = field === 'click' ? 1 : 0;
  const output = modules.reduce((total, module) => total + module[field] * (state.levels[module.id] || 0), base);
  return output * (state.stage + 1);
}

function balance(now = Date.now()) {
  const elapsed = Math.min(MAX_OFFLINE_SECONDS, Math.max(0, (now - state.updated) / 1000));
  const boostedSeconds = Math.min(elapsed, Math.max(0, (state.boostUntil - state.updated) / 1000));
  return Math.min(Number.MAX_SAFE_INTEGER, state.energy + production('rate') * (elapsed + boostedSeconds));
}

function update(action) {
  if (storageWorks) {
    try {
      state = parseSave(localStorage.getItem(SAVE_KEY)) || state;
    } catch {
      storageWorks = false;
    }
  }
  const now = Date.now();
  state.energy = balance(now);
  state.updated = now;
  const message = action(now);
  persist(state);
  if (message) ui.notice.textContent = message;
  if (!storageWorks) ui.notice.textContent = 'Прогресс сохранится до закрытия страницы.';
  render();
}

function cost(module, level) {
  return Math.ceil(module.price * Math.pow(1.34, level));
}

function charge() {
  update((now) => {
    const boosting = state.boostUntil > now;
    state.energy = Math.min(Number.MAX_SAFE_INTEGER, state.energy + production('click') * (boosting ? 3 : 1));
    state.clicks = Math.min(Number.MAX_SAFE_INTEGER, state.clicks + 1);
    if (!boosting) state.boostCharge = Math.min(BOOST_CHARGE, state.boostCharge + 1);
  });
}

function activateBoost() {
  update((now) => {
    if (state.boostCharge < BOOST_CHARGE || state.boostUntil > now) return;
    state.boostCharge = 0;
    state.boostUntil = now + BOOST_DURATION;
    state.boostsUsed = Math.min(Number.MAX_SAFE_INTEGER, state.boostsUsed + 1);
    return 'Форсаж включён на 20 секунд.';
  });
}

function hasLaunchModules(orbit) {
  if (!orbit.requires) return true;
  const [id, level] = orbit.requires;
  return state.levels[id] >= level;
}

function launch() {
  update((now) => {
    const orbit = orbits[state.stage];
    if (!orbit || state.energy < orbit.target || !hasLaunchModules(orbit)) return;
    state.energy -= orbit.target;
    state.launchDates.push(now);
    state.stage++;
    return 'Станция на новой орбите. Выработка ×' + (state.stage + 1) + '.';
  });
}

function createUpgrade(module) {
  const row = document.createElement('li');
  row.className = 'upgrade';
  const info = document.createElement('div');
  info.className = 'upgrade-info';
  const name = document.createElement('strong');
  name.textContent = module.title;
  const details = document.createElement('small');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'upgrade-buy';
  button.addEventListener('click', () => update(() => {
    const level = state.levels[module.id] || 0;
    const price = cost(module, level);
    if (state.stage < (module.unlock || 0) || level >= 60 || state.energy < price) return;
    state.energy -= price;
    state.levels[module.id] = level + 1;
    return module.title + ' · уровень ' + (level + 1) + '.';
  }));
  info.append(name, details);
  row.append(info, button);
  byId('upgrade-list').append(row);
  return { module, row, details, button };
}

function moduleCount(save) {
  return Object.values(save.levels).reduce((total, level) => total + level, 0);
}

function createMission(mission) {
  const row = document.createElement('li');
  row.className = 'upgrade';
  const info = document.createElement('div');
  info.className = 'upgrade-info';
  const name = document.createElement('strong');
  name.textContent = mission.title;
  const details = document.createElement('small');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'upgrade-buy';
  button.textContent = 'Забрать';
  button.setAttribute('aria-label', 'Забрать награду за задание «' + mission.title + '»');
  button.addEventListener('click', () => update(() => {
    if (state.claimed.includes(mission.id) || mission.count(state) < mission.target) return;
    state.claimed.push(mission.id);
    state.energy = Math.min(Number.MAX_SAFE_INTEGER, state.energy + mission.reward);
    byId('mission-title').focus();
    return 'Награда за задание · +' + format(mission.reward) + ' энергии.';
  }));
  info.append(name, details);
  row.append(info, button);
  byId('mission-list').append(row);
  return { mission, row, details, button };
}

function renderLaunchLog() {
  const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });
  const entries = orbits.slice(0, state.stage).map((orbit, index) => {
    const row = document.createElement('li');
    row.className = 'history-entry';
    const label = document.createElement('strong');
    label.textContent = orbit.title;
    row.append(label);
    if (state.launchDates[index]) {
      const date = new Date(state.launchDates[index]);
      const time = document.createElement('time');
      time.dateTime = date.toISOString();
      time.textContent = dateFormat.format(date);
      row.append(time);
    }
    return row;
  });
  ui.logItems.replaceChildren(...entries.reverse());
  ui.logItems.hidden = entries.length === 0;
  ui.logEmpty.hidden = entries.length > 0;
}

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function render() {
  const now = Date.now();
  const energy = balance(now);
  const boostSeconds = Math.max(0, Math.ceil((state.boostUntil - now) / 1000));
  const orbit = orbits[state.stage];
  setText(ui.energy, format(energy));
  setText(ui.click, '+' + format(production('click') * (boostSeconds ? 3 : 1)));
  setText(ui.rate, format(production('rate') * (boostSeconds ? 2 : 1)));
  ui.boostProgress.max = boostSeconds ? BOOST_DURATION / 1000 : BOOST_CHARGE;
  ui.boostProgress.value = boostSeconds || state.boostCharge;
  ui.activateBoost.disabled = boostSeconds > 0 || state.boostCharge < BOOST_CHARGE;
  setText(ui.boostStatus, boostSeconds ? 'Форсаж · ' + boostSeconds + ' с'
    : 'Заряд ' + state.boostCharge + ' / ' + BOOST_CHARGE);
  setText(ui.title, orbit?.title || 'Все орбиты открыты');
  setText(ui.description, orbit
    ? 'Этап ' + (state.stage + 1) + ' из ' + orbits.length + ' · выработка после запуска ×' + (state.stage + 2)
    : 'Межзвёздный перелёт завершён. Можно продолжать улучшать модули.');
  ui.progress.hidden = ui.meter.hidden = ui.launch.hidden = !orbit;
  ui.requirement.hidden = !orbit?.requires;
  if (orbit) {
    ui.progress.max = orbit.target;
    ui.progress.value = Math.min(energy, orbit.target);
    ui.launch.disabled = energy < orbit.target || !hasLaunchModules(orbit);
    setText(ui.meter, format(Math.min(energy, orbit.target)) + ' / ' + format(orbit.target) + ' энергии');
    if (orbit.requires) {
      const [id, level] = orbit.requires;
      const module = modules.find((item) => item.id === id);
      setText(ui.requirement, 'Для запуска · ' + module.title + ', уровень ' + Math.min(state.levels[id], level) + ' / ' + level);
    }
  }
  controls.forEach(({ module, row, details, button }) => {
    row.hidden = state.stage < (module.unlock || 0);
    if (row.hidden) return;
    const level = state.levels[module.id] || 0;
    const price = cost(module, level);
    setText(details, module.description + ' · ур. ' + level);
    setText(button, level >= 60 ? 'Макс.' : format(price));
    const label = level >= 60 ? module.title + ', максимальный уровень'
      : 'Купить модуль «' + module.title + '» за ' + format(price) + ' энергии';
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    button.disabled = level >= 60 || energy < price;
  });
  let visibleMissions = 0;
  missionControls.forEach(({ mission, row, details, button }) => {
    row.hidden = state.claimed.includes(mission.id) || visibleMissions >= 3;
    if (row.hidden) return;
    visibleMissions++;
    const progress = Math.min(mission.count(state), mission.target);
    setText(details, format(progress) + ' / ' + format(mission.target) + ' · +' + format(mission.reward) + ' энергии');
    button.disabled = progress < mission.target;
  });
  ui.missionStatus.hidden = visibleMissions > 0;
}
