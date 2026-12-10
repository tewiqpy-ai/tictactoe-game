import { resources, rooms, chains, stageThresholds, stageMilestones, districts, specialists, research, trades } from './content.mjs';

export const saveKey = 'after-siren-v1';
export const version = 2;
const limit = 1e15;
const clamp = (value, max = limit) => Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0;
const count = (value, max) => Math.floor(clamp(value, max));
const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
export const volumeDefaults = Object.freeze({ master:50, music:35, effects:25, ambience:20, interface:15 });

function migrateSettings(saved) {
  const previous = record(saved);
  const audio = { ...previous };
  if (!Object.hasOwn(previous, 'master')) {
    // The former music slider controlled the background hum, and effects controlled every cue.
    delete audio.music;
    delete audio.effects;
    if (Number.isFinite(previous.music) && previous.music !== 25) audio.ambience = previous.music;
    if (previous.music === 0) audio.music = 0;
    if (Number.isFinite(previous.effects) && previous.effects !== 45) {
      audio.effects = previous.effects;
      audio.interface = previous.effects;
    }
  }
  const settings = { quality:'medium', motion:true, vibration:false, ...audio, softAudio:previous.softAudio === true };
  for (const [channel, fallback] of Object.entries(volumeDefaults)) {
    settings[channel] = Number.isFinite(audio[channel]) ? count(audio[channel], 100) : fallback;
  }
  return settings;
}
const production = Object.keys(resources);
const productionOrder = [
  ...rooms.filter(room=>!Object.keys(room.input).length),
  ...rooms.filter(room=>Object.keys(room.input).length),
];
export function development(state) {
  const technologies=Object.keys(state.recovery.tech).length;
  const regions=Object.keys(state.completed).length;
  const score=Object.values(state.recovery.rooms).reduce((total,level)=>total+level,0)+technologies*2+regions*3;
  return {technologies,regions,score};
}
export function stage(state) {
  const {score,technologies,regions}=development(state);
  return stageThresholds.findLastIndex((threshold,index)=>score>=threshold &&
    technologies>=stageMilestones[index][0] && regions>=stageMilestones[index][1]);
}
export const format = (value, precision = 0) => {
  for (const [size, label] of [[1e12,'трлн'],[1e9,'млрд'],[1e6,'млн'],[1e3,'тыс.']]) {
    if (value >= size) return (value / size).toLocaleString('ru', { maximumFractionDigits: 2 }) + ' ' + label;
  }
  return value.toLocaleString('ru', { maximumFractionDigits: precision });
};

export function migrate(raw, legacy, cookie, legacyContent, now) {
  const old = record(raw);
  const orbit = record(legacy);
  const imported = count(orbit.stage, 12);
  const fromOrbit = !Number.isFinite(old.supplies) && Number.isFinite(orbit.energy);
  const levels = fromOrbit ? Object.fromEntries(legacyContent.facilities.map(f => [f.id, count(orbit.levels?.[f.orbitId],100)])) : record(old.levels);
  const previous = record(old.recovery);
  const stock = record(previous.stock);
  const balances = Object.fromEntries(production.map(id => [id, clamp(stock[id])]));
  if (!old.recovery) {
    balances.scrap = clamp(old.supplies ?? (fromOrbit ? orbit.energy : Math.min(150, Math.floor(Math.sqrt(clamp(cookie?.totalCookies))))));
    balances.data = clamp(old.intel ?? (fromOrbit ? legacyContent.sectors[imported]?.intel : 0));
  }
  const completed = fromOrbit ? Object.fromEntries(legacyContent.sectors.slice(0,imported).map((region,index) =>
    [region.id, orbit.launchDates?.[index] || now])) : record(old.completed);
  const clock = clamp(previous.clock ?? old.updated ?? orbit.updated ?? now);
  const originalLevels = Object.fromEntries(rooms.map(room => [room.id,
    count(old.recovery ? previous.rooms?.[room.id] : levels[room.legacy],100)]));
  return {
    ...old, supplies: balances.scrap, intel: balances.data, updated: clock, completed,
    recovery: {
      schema: version, clock, stock: balances, rooms: originalLevels,
      wear: record(previous.wear), tech: record(previous.tech), items: {cache:1,...record(previous.items)},
      researchJob: previous.researchJob ?? null,
      assignments: record(previous.assignments), recruited: record(previous.recruited), explored: record(previous.explored),
      training: record(previous.training),
      upgrades: old.recovery ? record(previous.upgrades) : {output:count(old.projects?.coordination,15)},
      stats: record(previous.stats), claimed: record(previous.claimed),
      awards: record(previous.awards), log: Array.isArray(previous.log) ? previous.log.slice(0,120) : [],
      mission: old.recovery ? previous.mission ?? null : old.sortie?.readyAt ?
        {id:'legacy',started:clock,ends:clamp(old.sortie.readyAt),legacyLoot:{scrap:clamp(old.sortie.supplies),data:clamp(old.sortie.intel)}} : null,
      boost: clamp(previous.boost ?? old.boostUntil),
      settings: migrateSettings(previous.settings),
      lastTap: clamp(previous.lastTap), legacy: previous.legacy ?? Boolean(raw || fromOrbit || cookie),
    },
  };
}

