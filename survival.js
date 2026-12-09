import { chapters, conditions, dailyTasks, facilities, projects, routes } from './survival-content.js';

const SAVE_KEY = 'after-siren-v1';
const LEGACY_KEY = 'orbit-save-v1';
const DAY = 86400000;
const MAX_AMOUNT = Number.MAX_SAFE_INTEGER;
const BOOST_CHARGE = 30;
const BOOST_DURATION = 20000;
const MAX_BUILDING_LEVEL = 60;
const MAX_SORTIE_DURATION = 15 * 60 * 60000;
const sectors = chapters.flatMap((chapter) => chapter.sectors.map((sector) => ({ ...sector, chapter: chapter.title })));
const facilitiesById = new Map(facilities.map((facility) => [facility.id, facility]));
const byId = (id) => document.getElementById(id);
const numbers = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 });
const dates = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });
const format = (number) => numbers.format(Math.floor(number));
const short = (number) => number < 1000000 ? format(number) : compact.format(number);
const bounded = (number, max = MAX_AMOUNT) => Number.isFinite(number) ? Math.min(max, Math.max(0, number)) : 0;
const integer = (number, max) => Math.floor(bounded(number, max));
const ui = Object.fromEntries([
  'energy', 'per-click', 'per-second', 'orbit-notice', 'boost-progress', 'boost-status', 'activate-boost',
  'chapter-label', 'launch-title', 'launch-description', 'route-checklist', 'launch-progress',
  'launch-meter', 'intel-requirement', 'launch-requirement', 'required-upgrade', 'next-step',
  'intel-help', 'launch', 'intel-balance', 'intel-quota', 'street-condition', 'active-sortie', 'claim-sortie',
  'launch-log', 'launch-log-empty', 'launch-log-items', 'project-panel'
].map((id) => [id, byId(id)]));

let storageWorks = true;
let state = load();
const buildingControls = facilities.map((item) => makeRow('upgrade-list', item.name, () => {
  commit(() => build(item, state.levels[item.id] + 1));
}));
const routeControls = routes.map((route) => makeRow('expedition-list', route.name, () => sendSortie(route)));
const missionControls = dailyTasks.map((task) => makeRow('mission-list', task.name, () => claimTask(task)));
const projectControls = projects.map((project) => makeRow('project-list', project.name, () => buyProject(project)));

byId('charge').addEventListener('click', gather);
byId('charge-text').addEventListener('click', gather);
ui['activate-boost'].addEventListener('click', activateBoost);
ui.launch.addEventListener('click', openSector);
ui['required-upgrade'].addEventListener('click', () => commit(() => {
  const requirement = nextSector()?.requires;
  if (!requirement) return;
  const [id, level] = requirement;
  return build(facilitiesById.get(id), level);
}));
ui['claim-sortie'].addEventListener('click', claimSortie);
byId('open-launch-log').addEventListener('click', () => {
  renderLog();
  ui['launch-log'].showModal();
});

window.addEventListener('storage', (event) => {
  if (event.key !== SAVE_KEY || !event.newValue) return;
  const saved = decode(event.newValue);
  if (saved) {
    state = saved;
    render();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') commit();
});
setInterval(() => {
  if (document.visibilityState === 'visible') commit();
}, 15000);
setInterval(() => {
  if (document.visibilityState !== 'visible') return;
  if (localDay(Date.now()) > state.daily.day) commit();
  else render();
}, 250);
render();
commit();

function localDay(now) {
  const date = new Date(now);
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY);
}

function read(key) {
  if (!storageWorks) return null;
  try {
    return localStorage.getItem(key);
  } catch {
    storageWorks = false;
    return null;
  }
}

