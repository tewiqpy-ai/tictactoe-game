import { facilities, chapters } from '../survival-content.js';
import { resources, rooms, chains, stages, stageThresholds, stageMilestones, districts, specialists, research, trades, supplies, branches } from './content.mjs';
import { saveKey, migrate, format, stage, rates, add, pay, settle, levelOf, maintenance, buildingOffer, build,
  discover, gather, launchExpedition, expeditionReward, trade, useItem, upgrades, upgradeCost, upgrade,
  quests, achievements, updateAchievements, assign, claimQuest, log, development, train, trainingCost, volumeDefaults } from './engine.mjs';
import { ShelterAudio } from './audio.mjs';

if ('serviceWorker' in navigator && !window.Capacitor?.isNativePlatform?.()) {
  void navigator.serviceWorker.register('../platform-sw.js').catch(()=>{});
}

const legacyContent={facilities,sectors:chapters.flatMap(chapter=>chapter.sectors)};
const $=selector=>document.querySelector(selector);
const nav=[
  ['base','Убежище','▰'],['production','Производство','ϟ'],
  ['upgrade','Улучшения','↑'],['science','Исследования','⬡'],['expeditions','Экспедиции','⌖'],
  ['people','Выжившие','♙'],['inventory','Инвентарь','▦'],['trade','Торговля','⇄'],
  ['quests','Задания','✓'],['awards','Достижения','◈'],['log','Журнал событий','≋'],
  ['stats','Статистика','▥'],['settings','Настройки','⊙'],
];
let section='base', roomId='toolbench', routeId='homes', quantity=1, scienceTab=0;
let camera={x:0,y:0,scale:1}, inventoryQuery='', inventoryCategory='all', inventorySort='name', itemId='scrap';
let treeZoom=1;
let awardFilter='Все', writeError=false, lastRenderStage=0, toastTimer, holdTimer, holding=false;
const audio = new ShelterAudio();
const previewVolume = {};
const weatherAt = clock => ['Пыль с улиц','Туман','Редкий дождь','Чистый воздух'][Math.floor(clock/14400000)%4];
const views={base,production,upgrade:upgradesView,science,expeditions,people,inventory,
  trade:tradeView,quests:questsView,awards,log:journal,stats,settings};
const safe=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const noMotion=matchMedia('(prefers-reduced-motion: reduce)');
const read=key=>{try{return JSON.parse(localStorage.getItem(key));}catch{return null;}};
const load=()=>migrate(read(saveKey),read('orbit-save-v1'),read('ccSave'),legacyContent,Date.now());
let state=load();
const data=()=>state.recovery;
const name=id=>resources[id]?.[0] ?? id;
const costs=values=>Object.entries(values).filter(([,n])=>n>0).map(([id,n])=>`${format(n,2)} ${name(id).toLowerCase()}`).join(' · ');
const inventorySprites=[...Object.keys(resources),'boost','tools','cache','chip','repair','blueprint'];
const resourceIcon=(id,extra='')=>{
  const index=inventorySprites.indexOf(id==='automation'?'circuits':id);
  return `<span class="resource-icon ${extra}" aria-hidden="true" style="--item-x:${(index%4)*100/3}%;--item-y:${Math.floor(index/4)*100/3}%"></span>`;
};
const portrait=(index,extra='')=>`<span class="portrait ${extra}" aria-hidden="true" style="--portrait-x:${(index%4)*100/3}%;--portrait-y:${Math.floor(index/4)*50}%"></span>`;
const machineSprite=(id,size='')=>{
  const index=rooms.findIndex(room=>room.id===id);
  return `<span class="machine-art ${size}" aria-hidden="true" style="--device-x:${(index%4)*100/3}%;--device-y:${Math.floor(index/4)*100/3}%"></span>`;
};
const seconds=ms=>`${Math.ceil(Math.max(0,ms)/1000)} с`;
const action=(type,id,label,options={})=>`<button class="${options.ghost?'ghost':'primary'}" data-act="${type}" data-id="${id}" ${options.disabled?'disabled':''} ${options.cost?`data-cost="${safe(JSON.stringify(options.cost))}"`:''}>${label}</button>`;
const heading=(label,title,body='')=>`<header class="heading"><span class="eyebrow">${label}</span><h1>${title}</h1>${body?`<p>${body}</p>`:''}</header>`;
const empty=(title,body)=>`<section class="empty"><h2>${title}</h2><p>${body}</p></section>`;
const stamp=date=>new Date(date).toLocaleString('ru',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});

function save() {
  try { localStorage.setItem(saveKey,JSON.stringify(state)); writeError=false; }
  catch { writeError=true; }
  $('#save-status').textContent=writeError?'Сбой сохранения':'Локальный профиль';
}