export const levelOf = (state,id) => state.recovery.rooms[id] ?? 0;
export const maintenance = (state,id) => 1 - Math.min(.25, (state.recovery.wear[id] ?? 0) / 400);
export const technology = (state,resource) => research.reduce((bonus,tech) =>
  bonus + (tech.resource===resource && state.recovery.tech[tech.id] ? tech.bonus : 0), 0);
const secondary = (state,kind,resource) => research.filter(tech => state.recovery.tech[tech.id] &&
  tech.secondary===kind && (!resource || tech.resource===resource)).length;
const residentBoost = (state,id) => specialists.reduce((total,person,index) =>
  total + (state.recovery.assignments[index]===id ? .15 + (person[2]===id ? .15 : 0) +
    .05*(state.recovery.training[index] ?? 0) : 0),0);

export function rates(state, now = state.recovery.clock) {
  const net = Object.fromEntries(production.map(id => [id,0]));
  const buildings = {};
  const activeStage = stage(state);
  for (const room of productionOrder) {
    const level=levelOf(state,room.id);
    if (!level) continue;
    const combination = chains.some(([first,second,output]) => (first===room.id || second===room.id) &&
      output===room.output && levelOf(state,first)>0 && levelOf(state,second)>0);
    const inputFactor = 1 - .12 * secondary(state,'efficiency',room.output);
    const consumption = Object.entries(room.input).map(([id,amount]) => [id,amount*level*inputFactor]);
    const supply = Math.max(0,Math.min(1,...consumption.map(([id,amount]) => net[id]/amount)));
    for (const [id,amount] of consumption) net[id] -= amount*supply;
    const multiplier = (1 + activeStage*.10 + (state.recovery.upgrades.output ?? 0)*.10 +
      (state.recovery.upgrades.automation ?? 0)*.05) * (1 + technology(state,room.output) +
      residentBoost(state,room.id) + (combination ? .25 : 0));
    const produced=room.rate*level*(1+(level-1)*.06)*supply*multiplier*maintenance(state,room.id) *
      (state.recovery.boost>now ? 2 : 1);
    net[room.output] += produced;
    buildings[room.id] = { produced, supply, consumption: Object.fromEntries(consumption.map(([id,amount])=>[id,amount*supply])) };
  }
  return { net, buildings };
}

export function add(state, loot, type = 'stock') {
  for (const [id, amount] of Object.entries(loot)) {
    const bucket = state.recovery[type];
    bucket[id] = clamp((bucket[id] ?? 0) + amount);
  }
}
export const canPay = (state,cost) => Object.entries(cost).every(([id,value]) => state.recovery.stock[id]+1e-8 >= value);
export function pay(state,cost) {
  if (!canPay(state,cost)) return false;
  add(state,Object.fromEntries(Object.entries(cost).map(([id,value])=>[id,-value])));
  return true;
}
export function log(state, title, type = 'Убежище') {
  state.recovery.log.unshift({title,type,at:state.recovery.clock});
  state.recovery.log.length=Math.min(120,state.recovery.log.length);
}
const increment = (state,key,n=1) => state.recovery.stats[key]=(state.recovery.stats[key] ?? 0)+n;