function json(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function entryLevels(items, values, maximum) {
  return Object.fromEntries(items.map((item) => [item.id, integer(values?.[item.id], maximum ?? item.max)]));
}

function decode(value, now = Date.now()) {
  const data = json(value);
  if (!data || !Number.isFinite(data.supplies) || !Number.isFinite(data.updated)) return null;
  const savedDaily = data.daily;
  const active = data.sortie;
  const completed = Object.entries(data.completed || {}).filter(([id]) => sectors.some((sector) => sector.id === id));
  return {
    supplies: bounded(data.supplies),
    intel: integer(data.intel),
    updated: bounded(data.updated, now),
    levels: entryLevels(facilities, data.levels, MAX_BUILDING_LEVEL),
    projects: entryLevels(projects, data.projects),
    completed: Object.fromEntries(completed.map(([id, date]) => [id, integer(date, now)])),
    imported: integer(data.imported, 12),
    boostCharge: integer(data.boostCharge, BOOST_CHARGE),
    boostUntil: integer(data.boostUntil, now + BOOST_DURATION),
    sortie: routes.some((route) => route.id === active?.id) && Number.isFinite(active.readyAt)
      ? { id: active.id, readyAt: integer(active.readyAt, now + MAX_SORTIE_DURATION), supplies: integer(active.supplies), intel: integer(active.intel) }
      : null,
    daily: {
      day: integer(savedDaily?.day) || localDay(now),
      clicks: integer(savedDaily?.clicks),
      upgrades: integer(savedDaily?.upgrades),
      sorties: integer(savedDaily?.sorties),
      boosts: integer(savedDaily?.boosts),
      received: integer(savedDaily?.received),
      claimed: dailyTasks.filter(({ id }) => Array.isArray(savedDaily?.claimed) && savedDaily.claimed.includes(id)).map(({ id }) => id)
    }
  };
}

function load() {
  const saved = decode(read(SAVE_KEY));
  if (saved) return saved;
  const now = Date.now();
  const old = json(read(LEGACY_KEY));
  if (old && Number.isFinite(old.energy) && Number.isFinite(old.updated)) {
    const imported = integer(old.stage, 12);
    ui['orbit-notice'].textContent = 'Прогресс «Орбиты» перенесён. Энергия стала припасами, модули стали постройками.';
    return decode(JSON.stringify({
      supplies: old.energy, intel: sectors[imported]?.intel || 0, updated: old.updated, imported,
      boostCharge: old.boostCharge, boostUntil: old.boostUntil,
      levels: Object.fromEntries(facilities.map(({ id, orbitId }) => [id, old.levels?.[orbitId]])),
      completed: Object.fromEntries(sectors.slice(0, imported).map(({ id }, index) => [id, old.launchDates?.[index] || 0]))
    }), now);
  }
  const cookies = bounded(json(read('ccSave'))?.totalCookies);
  const legacyCredit = Math.min(150, Math.floor(Math.sqrt(cookies)));
  if (legacyCredit) ui['orbit-notice'].textContent = 'Стартовые припасы за прежнее сохранение · +' + format(legacyCredit);
  return decode(JSON.stringify({ supplies: legacyCredit, updated: now }), now);
}

function commit(action = () => {}) {
  const update = () => {
    const now = Date.now();
    state = decode(read(SAVE_KEY), now) || state;
    state.supplies = available(now);
    state.updated = now;
    const day = localDay(now);
    if (day > state.daily.day) {
      state.daily = { day, clicks: 0, upgrades: 0, sorties: 0, boosts: 0, received: 0, claimed: [] };
    }
    const message = action(now);
    if (storageWorks) {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      } catch {
        storageWorks = false;
      }
    }
    if (message) ui['orbit-notice'].textContent = message;
    if (!storageWorks) ui['orbit-notice'].textContent = 'Хранилище недоступно. Прогресс сохранится до закрытия страницы.';
    render();
    if (ui['launch-log'].open) renderLog();
  };
  if (navigator.locks?.request) {
    void navigator.locks.request(SAVE_KEY, update).catch((error) => console.error('Saving shelter progress failed:', error));
  } else {
    update();
  }
}

function clearedCount() {
  return Object.keys(state.completed).length;
}

function nextSector() {
  return sectors.find(({ id }) => !Object.hasOwn(state.completed, id));
}

function output(field) {
  const base = field === 'click' ? 1 : 0;
  const production = facilities.reduce((total, facility) => total + facility[field] * state.levels[facility.id], base);
  return production * (clearedCount() + 1) * (1 + state.projects.coordination / 10);
}

function offlineHours() {
  return 8 + state.projects.reserves * 2;
}

function available(now) {
  const elapsed = Math.min(offlineHours() * 3600000, Math.max(0, now - state.updated));
  const boosted = Math.min(elapsed, Math.max(0, state.boostUntil - state.updated));
  return bounded(state.supplies + output('rate') * (elapsed + boosted) / 1000);
}