function transaction(change, redraw = true) {
  const run=()=>{
    if (!writeError) state=load();
    const before=stage(state);
    const report=settle(state,Date.now());
    const result=change();
    const current=stage(state);
    if (current>before) log(state,`Новый этап · ${stages[current]}`,'Развитие');
    const unlocked=updateAchievements(state);
    save();
    if (redraw || current!==lastRenderStage) render();
    else updateHud();
    if (current>before) announce(stages[current]);
    else if (unlocked.length) announce(unlocked[0].title);
    if (unlocked.length || current>before) audio.play('achievement');
    else if (report.research) audio.play('research');
    return result;
  };
  return navigator.locks?.request(saveKey,run) ?? Promise.resolve(run());
}

function visibleResources() {
  const unlocked = new Set(['scrap']);
  for (const room of rooms) {
    if (levelOf(state,room.id)) unlocked.add(room.output);
  }
  return Object.keys(resources).filter(id=>unlocked.has(id) || data().stock[id]>=.01);
}
function hud() {
  const visible=visibleResources();
  const strip=$('#resource-strip');
  if (strip.dataset.keys!==visible.join()) {
    strip.dataset.keys=visible.join();
    strip.innerHTML=visible.map(id=>`<div class="resource">${resourceIcon(id)}<div><small>${name(id)}</small><b data-stock="${id}"></b></div></div>`).join('');
  }
  for (const id of visible) strip.querySelector(`[data-stock="${id}"]`).textContent=format(data().stock[id],id==='scrap'?0:1);
  for (const count of document.querySelectorAll('[data-inventory-stock]')) {
    count.textContent=format(data().stock[count.dataset.inventoryStock],1);
  }
}
function updateHud() {
  hud();
  syncAudio();
  const mission=data().mission;
  const timer=$('#mission-time');
  if (timer && mission) timer.textContent=seconds(mission.ends-Math.max(Date.now(),data().clock));
  const pending=$('#research-time');
  if (pending && data().researchJob) pending.textContent=seconds(data().researchJob.ends-Math.max(Date.now(),data().clock));
  for (const button of document.querySelectorAll('[data-cost]')) {
    const cost=JSON.parse(button.dataset.cost);
    button.disabled=Object.entries(cost).some(([id,value])=>(data().stock[id] ?? 0)<value);
  }
}
function announce(message) {
  const toast=$('#notice');
  toast.textContent=message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>toast.classList.remove('visible'),2600);
}
function syncAudio() {
  audio.setScene({
    section, stage:stage(state), weather:weatherAt(data().clock), settings:{...data().settings,...previewVolume},
    powered:levelOf(state,'generator')>0,
    conveyor:levelOf(state,'workshop')>0 || levelOf(state,'hub')>0,
  });
}

function menu() {
  const buttons=ids=>nav.filter(([id])=>ids.includes(id)).map(([id,label,icon])=>`<button data-act="nav" data-id="${id}" ${section===id?'aria-current="page"':''}><span aria-hidden="true">${icon}</span>${label}</button>`).join('');
  $('#navigation').innerHTML=buttons(nav.map(([id])=>id));
  const primary=['base','production','science','expeditions'];
  $('#phone-nav').innerHTML=buttons(primary)+`<button data-act="more"><span aria-hidden="true">···</span>Ещё</button>`;
  $('#more-nav').innerHTML=buttons(nav.map(([id])=>id).filter(id=>!primary.includes(id)));
}
function render() {
  lastRenderStage=stage(state);
  document.body.dataset.quality=data().settings.quality;
  document.body.dataset.motion=data().settings.motion && !noMotion.matches?'full':'reduced';
  document.body.dataset.stage=lastRenderStage;
  const active=document.activeElement;
  const focus=active?.closest('#screen') && active.dataset.act ? [active.dataset.act,active.dataset.id] : null;
  $('#screen').innerHTML=views[section]();
  updateHud();
  if (section==='base') updateCamera();
  if (section==='inventory') paintInventory();
  if (focus) {
    const buttons=$('#screen').querySelectorAll('[data-act]');
    Array.from(buttons).find(button=>button.dataset.act===focus[0]&&button.dataset.id===focus[1])?.focus({preventScroll:true});
  }
}
function navigate(id, push=true) {
  const previous=section;
  section=id==='build'?'production':Object.hasOwn(views,id)?id:'base';
  if (id==='build') history.replaceState(null,'','#production');
  if (push && location.hash!=='#'+section) history.pushState(null,'','#'+section);
  if ($('#more').open) $('#more').close();
  menu();render();window.scrollTo(0,0);
  if (id==='build') audio.construction();
  if (push && section!==previous) audio.play(section==='inventory'?'inventory':'tab');
}