export function settle(state, wallTime) {
  const game=state.recovery;
  const previous=game.clock;
  const now=Math.max(previous,wallTime);
  const cap=3600000*(24+secondary(state,'offline')*3+(state.projects?.reserves ?? 0)*2);
  const end=Math.min(now,previous+cap);
  const project=game.researchJob;
  const complete=project && project.ends<=now ? research.find(tech=>tech.id===project.id) : null;
  const split=[previous,end];
  if (game.boost>previous && game.boost<end) split.push(game.boost);
  if (complete && project.ends>previous && project.ends<end) split.push(project.ends);
  split.sort((a,b)=>a-b);
  const earned={};
  for (let index=1;index<split.length;index++) {
    const [start,stop]=split.slice(index-1,index+1);
    if (stop<=start) continue;
    if (complete && project.ends<=start) game.tech[complete.id]=true;
    for (const [id,value] of Object.entries(rates(state,start).net)) {
      if (value>0) earned[id]=(earned[id] ?? 0)+value*(stop-start)/1000;
    }
  }
  add(state,earned);
  const wearPerHour=.35/(1+(game.upgrades.maintenance ?? 0)*.25);
  for (const room of rooms) {
    if (levelOf(state,room.id)) game.wear[room.id]=Math.min(100,(game.wear[room.id] ?? 0)+wearPerHour*(end-previous)/3600000);
  }
  game.clock=now;
  state.updated=now;
  if (complete) {
    game.tech[complete.id]=true;
    game.researchJob=null;
    log(state,complete.name,'Исследование');
  }
  const expedition=!game.mission?.reported && game.mission?.ends<=now;
  if (expedition) {
    game.mission.reported=true;
    log(state,'Группа вернулась. Отчёт ждёт решения.','Экспедиция');
  }
  return { duration:now-previous, earned, expedition, research:complete?.name };
}

export function buildingOffer(state,room,quantity) {
  const current=levelOf(state,room.id);
  const discount=1-.08*secondary(state,'cost',room.output);
  const cost={};
  let amount=0;
  const allowed=!room.requires || levelOf(state,room.requires[0])>=room.requires[1] || current>0;
  for (let i=current;i<Math.min(100,current+quantity);i++) {
    const next={...cost};
    for (const [id,value] of Object.entries(room.cost)) next[id]=(next[id] ?? 0)+Math.ceil(value*1.25**i*discount);
    if (quantity===Infinity && !canPay(state,next)) break;
    Object.assign(cost,next);
    amount++;
  }
  return {cost,amount,allowed};
}

export function build(state,room,quantity) {
  const offer=buildingOffer(state,room,quantity);
  if (!offer.allowed || !offer.amount || !pay(state,offer.cost)) return false;
  state.recovery.rooms[room.id]+=offer.amount;
  increment(state,'build',offer.amount);
  log(state,`${room.name} · уровень ${levelOf(state,room.id)}`,'Строительство');
  return true;
}

export function discover(state, tech) {
  const game=state.recovery;
  if (game.tech[tech.id] || game.researchJob || !levelOf(state,'lab') ||
      (tech.tier>0 && !game.tech[`${tech.column}-${tech.tier-1}`]) || !pay(state,tech.cost)) return false;
  if (tech.tier>0) {
    const duration=Math.ceil((22+tech.tier*18)/(1+(levelOf(state,'lab')-1)*.06));
    game.researchJob={id:tech.id,ends:game.clock+duration*1000};
    log(state,`Начато · ${tech.name}`,'Исследование');
    return true;
  }
  game.tech[tech.id]=true;
  log(state,tech.name,'Исследование');
  return true;
}

export function gather(state) {
  const game=state.recovery;
  if (game.clock-game.lastTap<220) return 0;
  game.lastTap=game.clock;
  const amount=1+levelOf(state,'toolbench')+(game.upgrades.manual ?? 0)*2;
  add(state,{scrap:amount});
  increment(state,'clicks');
  return amount;
}