function gather() {
  commit((now) => {
    const boosted = state.boostUntil > now;
    state.supplies = bounded(state.supplies + output('click') * (boosted ? 3 : 1));
    state.daily.clicks++;
    if (!boosted) state.boostCharge = Math.min(BOOST_CHARGE, state.boostCharge + 1);
  });
}

function activateBoost() {
  commit((now) => {
    if (state.boostCharge < BOOST_CHARGE || state.boostUntil > now) return;
    state.boostCharge = 0;
    state.boostUntil = now + BOOST_DURATION;
    state.daily.boosts++;
    return 'Бригада работает в авральном режиме 20 секунд.';
  });
}

function buildCost(facility, from, to) {
  let total = 0;
  for (let level = from; level < to; level++) total += Math.ceil(facility.price * 1.24 ** level);
  return total;
}

function build(facility, target) {
  const current = state.levels[facility.id];
  if (clearedCount() < facility.unlock || current >= target || target > MAX_BUILDING_LEVEL) return;
  const price = buildCost(facility, current, target);
  if (state.supplies < price) return;
  state.supplies -= price;
  state.levels[facility.id] = target;
  state.daily.upgrades += target - current;
  return facility.name + ' · уровень ' + target + '.';
}

function openSector() {
  commit((now) => {
    const sector = nextSector();
    if (!sector || state.supplies < sector.supplies || state.intel < sector.intel) return;
    if (sector.requires && state.levels[sector.requires[0]] < sector.requires[1]) return;
    state.supplies -= sector.supplies;
    state.intel -= sector.intel;
    state.completed[sector.id] = now;
    return 'Открыт безопасный маршрут · ' + sector.name + '.';
  });
}

function dailyQuota() {
  return 12 + Math.floor(clearedCount() / 6) * 6 + state.projects.frequency * 3;
}

function streetCondition() {
  return conditions[state.daily.day % conditions.length];
}

function routeMinutes(route, condition) {
  return Math.ceil(route.minutes * (route.minutes <= 25 ? condition.shortFactor : condition.longFactor));
}

function sendSortie(route) {
  commit((now) => {
    if (state.sortie || clearedCount() < route.unlock) return;
    const condition = streetCondition();
    const supplyFactor = route.minutes > 25 ? condition.longSupplies || 1 : 1;
    state.sortie = {
      id: route.id, readyAt: now + routeMinutes(route, condition) * 60000,
      supplies: integer(Math.max(route.supplies, output('rate') * route.minutes * 6) * supplyFactor),
      intel: route.intel
    };
    return 'Группа вышла за периметр.';
  });
}

function claimSortie() {
  commit((now) => {
    const sortie = state.sortie;
    if (!sortie || sortie.readyAt > now) return;
    const intel = Math.max(0, Math.min(sortie.intel, dailyQuota() - state.daily.received));
    state.daily.received += intel;
    state.daily.sorties++;
    state.intel = integer(state.intel + intel);
    state.supplies = bounded(state.supplies + sortie.supplies);
    state.sortie = null;
    return 'Группа вернулась · +' + format(sortie.supplies) + ' припасов, +' + format(intel) + ' сведений.';
  });
}

function todaysTasks() {
  const first = state.daily.day % dailyTasks.length;
  const second = (first + 1 + Math.floor(state.daily.day / dailyTasks.length) % (dailyTasks.length - 1)) % dailyTasks.length;
  return [dailyTasks[first].id, dailyTasks[second].id];
}

function claimTask(task) {
  commit(() => {
    if (!todaysTasks().includes(task.id) || state.daily.claimed.includes(task.id) || state.daily[task.field] < task.target) return;
    state.daily.claimed.push(task.id);
    state.intel = integer(state.intel + task.reward);
    return 'Награда по радио · +' + task.reward + ' сведений.';
  });
}

function projectCost(project, level) {
  return Math.ceil(project.price * 1.5 ** level);
}

function buyProject(project) {
  commit(() => {
    const level = state.projects[project.id];
    const price = projectCost(project, level);
    if (level >= project.max || state.intel < price || clearedCount() < project.unlock) return;
    state.intel -= price;
    state.projects[project.id]++;
    return project.name + ' · уровень ' + (level + 1) + '.';
  });
}