function base() {
  const current=stage(state), room=rooms.find(room=>room.id===roomId);
  const summary=rates(state).buildings[roomId];
  const people=Object.keys(data().recruited);
  const next=stageMilestones[current+1];
  const progress=development(state);
  const phase=next?`<section class="module chain"><h2>Следующий этап · ${stages[current+1]}</h2><p>Развитие ${Math.min(progress.score,stageThresholds[current+1])} / ${stageThresholds[current+1]}
    ${next[0]?` · Технологии ${Math.min(progress.technologies,next[0])} / ${next[0]}`:''}
    ${next[1]?` · Районы ${Math.min(progress.regions,next[1])} / ${next[1]}`:''}</p></section>`:'';
  const weather=weatherAt(data().clock);
  return heading('Командный терминал',stages[current],`Этап ${current+1} из ${stages.length} · Специалистов ${Object.keys(data().recruited).length}`)+
    `<div class="base-layout"><div class="scene-area">
      <section class="scene" id="scene" tabindex="0" aria-label="Изометрическая карта убежища. Стрелки перемещают камеру, плюс и минус меняют масштаб.">
        <div class="camera" id="camera">
          ${current>=4?`<div class="city" style="--renewal:${Math.min(1,(current-3)/4)}"></div>`:''}
          <div class="weather" data-weather="${weather}"></div>
          ${rooms.map(({id,name,position:[x,y]})=> {
            const level=levelOf(state,id);
            const tier=[1,5,10,25,50].filter(threshold=>level>=threshold).length;
            return `<button class="pin ${roomId===id?'selected':''} ${level?'powered':''}" data-level="${level}" data-tier="${tier}" data-act="room" data-id="${id}" style="--x:${x}%;--y:${y}%" title="${name}" aria-label="${name}"><i></i><span>${name}</span></button>`;
          }).join('')}
          ${people.length?portrait(Number(people[0]),'worker'):''}
        </div>
        <div class="weather-note">${weather}</div>
      </section>
      <div class="zoom" role="group" aria-label="Камера">${action('zoom','out','−',{ghost:true})}${action('zoom','reset','↺',{ghost:true})}${action('zoom','in','+',{ghost:true})}</div></div>
      <div class="controls">
        <section class="machine"><span class="eyebrow">Приёмный шлюз</span><button id="gather" data-act="gather" aria-label="Собрать металлолом"><span class="machine-dial"><i></i></span><strong>Собрать металлолом</strong><small>Нажми или удерживай</small></button></section>
        <section class="module"><div class="room-top"><div><span class="eyebrow">Выбранный отсек</span><h2>${room.name}</h2></div>${machineSprite(room.id)}</div>
          <p>Уровень ${levelOf(state,room.id)} · Состояние ${Math.round(maintenance(state,room.id)*100)}%</p>
          <p>${name(room.output)} · ${format(summary?.produced ?? 0,2)} / с</p>${buildButton(room,1)}</section>
      </div>
    </div>${phase}`;
}
function buildButton(room,batch) {
  const offer=buildingOffer(state,room,batch);
  if (!offer.allowed) return `<p class="locked">Нужен отсек «${rooms.find(item=>item.id===room.requires[0]).name}»</p>`;
  const max=batch===Infinity;
  const cost=max ? buildingOffer(state,room,1).cost : offer.cost;
  const cap=levelOf(state,room.id)>=100;
  return `<div class="offer"><small>${max?'Следующий уровень · ':''}${costs(cost)}</small>${action('build',room.id,cap?'Предельный уровень':max?'Улучшить · MAX':`Улучшить ×${offer.amount}`,{disabled:cap,cost:cap?undefined:cost})}</div>`;
}
function production() {
  const output=rates(state).buildings;
  return heading('Сменный отчёт','Производство','Строй отсеки, улучшай станции и следи за выпуском ресурсов.')+
    `<div class="segments" aria-label="Количество уровней">${[1,10,100,Infinity].map(n=>`<button data-act="quantity" data-id="${n}" aria-pressed="${n===quantity}">${n===Infinity?'MAX':'×'+n}</button>`).join('')}</div>
    <div class="rows">${rooms.map(room=>`<article class="module row">
      ${machineSprite(room.id)}<div><h2>${room.name}</h2><p>Уровень ${levelOf(state,room.id)} · ${name(room.output)} ${format(output[room.id]?.produced ?? 0,2)} / с</p>
      <small>${Object.keys(room.input).length?`Расход / с · ${costs(output[room.id]?.consumption ?? room.input)}`:'Самостоятельная станция'} · Базовая прибавка ${format(room.rate,2)} / с</small></div>${buildButton(room,quantity)}</article>`).join('')}</div>
    <section class="module chain"><h2>Производственные связи</h2>${chains.map(([a,b,id,label])=>`<p><b>${label}</b> · +25% к выпуску ресурса «${name(id)}» ${levelOf(state,a)&&levelOf(state,b)?'· Активна':'· Нужны оба отсека'}</p>`).join('')}</section>`;
}
function upgradesView() {
  const g=data();
  return heading('Оснащение','Улучшения')+`<div class="rows">${upgrades.map(([id,n,e,c])=>`<article class="module row"><div><h2>${n}</h2><p>${e} за уровень · Уровень ${g.upgrades[id]??0} из 25</p></div><div class="offer"><small>${costs(upgradeCost(state,id,c))}</small>${action('upgrade',id,'Улучшить',{cost:(g.upgrades[id]??0)<25?upgradeCost(state,id,c):undefined,disabled:(g.upgrades[id]??0)>=25})}</div></article>`).join('')}</div>`;
}
function science() {
  const active=research.filter(tech=>tech.column===scienceTab);
  const project=data().researchJob;
  return heading('Научный архив','Исследования',`Освоено ${Object.keys(data().tech).length} из ${research.length} технологий`)+
    `<div class="segments branch-picker">${branches.map(([label],index)=>`<button data-act="science-tab" data-id="${index}" aria-pressed="${index===scienceTab}">${label}</button>`).join('')}</div>
    <div class="segments tree-zoom" aria-label="Масштаб древа">${action('tree','out','−',{ghost:true})}${action('tree','in','+',{ghost:true})}</div>
    <div class="research-scroll" tabindex="0"><div class="research-tree" style="--tree-zoom:${treeZoom}">${active.map(tech=>{
      const done=data().tech[tech.id];
      const available=!project && levelOf(state,'lab') && (!tech.tier || data().tech[`${tech.column}-${tech.tier-1}`]);
      const extra={cost:' · −8% к стоимости станций ресурса',efficiency:' · −12% к расходу станций ресурса',
        expedition:' · −3,5% ко времени вылазок',offline:' · +3 часа офлайн-производства'}[tech.secondary] ?? '';
      const status=done?'Освоено':project?.id===tech.id?`Готовность через <b id="research-time">${seconds(project.ends-data().clock)}</b>`:
        project?'Лаборатория занята':available?costs(tech.cost):levelOf(state,'lab')?'Нужна предыдущая технология':'Нужна лаборатория';
      return `<article class="module tech ${done?'learned':''}">${resourceIcon(tech.resource)}<div><h2>${tech.name}</h2><p>+${Math.round(tech.bonus*100)}% · ${name(tech.resource)}${extra}</p><small>${status}</small></div>${done||project?.id===tech.id?'':action('research',tech.id,'Исследовать',{disabled:!available,cost:available?tech.cost:undefined})}</article>`;
    }).join('')}</div></div>`;
}
function expeditions() {
  const district=districts.find(entry=>entry.id===routeId);
  const mission=data().mission;
  const destination=districts.find(entry=>entry.id===mission?.id);
  const ready=mission?.ends<=data().clock;
  const requirements=district.unlock<2 ? {} : {food:district.unlock*3,...(district.unlock>4 ? {fuel:district.unlock*2} : {})};
  return heading('Внешний периметр','Экспедиции',`Исследовано ${Object.keys(data().explored).length} из ${districts.length} локаций`)+
    `<div class="base-layout"><section class="scene map" aria-label="Карта районов">
    ${districts.map(({id,name,unlock,position:[x,y]})=>`<button class="pin ${routeId===id?'selected':''} ${data().explored[id]?'powered':''}" style="--x:${x}%;--y:${y}%" data-act="district" data-id="${id}" aria-label="${name}" title="${name} · этап ${unlock+1}"><i></i><span>${name}</span></button>`).join('')}
    ${mission&&!ready&&destination?`<svg class="route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M48 91 L${destination.position.join(' ')}"/></svg><i class="convoy" style="--end-x:${destination.position[0]}%;--end-y:${destination.position[1]}%;--travel-time:${(mission.ends-mission.started)/1000}s;--travel-offset:-${Math.max(0,(data().clock-mission.started)/1000)}s" aria-hidden="true"></i>`:''}</section>
    <section class="module"><div class="district-art" style="--region-x:${district.position[0]}%;--region-y:${district.position[1]}%"></div><span class="eyebrow">${district.unlock+1}-й этап</span><h2>${district.name}</h2><p>${district.story}</p>
    <p>Сложность ${district.unlock+1} из 10 · ${district.seconds} с</p><p>Добыча · ${costs(district.loot)}</p>
    ${Object.keys(requirements).length?`<p>Запасы на выход · ${costs(requirements)}</p>`:''}
    ${!mission?action('launch',district.id,stage(state)>=district.unlock?'Отправить группу':'Район пока закрыт',{disabled:stage(state)<district.unlock,cost:stage(state)>=district.unlock?requirements:undefined}):
      ready?`<h3>Отчёт экспедиции</h3><p>Группа может помочь соседям наладить связь или вернуться с дополнительными материалами.</p><div class="buttons">${action('report','help','Помочь соседям')}${action('report','stock','Забрать материалы',{ghost:true})}</div>`:
      `<p class="live">Группа на маршруте · <strong id="mission-time">${seconds(mission.ends-data().clock)}</strong></p>`}
    </section></div>
    <div class="segments district-picker">${districts.map(({id,name})=>`<button data-act="district" data-id="${id}" aria-pressed="${routeId===id}">${name}</button>`).join('')}</div>`;
}
function people() {
  const recruited=Object.keys(data().recruited);
  return heading('Кадры','Выжившие',`Команда · ${recruited.length} из ${specialists.length}`)+
    (!recruited.length?empty('Радио молчит','Отправь экспедицию и помоги соседям после возвращения группы.'):`<div class="rows">${recruited.map(index=>{
      const person=specialists[index];
      const trained=data().training[index] ?? 0;
      const cost=trainingCost(state,index);
      return `<article class="module row">${portrait(Number(index))}<div><h2>${person[0]}</h2><p>${person[1]} · Уровень ${trained+1} · Специализация «${rooms.find(r=>r.id===person[2]).name}»</p><small>${person[3]} · +${15+5*trained}% к назначенному отсеку, +${30+5*trained}% по специальности.</small></div>
        <div class="staff-actions"><label>Рабочее место<select data-person="${index}"><option value="">Не назначено</option>${rooms.filter(room=>levelOf(state,room.id)).map(room=>`<option value="${room.id}" ${data().assignments[index]===room.id?'selected':''}>${room.name}</option>`).join('')}</select></label>${trained<9?`<small>${costs(cost)}</small>${action('train',index,'Обучить',{cost})}`:''}</div></article>`;
    }).join('')}</div>`);
}
function inventory() {
  return heading('Складской учёт','Инвентарь')+`<div class="inventory-controls">
    <label>Поиск<input id="search-items" value="${safe(inventoryQuery)}" placeholder="Название предмета"></label>
    <label>Категория<select id="item-category"><option value="all">Все</option><option value="resources" ${inventoryCategory==='resources'?'selected':''}>Ресурсы</option><option value="gear" ${inventoryCategory==='gear'?'selected':''}>Предметы и чертежи</option></select></label>
    <label>Сортировка<select id="item-sort"><option value="name">По названию</option><option value="quantity" ${inventorySort==='quantity'?'selected':''}>По количеству</option></select></label>
    </div><div id="inventory-content"></div>`;
}
function paintInventory() {
  const inventory=$('#inventory-content');
  if (!inventory) return;
  const entries=[...visibleResources().map(id=>[id,name(id),resources[id][1],data().stock[id],'resources']),
    ...Object.entries(supplies).map(([id,[label,info]])=>[id,label,info,data().items[id]??0,'gear'])].filter(([,label,,,category])=>
    (inventoryCategory==='all'||category===inventoryCategory)&&label.toLowerCase().includes(inventoryQuery.toLowerCase()));
  entries.sort((a,b)=>inventorySort==='quantity'?b[3]-a[3]||a[1].localeCompare(b[1],'ru'):a[1].localeCompare(b[1],'ru'));
  const current=entries.find(([id])=>id===itemId) ?? entries[0];
  inventory.innerHTML=current?`<div class="base-layout"><div class="item-grid">${entries.map(([id,label,,amount])=>
    `<button data-act="item" data-id="${id}" aria-pressed="${id===current[0]}">${resourceIcon(id)}<span>${label}</span><b ${resources[id]?`data-inventory-stock="${id}"`:''}>${format(amount,1)}</b></button>`).join('')}</div>
    <section class="module item-detail">${resourceIcon(current[0],'large')}<h2>${current[1]}</h2><p>${current[2]}</p>${current[4]==='gear'?action('use',current[0],'Использовать',{disabled:!current[3]}):''}</section></div>`:empty('Совпадений нет','Измени запрос или категорию.');
}
function tradeView() {
  return heading('Караванный канал','Торговля')+`<div class="rows">${trades.map(([label,n,c,r,items],index)=>`<article class="module row">${portrait(index<2?10:11)}<div><span class="eyebrow">${n}</span><h2>${label}</h2><p>Отдать · ${costs(c)}</p><p>Получить · ${items?'Чертёж мастерской':costs(r)}</p></div>${action('trade',index,'Обменять',{cost:c})}</article>`).join('')}</div>
    <section class="module chain"><h2>История обменов</h2>${historyList(data().log.filter(event=>event.type==='Торговля'),'После первого обмена здесь появится запись.')}</section>`;
}
function questsView() {
  return heading('План восстановления','Задания')+`<div class="rows">${quests.map(q=>{
    const [id,title,condition,met,reward,items]=q;
    const finished=data().claimed[id];
    return `<article class="module row"><div><h2>${title}</h2><p>${condition}</p><small>Награда · ${items?Object.keys(items).map(id=>supplies[id][0]).join(', '):costs(reward)}</small></div>${action('quest',id,finished?'Получено':'Забрать награду',{disabled:finished||!met(state)})}</article>`;
  }).join('')}</div>`;
}
function awards() {
  const groups=['Все',...new Set(achievements.map(a=>a.group))];
  return heading('Хроника города','Достижения',`Открыто ${Object.keys(data().awards).length} из ${achievements.length}`)+
    `<div class="segments">${groups.map(group=>`<button data-act="award-group" data-id="${group}" aria-pressed="${awardFilter===group}">${group}</button>`).join('')}</div>
    <div class="awards">${achievements.filter(a=>awardFilter==='Все'||awardFilter===a.group).map(a=>`<article class="module award ${data().awards[a.id]?'achieved':''}"><span class="medal" aria-hidden="true">✦</span><div><h2>${a.title}</h2><p>${a.condition}</p><small>${data().awards[a.id]?'Получено':'Награда · 12 металла'}</small></div></article>`).join('')}</div>`;
}
function historyList(events,fallback) {
  return events.length?`<ol class="events">${events.map(event=>`<li><time>${stamp(event.at)}</time><div><b>${safe(event.title)}</b><small>${safe(event.type)}</small></div></li>`).join('')}</ol>`:`<p>${fallback}</p>`;
}
function journal() {
  return heading('Лента смены','Журнал событий')+`<section class="module">${historyList(data().log,'Записи появятся после первого улучшения или экспедиции.')}</section>`;
}
function stats() {
  const g=data(), net=rates(state).net;
  const items=[['Этап',stage(state)+1],['Уровни построек',Object.values(g.rooms).reduce((sum,n)=>sum+n,0)],
    ['Ручной сбор',g.stats.clicks??0],['Экспедиции',g.stats.sorties??0],['Районы',Object.keys(state.completed).length],
    ['Технологии',Object.keys(g.tech).length],['Обмены',g.stats.trades??0],['Специалисты',Object.keys(g.recruited).length]];
  return heading('Сводка','Статистика')+`<dl class="stats">${items.map(([label,n])=>`<div><dt>${label}</dt><dd>${format(n)}</dd></div>`).join('')}</dl>
    <section class="module chain"><h2>Чистое производство</h2>${visibleResources().map(id=>`<p>${name(id)} · ${format(net[id],2)} / с</p>`).join('')}</section>`;
}
function settings() {
  const s=data().settings;
  return heading('Системный терминал','Настройки')+`<section class="module settings">
    <label>Качество графики<select data-setting="quality">${[['low','Экономичное'],['medium','Среднее'],['high','Высокое'],['ultra','Ультра']].map(([value,label])=>`<option value="${value}" ${s.quality===value?'selected':''}>${label}</option>`).join('')}</select></label>
    <label>Декоративные анимации<input type="checkbox" ${s.motion?'checked':''} data-setting="motion"></label>
    <label>Вибрация<input type="checkbox" ${s.vibration?'checked':''} data-setting="vibration"></label>
    <p>Прогресс записывается автоматически. Облачные копии доступны через профиль игровой платформы.</p></section>
    <section class="module settings audio-settings"><h2>Звук</h2>
    ${[['master','Общая громкость'],['music','Музыка'],['effects','Звуковые эффекты'],
      ['ambience','Окружающий мир'],['interface','Звуки интерфейса']].map(([key,label])=>
      `<label class="volume"><span>${label}</span><input type="range" min="0" max="100" value="${s[key]}" data-setting="${key}" aria-label="${label}"><output aria-hidden="true">${s[key]}%</output></label>`).join('')}
    <label>Мягкий звук<input type="checkbox" ${s.softAudio?'checked':''} data-setting="softAudio"></label></section>`;
}