export function launchExpedition(state, district) {
  const game=state.recovery;
  if (game.mission || stage(state)<district.unlock) return false;
  const cost=district.unlock<2 ? {} : {food:district.unlock*3,...(district.unlock>4 ? {fuel:district.unlock*2} : {})};
  if (!pay(state,cost)) return false;
  const seconds=Math.ceil(district.seconds*(1-secondary(state,'expedition')*.035));
  game.mission={id:district.id,started:game.clock,ends:game.clock+seconds*1000};
  log(state,`Группа отправилась в район «${district.name}».`,'Экспедиция');
  return true;
}

export function expeditionReward(state, choice) {
  const game=state.recovery;
  const mission=game.mission;
  if (!mission || mission.ends>game.clock) return false;
  const district=districts.find(entry=>entry.id===mission.id);
  if (!district) {
    add(state,mission.legacyLoot ?? {});
    increment(state,'sorties');
    game.mission=null;
    return true;
  }
  const first=!game.explored[district.id];
  game.explored[district.id]=(game.explored[district.id] ?? 0)+1;
  state.completed[district.id] ??= game.clock;
  add(state,district.loot);
  if (choice==='help') {
    const recruit=specialists.findIndex((person,index)=>!game.recruited[index] && levelOf(state,person[2]));
    if (recruit>=0) {
      game.recruited[recruit]=true;
      log(state,`${specialists[recruit][0]} присоединяется к убежищу.`,'Выжившие');
    } else add(state,{data:8+district.unlock*3});
  } else add(state,{scrap:12+district.unlock*16,materials:district.unlock*3});
  if (first) add(state,{[district.unlock>5?'chip':district.unlock>2?'automation':'cache']:1},'items');
  increment(state,'sorties');
  log(state,`Отчёт принят · ${district.name}`,'Экспедиция');
  game.mission=null;
  return true;
}

export function trade(state,index) {
  const contract=trades[index];
  if (!contract || !pay(state,contract[2])) return false;
  add(state,contract[3]);
  if (contract[4]) add(state,contract[4],'items');
  increment(state,'trades');
  log(state,contract[0],'Торговля');
  return true;
}

export function useItem(state,id) {
  const game=state.recovery;
  if (!game.items[id]) return false;
  switch (id) {
    case 'boost': game.boost=Math.max(game.clock,game.boost)+120000; break;
    case 'tools': if (levelOf(state,'toolbench')>=100) return false; game.rooms.toolbench++; increment(state,'build'); break;
    case 'cache': add(state,{scrap:80,water:20,food:12}); break;
    case 'chip': add(state,{data:20}); break;
    case 'repair': if (!Object.values(game.wear).some(Boolean)) return false; game.wear={}; break;
    case 'automation': game.upgrades.automation=(game.upgrades.automation ?? 0)+1; break;
    case 'blueprint': if (levelOf(state,'workshop') || !levelOf(state,'depot')) return false; game.rooms.workshop=1; increment(state,'build'); break;
    default: return false;
  }
  game.items[id]--;
  return true;
}

export const upgrades = [
  ['manual','Точные инструменты','+2 металла за нажатие',{scrap:30}],
  ['output','Согласование смен','+10% к производству',{scrap:65,data:5}],
  ['automation','Автосортировка','+5% к производству',{parts:18,circuits:6}],
  ['maintenance','Обслуживание','−20% к будущему износу',{parts:15}],
];

export function assign(state,index,id) {
  if (!state.recovery.recruited[index] || (id && !levelOf(state,id))) return false;
  state.recovery.assignments[index]=id;
  return true;
}
export function trainingCost(state,index) {
  const level=state.recovery.training[index] ?? 0;
  return {food:12*(level+1),data:5*(level+1)};
}
export function train(state,index) {
  const game=state.recovery;
  const level=game.training[index] ?? 0;
  if (!game.recruited[index] || level>=9 || !pay(state,trainingCost(state,index))) return false;
  game.training[index]=level+1;
  log(state,`${specialists[index][0]} · подготовка уровня ${level+2}`,'Выжившие');
  return true;
}