function makeRow(list, label, action) {
  const row = document.createElement('li');
  row.className = 'upgrade';
  const info = document.createElement('div');
  info.className = 'upgrade-info';
  const name = document.createElement('strong');
  name.textContent = label;
  const details = document.createElement('small');
  const button = document.createElement('button');
  button.type = 'button';
  button.disabled = true;
  button.className = 'upgrade-buy';
  button.addEventListener('click', action);
  info.append(name, details);
  row.append(info, button);
  byId(list).append(row);
  return { row, details, button };
}

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function rowState(control, { hidden = false, details, label, button, disabled }) {
  control.row.hidden = hidden;
  if (hidden) return;
  setText(control.details, details);
  setText(control.button, button);
  if (control.button.getAttribute('aria-label') !== label) control.button.setAttribute('aria-label', label);
  control.button.disabled = disabled;
}

function requirement(element, label, current, target) {
  const met = current >= target;
  element.classList.toggle('met', met);
  setText(element, (met ? '✓ ' : '○ ') + label + ' · ' + format(Math.min(current, target)) + ' / ' + format(target));
}

function renderSector(supplies, done) {
  const sector = nextSector();
  setText(ui['chapter-label'], (sector?.chapter || 'Кампания завершена') + ' · ' + done + ' / ' + sectors.length + ' маршрутов');
  setText(ui['launch-title'], sector?.name || 'Город снова на связи');
  setText(ui['launch-description'], sector?.story || 'Маршруты открыты. Вылазки, задания по радио и проекты убежища продолжаются.');
  ui['route-checklist'].hidden = !sector;
  if (!sector) return;

  const [id, target] = sector.requires || [];
  const needsBuilding = !!id && state.levels[id] < target;
  const needsIntel = state.intel < sector.intel;
  const needsSupplies = supplies < sector.supplies;
  ui['launch-progress'].max = sector.supplies;
  ui['launch-progress'].value = Math.min(supplies, sector.supplies);
  requirement(ui['launch-meter'], 'Припасы', supplies, sector.supplies);
  ui['intel-requirement'].hidden = !sector.intel;
  if (sector.intel) requirement(ui['intel-requirement'], 'Сведения', state.intel, sector.intel);
  ui['launch-requirement'].hidden = !id;
  ui['required-upgrade'].hidden = ui['next-step'].hidden = !needsBuilding;
  if (id) {
    const facility = facilitiesById.get(id);
    const level = state.levels[id];
    requirement(ui['launch-requirement'], facility.name + ', уровень', level, target);
    if (needsBuilding) {
      const price = buildCost(facility, level, target);
      setText(ui['required-upgrade'], 'Улучшить до ур. ' + target + ' · ' + short(price) + ' припасов');
      ui['required-upgrade'].setAttribute('aria-label', 'Улучшить «' + facility.name + '» до уровня ' + target + ' за ' + format(price) + ' припасов');
      setText(ui['next-step'], supplies < price
        ? 'До улучшения нужно ещё ' + format(Math.ceil(price - supplies)) + ' припасов.'
        : 'Улучшение расходует припасы. Для самого маршрута потребуется ' + format(sector.supplies) + '.');
      ui['required-upgrade'].disabled = supplies < price;
    }
  }
  ui['intel-help'].hidden = !needsIntel;
  ui.launch.disabled = needsBuilding || needsIntel || needsSupplies;
}

function duration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && hours + ' ч', rest && rest + ' мин'].filter(Boolean).join(' ');
}

function timeLeft(milliseconds) {
  if (milliseconds >= 60000) return duration(Math.ceil(milliseconds / 60000));
  return Math.ceil(milliseconds / 1000) + ' с';
}