function updateCamera() {
  const element=$('#camera');
  if (!element) return;
  element.dataset.zoomed=String(camera.scale>1);
  element.style.transform=`translate(${camera.x}px,${camera.y}px) scale(${camera.scale})`;
}
function zoomCamera(delta) {
  camera.scale=Math.max(1,Math.min(2,camera.scale+delta));
  if (camera.scale===1) camera.x=camera.y=0;
  updateCamera();
}
function moveCamera(dx,dy) {
  const edge=(camera.scale-1)*180;
  camera.x=Math.max(-edge,Math.min(edge,camera.x+dx));
  camera.y=Math.max(-edge,Math.min(edge,camera.y+dy));
  updateCamera();
}
function collect() {
  void transaction(()=>gather(state),false).then(amount=>{
    if (!amount) return;
    const control=$('#gather');
    if (control) {
      control.classList.remove('collecting');
      requestAnimationFrame(()=>control.classList.add('collecting'));
      const spark=document.createElement('span');
      spark.className='yield';spark.textContent='+'+format(amount);control.append(spark);
      setTimeout(()=>spark.remove(),520);
    }
    audio.play('gather');
    if (data().settings.vibration) navigator.vibrate?.(16);
  });
}
const commands={
  build:id=>build(state,rooms.find(room=>room.id===id),section==='base'?1:quantity),
  upgrade:id=>upgrade(state,id,upgrades.find(upgrade=>upgrade[0]===id)[3]),
  research:id=>discover(state,research.find(tech=>tech.id===id)),
  launch:id=>launchExpedition(state,districts.find(district=>district.id===id)),
  report:id=>expeditionReward(state,id),trade:id=>trade(state,Number(id)),use:id=>useItem(state,id),
  train:id=>train(state,Number(id)),
  quest:id=>claimQuest(state,quests.find(quest=>quest[0]===id)),
};
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-act]');
  if (!button) return;
  const {act,id}=button.dataset;
  if (act==='gather') { if (!holding) collect();holding=false;return; }
  if (act==='nav') {navigate(id);return;}
  if (act==='more') {$('#more').showModal();audio.play('tab');return;}
  if (act==='dismiss') {$('#offline-report').hidden=true;return;}
  if (act==='item') {itemId=id;paintInventory();return;}
  if (act==='room') {
    roomId=id;
    if (camera.scale>1) {
      const room=rooms.find(item=>item.id===id);
      const bounds=$('#scene').getBoundingClientRect();
      camera.x=(50-room.position[0])*bounds.width*(camera.scale-1)/100;
      camera.y=(50-room.position[1])*bounds.height*(camera.scale-1)/100;
    }
    render();return;
  }
  if (act==='district') {routeId=id;render();return;}
  if (act==='science-tab') {scienceTab=Number(id);render();return;}
  if (act==='tree') {
    treeZoom=Math.min(1.75,Math.max(.75,treeZoom+(id==='in'?.25:-.25)));
    $('.research-tree').style.setProperty('--tree-zoom',treeZoom);
    return;
  }
  if (act==='award-group') {awardFilter=id;render();return;}
  if (act==='quantity') {quantity=Number(id);render();return;}
  if (act==='zoom') {
    if (id==='reset') {camera={x:0,y:0,scale:1};updateCamera();}
    else zoomCamera(id==='in'?.25:-.25);
    return;
  }
  if (commands[act]) {
    let cue='confirm';
    void transaction(()=>{
      if (act==='build') cue=levelOf(state,id)>0?'upgrade':'build';
      if (act==='upgrade' || act==='research') cue=act;
      return commands[act](id);
    }).then(result=>{
      if (result) {
        audio.play(cue);
        if (act==='build' && cue==='build') audio.construction();
        if(section==='inventory')paintInventory();
      }
      else announce('Действие пока недоступно');
    });
  }
});
let drag;
const touches=new Map();
document.addEventListener('pointerdown',event=>{
  const control=event.target.closest('#gather');
  if (control && event.isPrimary && event.button===0) {
    holding=false;control.setPointerCapture?.(event.pointerId);
    holdTimer=setTimeout(function repeat(){holding=true;collect();holdTimer=setTimeout(repeat,260);},320);
    return;
  }
  const area=event.target.closest('#scene');
  if (area && event.pointerType==='touch' && !event.target.closest('.zoom')) {
    touches.set(event.pointerId,[event.clientX,event.clientY]);
  }
  if (area && camera.scale>1 && !event.target.closest('button')) {
    area.setPointerCapture?.(event.pointerId);
    drag={x:event.clientX,y:event.clientY,id:event.pointerId};
  }
});
document.addEventListener('pointermove',event=>{
  if (touches.has(event.pointerId)) {
    const distance=()=>{
      const [[x1,y1],[x2,y2]]=touches.values();
      return Math.hypot(x1-x2,y1-y2);
    };
    const before=touches.size===2?distance():0;
    touches.set(event.pointerId,[event.clientX,event.clientY]);
    if (before) {zoomCamera((distance()-before)/130);return;}
  }
  if (drag?.id!==event.pointerId) return;
  moveCamera(event.clientX-drag.x,event.clientY-drag.y);
  drag={x:event.clientX,y:event.clientY,id:event.pointerId};
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) document.addEventListener(type,event=>{
  touches.delete(event.pointerId);
  if (event.isPrimary) clearTimeout(holdTimer);
  if (drag?.id===event.pointerId) drag=null;
});
document.addEventListener('keydown',event=>{
  if (event.target.id!=='scene') return;
  const directions={ArrowLeft:[25,0],ArrowRight:[-25,0],ArrowUp:[0,25],ArrowDown:[0,-25]};
  if (directions[event.key]) {event.preventDefault();moveCamera(...directions[event.key]);}
  if (['+','=','-'].includes(event.key)) {event.preventDefault();zoomCamera(event.key==='-'?-.25:.25);}
});
document.addEventListener('input',event=>{
  const el=event.target;
  if (el.id==='search-items') {inventoryQuery=el.value;paintInventory();}
  const key=el.dataset.setting;
  if (Object.hasOwn(volumeDefaults,key)) {
    const value=Number(el.value);
    el.closest('label').querySelector('output').value=`${value}%`;
    previewVolume[key]=value;
    syncAudio();
  }
});
document.addEventListener('change',event=>{
  const el=event.target;
  if (el.id==='item-category') {inventoryCategory=el.value;paintInventory();return;}
  if (el.id==='item-sort') {inventorySort=el.value;paintInventory();return;}
  if (el.dataset.person) void transaction(()=>assign(state,Number(el.dataset.person),el.value));
  if (el.dataset.setting) {
    const key=el.dataset.setting;
    const value=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;
    const audioSetting=Object.hasOwn(volumeDefaults,key) || key==='softAudio';
    void transaction(()=>{
      if (previewVolume[key]===value) delete previewVolume[key];
      data().settings[key]=value;
    },!audioSetting);
  }
});
window.addEventListener('popstate',()=>navigate(location.hash.slice(1),false));
window.addEventListener('storage',event=>{
  if (event.key===saveKey) {state=load();updateHud();}
});
document.addEventListener('visibilitychange',()=>{
  document.body.dataset.paused=String(document.hidden);
  audio.setHidden(document.hidden);
  if (document.hidden) clearTimeout(holdTimer);
  else void transaction(()=>{},section==='expeditions'||section==='science');
});
window.addEventListener('pagehide',()=>audio.setHidden(true));
window.addEventListener('pageshow',()=>audio.setHidden(document.hidden));
for (const event of ['pointerup','keydown','click']) {
  document.addEventListener(event,event=>{if (event.isTrusted) audio.unlock();},{capture:true});
}
noMotion.addEventListener('change',render);

let report;
// Settle and persist before exposing any controls so a second tab cannot claim the same interval.
const initialize=()=>{
  state=load();
  report=settle(state,Date.now());
  updateAchievements(state);
  save();
};
await (navigator.locks?.request(saveKey,initialize) ?? Promise.resolve(initialize()));
if (report.duration>=60000 && (Object.keys(report.earned).length || report.expedition || report.research)) {
  const panel=$('#offline-report');
  panel.hidden=false;
  panel.innerHTML=`<strong>Отчёт за ${format(report.duration/60000)} мин</strong>
    ${Object.keys(report.earned).length?`<p>${costs(report.earned)}</p>`:''}
    ${report.expedition?'<p>Группа вернулась к убежищу.</p>':''}
    ${report.research?`<p>Завершено исследование «${safe(report.research)}».</p>`:''}
    ${action('dismiss','','Закрыть',{ghost:true})}`;
}
navigate(location.hash.slice(1),false);
setInterval(()=>{
  if (document.hidden) return;
  const ended=data().mission && !data().mission.reported && data().mission.ends<=Date.now();
  const learned=data().researchJob && data().researchJob.ends<=Date.now();
  if (ended||learned) void transaction(()=>{},section==='expeditions'||section==='science');
  else {
    if (!writeError) state=load();
    settle(state,Date.now());
    updateHud();
  }
},1500);