export function claimQuest(state,quest) {
  const [id,title,,ready,reward,items]=quest;
  if (state.recovery.claimed[id] || !ready(state)) return false;
  state.recovery.claimed[id]=true;
  add(state,reward);
  if (items) add(state,items,'items');
  log(state,title,'Задание');
  return true;
}
export function upgradeCost(state,id,cost) {
  return Object.fromEntries(Object.entries(cost).map(([key,value])=>[key,Math.ceil(value*1.7**(state.recovery.upgrades[id] ?? 0))]));
}
export function upgrade(state,id,cost) {
  if ((state.recovery.upgrades[id] ?? 0)>=25 || !pay(state,upgradeCost(state,id,cost))) return false;
  state.recovery.upgrades[id]=(state.recovery.upgrades[id] ?? 0)+1;
  return true;
}

export const quests = [
  ['signal','Первый сигнал','Собрать металл 5 раз',s=>s.recovery.stats.clicks>=5,{scrap:18}],
  ['work','Час мастерской','Запустить сборщик',s=>levelOf(s,'toolbench')>=1,{}, {tools:1}],
  ['power','Вернуть электричество','Построить генераторную',s=>levelOf(s,'generator')>=1,{water:12}],
  ['clean','Чистая вода','Запустить очиститель',s=>levelOf(s,'waterworks')>=1,{food:16}],
  ['scout','Соседний двор','Завершить первую экспедицию',s=>s.recovery.stats.sorties>=1,{}, {cache:1,repair:1}],
  ['crew','Рабочая смена','Найти первого специалиста',s=>Object.keys(s.recovery.recruited).length>0,{parts:16}],
  ['radio','В эфире','Возвести радиорубку',s=>levelOf(s,'relay')>=1,{}, {chip:1}],
  ['science','Возвращение науки','Открыть первое исследование',s=>Object.keys(s.recovery.tech).length>0,{data:12}],
  ['route','Торговый маршрут','Провести три обмена',s=>s.recovery.stats.trades>=3,{}, {boost:1}],
  ['homes','Уютный квартал','Построить жилой отсек 5-го уровня',s=>levelOf(s,'quarters')>=5,{}, {automation:1}],
];

export const achievements = [
  ...rooms.flatMap(room=>[1,5,10,25,50].map((target,index)=>({
    id:`room-${room.id}-${target}`, title:`${['Первый запуск','Восстановление','Модернизация','Промышленная смена','Передовой комплекс'][index]} · ${room.name}`,
    group:'Строительство', condition:`Уровень ${target}`, met:s=>levelOf(s,room.id)>=target,
  }))),
  ...districts.map(district=>({id:'district-'+district.id,title:'Открытие · '+district.name,group:'Экспедиции',condition:'Принять первый отчёт',met:s=>Boolean(s.recovery.explored[district.id])})),
  ...branchesAwards(),
  ...stageThresholds.slice(1).map((_,index)=>({id:'stage-'+index,title:`Следующий горизонт · ${index+2}`,group:'Город',condition:`Достичь этапа ${index+2}`,met:s=>stage(s)>index})),
];
function branchesAwards() {
  return research.filter(tech=>tech.tier===7).map(tech=>({
    id:'tech-'+tech.column,title:tech.name,group:'Наука',condition:`Завершить ветку «${tech.branch}»`,met:s=>Boolean(s.recovery.tech[tech.id]),
  }));
}

export function updateAchievements(state) {
  const unlocked=[];
  for (const award of achievements) {
    if (state.recovery.awards[award.id] || !award.met(state)) continue;
    state.recovery.awards[award.id]=state.recovery.clock;
    unlocked.push(award);
  }
  if (unlocked.length) {
    add(state,{scrap:unlocked.length*12});
    for (const award of unlocked) log(state,award.title,'Достижение');
  }
  state.supplies=state.recovery.stock.scrap;
  state.intel=state.recovery.stock.data;
  return unlocked;
}