function renderExpeditions(now, done) {
  const remaining = Math.max(0, dailyQuota() - state.daily.received);
  const active = state.sortie;
  const activeRoute = active && routes.find(({ id }) => id === active.id);
  const condition = streetCondition();
  setText(ui['intel-balance'], 'Сведения в запасе · ' + format(state.intel));
  setText(ui['intel-quota'], 'Лимит сведений из вылазок на сегодня · ' + remaining + ' из ' + dailyQuota());
  setText(ui['street-condition'], condition.title + ' · ' + condition.description);
  ui['claim-sortie'].hidden = !active || now < active.readyAt;
  setText(ui['active-sortie'], !active ? 'Одна группа может выйти за периметр. Таймер продолжается после закрытия игры.'
    : now < active.readyAt ? activeRoute.name + ' · до возвращения ' + timeLeft(active.readyAt - now)
      : 'Группа вернулась. Отчёт и припасы готовы.');
  routes.forEach((route, index) => rowState(routeControls[index], {
    hidden: done < route.unlock,
    details: duration(routeMinutes(route, condition)) + ' · до ' + route.intel + ' сведений и припасы',
    button: 'Отправить',
    label: 'Отправить группу · ' + route.name,
    disabled: !!active
  }));
}

function renderLog() {
  const entries = sectors.filter(({ id }) => Object.hasOwn(state.completed, id)).reverse().map((sector) => {
    const row = document.createElement('li');
    row.className = 'history-entry';
    const title = document.createElement('strong');
    title.textContent = sector.name;
    row.append(title);
    const timestamp = state.completed[sector.id];
    if (timestamp) {
      const time = document.createElement('time');
      time.dateTime = new Date(timestamp).toISOString();
      time.textContent = dates.format(timestamp);
      row.append(time);
    }
    if (sectors.indexOf(sector) < state.imported) {
      const label = document.createElement('small');
      label.textContent = 'Перенесено';
      row.append(label);
    }
    return row;
  });
  ui['launch-log-items'].replaceChildren(...entries);
  ui['launch-log-items'].hidden = entries.length === 0;
  ui['launch-log-empty'].hidden = entries.length > 0;
}

function render() {
  const now = Date.now();
  const done = clearedCount();
  const supplies = available(now);
  const remaining = Math.max(0, Math.ceil((state.boostUntil - now) / 1000));
  setText(ui.energy, short(supplies));
  setText(ui['per-click'], '+' + short(output('click') * (remaining ? 3 : 1)));
  setText(ui['per-second'], short(output('rate') * (remaining ? 2 : 1)));
  ui['boost-progress'].max = remaining ? BOOST_DURATION / 1000 : BOOST_CHARGE;
  ui['boost-progress'].value = remaining || state.boostCharge;
  ui['activate-boost'].disabled = !!remaining || state.boostCharge < BOOST_CHARGE;
  setText(ui['boost-status'], remaining ? 'Аврал · ' + remaining + ' с' : 'Готовность ' + state.boostCharge + ' / ' + BOOST_CHARGE);
  renderSector(supplies, done);
  renderExpeditions(now, done);

  facilities.forEach((facility, index) => {
    const level = state.levels[facility.id];
    const price = buildCost(facility, level, level + 1);
    const outputText = [facility.click && '+' + format(facility.click) + ' за клик',
      facility.rate && '+' + format(facility.rate) + ' в секунду'].filter(Boolean).join(' · ');
    rowState(buildingControls[index], {
      hidden: done < facility.unlock, details: 'Ур. ' + level + ' · ' + outputText,
      label: 'Улучшить постройку «' + facility.name + '» за ' + format(price) + ' припасов',
      button: level >= MAX_BUILDING_LEVEL ? 'Макс.' : short(price),
      disabled: level >= MAX_BUILDING_LEVEL || supplies < price
    });
  });
  const today = todaysTasks();
  dailyTasks.forEach((task, index) => {
    const progress = Math.min(task.target, state.daily[task.field]);
    const claimed = state.daily.claimed.includes(task.id);
    rowState(missionControls[index], {
      hidden: !today.includes(task.id),
      details: progress + ' / ' + task.target + ' · +' + task.reward + ' сведений',
      label: 'Забрать награду · ' + task.name,
      button: claimed ? 'Получено' : 'Забрать',
      disabled: claimed || progress < task.target
    });
  });
  ui['project-panel'].hidden = !projects.some((project) => done >= project.unlock);
  projects.forEach((project, index) => {
    const level = state.projects[project.id];
    const price = projectCost(project, level);
    rowState(projectControls[index], {
      hidden: done < project.unlock, details: 'Ур. ' + level + ' · ' + project.description,
      label: 'Улучшить проект «' + project.name + '» за ' + format(price) + ' сведений',
      button: level >= project.max ? 'Макс.' : format(price),
      disabled: level >= project.max || state.intel < price
    });
  });
}
