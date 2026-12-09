import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, Coins, Gift, LockKey, Planet, RocketLaunch, Sparkle, Star, X } from '@phosphor-icons/react'
import { worlds } from '../engine/campaign.ts'
import { boosterKeys } from '../engine/types.ts'
import { achievements, cosmetics, counters, dayFrom, shop, starCount, tasksFor, visitLoot, type Loot, type Settings } from '../state/economy.ts'
import { levelAt, selectAccount, sync, useJourney } from '../state/store.ts'
import { outcome } from '../engine/board.ts'
import { art, boosters, type Translate } from './labels.ts'

export function Dialog({title,children,onClose,t}:{title:string;children:ReactNode;onClose:()=>void;t:Translate}) {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node=ref.current
    node?.showModal()
    return ()=>{if(node?.open)node.close()}
  },[])
  return <dialog ref={ref} className="dialog" aria-labelledby="modal-heading" onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
    <div className="dialog-body">
      <header><h2 id="modal-heading">{title}</h2><button className="icon-btn" onClick={onClose} aria-label={t('Закрыть','Close')}><X size={21}/></button></header>
      {children}
    </div>
  </dialog>
}

export function MapPanel({t,play,initial}:{t:Translate;play:(id:number)=>void;initial?:number}) {
  const p=useJourney(s=>s.profile)
  const [chapter,setChapter]=useState<number|undefined>(initial)
  const [page,setPage]=useState(()=>initial===undefined?0:Math.min(4,Math.max(0,Math.floor((p.unlocked-1-initial*100)/20))))
  if(chapter===undefined)return <div className="all-worlds">{worlds.map((w,i)=>{
    const locked=p.unlocked<=i*100
    const cleared=Math.min(100,Math.max(0,p.unlocked-1-i*100))
    return <button key={i} style={{'--world':w.tint} as CSSProperties} onClick={()=>{setChapter(i);setPage(Math.min(4,Math.floor(cleared/20)))}}>
      <img src={art('world-'+i)} alt="" /><span><b>{t(w.ru,w.en)}</b><small>{cleared} / 100 {t('уровней','levels')}</small></span>{locked && <LockKey size={18}/>}
    </button>
  })}</div>
  const world=worlds[chapter], offset=chapter*100+page*20
  return <section className="planet-map" style={{'--world':world.tint} as CSSProperties}>
    <button className="text-button" onClick={()=>setChapter(undefined)}><ArrowLeft/> {t('Все планеты','All worlds')}</button>
    <div className="map-title"><img src={art('world-'+chapter)} alt=""/><div><h3>{t(world.ru,world.en)}</h3><span>{offset+1}–{offset+20}</span></div></div>
    <div className="level-path">{Array.from({length:20},(_,i)=>{
      const id=offset+i+1, level=levelAt(id), locked=id>p.unlocked
      return <button aria-label={t('Уровень','Level')+' '+id+(locked?' · '+t('закрыт','locked'):'')} disabled={locked} key={id}
        className={'level-node '+level.difficulty+(id===p.unlocked?' current':'')} onClick={()=>play(id)}>
        {id%100===0 ? <Sparkle size={20}/> : locked ? <LockKey size={15}/> : <span>{id}</span>}
        {!locked && id%100===0 && <span>{id}</span>}
        {p.medals[id] && <small aria-label={p.medals[id].stars+' ★'}>{'★'.repeat(p.medals[id].stars)}</small>}
      </button>
    })}</div>
    <div className="pager">
      <button className="icon-btn" aria-label={t('Предыдущие уровни','Previous levels')} disabled={!page} onClick={()=>setPage(page-1)}><ArrowLeft/></button>
      <span>{page+1} / 5</span>
      <button className="icon-btn" aria-label={t('Следующие уровни','More levels')} disabled={page===4} onClick={()=>setPage(page+1)}><ArrowRight/></button>
    </div>
  </section>
}

function lootText(loot:Loot,t:Translate) {
  return [loot.coins ? loot.coins+' '+t('монет','coins') : '',...Object.entries(loot.items ?? {}).map(([i,n])=>{
    const label=boosters[i as keyof typeof boosters]
    return n+' × '+t(label[0],label[1])
  }),loot.cosmetic?t('деталь корабля','ship part'):''].filter(Boolean).join(' · ')
}

export function Missions({t}:{t:Translate}) {
  const {profile,append}=useJourney()
  const [filter,setFilter]=useState('daily')
  const day=dayFrom(Date.now())
  const tasks=tasksFor(day).filter(x=>x.bucket.startsWith(filter==='daily'?'d':'w'))
  return <>
    <div className="tabs">
      {[['daily',t('Сегодня','Daily')],['week',t('Неделя','Weekly')],['awards',t('Достижения','Achievements')]].map(([key,title])=>
        <button key={key} aria-pressed={key===filter} onClick={()=>setFilter(key)}>{title}</button>)}
    </div>
    {filter==='awards' ? <div className="rows">{achievements.map(a=>{
      const key='achievement:'+a.id, claimed=profile.claimed.includes(key)
      return <article className="data-row" key={key}><Star size={23}/><div><b>{t(a.ru,a.en)}</b><small>{lootText(a.loot,t)}</small></div>
        <button className="button quiet" disabled={claimed||!a.test(profile)} onClick={()=>append({kind:'quest',key},day)}>{claimed?t('Получено','Claimed'):t('Забрать','Claim')}</button></article>
    })}</div> : <div className="rows">{tasks.map(({quest,bucket,key})=>{
      const progress=Math.min(quest.target,(profile.stats[bucket] ?? counters())[quest.field]), claimed=profile.claimed.includes(key)
      return <article className="data-row" key={key}><Sparkle size={22}/><div><b>{t(quest.ru,quest.en)}</b><small>{progress} / {quest.target} · {lootText(quest.loot,t)}</small>
        <progress value={progress} max={quest.target}/></div>
        <button className="button quiet" disabled={claimed||progress<quest.target} onClick={()=>append({kind:'quest',key},day)}>{claimed?t('Получено','Claimed'):t('Забрать','Claim')}</button>
      </article>
    })}</div>}
  </>
}

export function Calendar({t}:{t:Translate}) {
  const {profile,append}=useJourney()
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('')
  async function claim(){
    setBusy(true);setMessage('')
    try {
      const {clock,client}=await import('../state/cloud.ts')
      const trusted=await clock()
      if(trusted.day<=useJourney.getState().profile.lastVisit){setMessage(t('Награда за сегодня уже получена.','Today’s reward has been claimed.'));return}
      append({kind:'visit',trustedDay:trusted.day,proof:trusted.proof},trusted.day)
      if(client) await sync()
      setMessage(t('Награда добавлена в инвентарь.','Reward added to your inventory.'))
    }catch{setMessage(t('Подключись к интернету для проверки дня.','Connect to the internet to verify the date.'))}
    finally{setBusy(false)}
  }
  const count=profile.visits%30, start=count<7?1:count<14?8:count<21?15:22
  const slots=[...new Set([...Array.from({length:Math.min(7,31-start)},(_,i)=>start+i),14,30])].sort((a,b)=>a-b)
  return <>
    <p className="dialog-copy">{t('Каждый день можно забрать подарок. После пропуска цикл продолжается с того же места.','Claim one gift each day. Missed days never reset the cycle.')}</p>
    <div className="calendar">{slots.map(i=><article key={i} className={(i<=count?'collected ':'')+(i===count+1?'today':'')}>
      {i<=count?<Check size={23}/>:<Gift size={24}/>}<b>{t('День','Day')} {i}</b><small>{lootText(visitLoot(i),t)}</small>
    </article>)}</div>
    <button className="button primary wide" disabled={busy} onClick={()=>void claim()}><Gift size={19}/>{busy?t('Проверяем дату…','Checking the date…'):t('Забрать подарок','Claim gift')}</button>
    {message && <p className="dialog-copy" role="status">{message}</p>}
  </>
}

export function Inventory({t}:{t:Translate}) {
  const {profile,append}=useJourney()
  return <><p className="balance"><Coins size={20}/> {profile.coins.toLocaleString(profile.settings.lang)}</p>
    <div className="rows">{boosterKeys.map(key=><article className="data-row" key={key}>
      <Sparkle size={21}/><div><b>{t(boosters[key][0],boosters[key][1])}</b><small>{t(boosters[key][2],boosters[key][3])}</small></div>
      <span className="owned">×{profile.bag[key]}</span>
      <button className="button quiet" disabled={profile.coins<shop[key]} onClick={()=>append({kind:'buy',item:key})} aria-label={t('Купить','Buy')+' '+t(boosters[key][0],boosters[key][1])+' · '+shop[key]}><Coins size={15}/>{shop[key]}</button>
    </article>)}</div></>
}

export function Hangar({t}:{t:Translate}) {
  const {profile,append}=useJourney()
  const [angle,setAngle]=useState(1), drag=useRef<number|null>(null)
  const unlocks=profile.cosmetics.filter(x=>x.startsWith('chapter-')||x==='solar')
  const equippedPart=profile.equipped.find(x=>x.startsWith('chapter:'))
  const chapter=Number(equippedPart?.split('-').at(-1))
  const hull=profile.equipped.includes('hull:livery') ? '#ffb970' : worlds[chapter-1]?.tint ?? '#83d9ff'
  return <>
    <div className={'hangar-ship '+(profile.equipped.includes('engine:ion')?'ion ':'')+(profile.equipped.includes('charm:beacon')?'beacon ':'')+(profile.equipped.includes('cockpit:cockpit')?'cockpit':'')} style={{'--hull':hull} as CSSProperties}
      onPointerDown={e=>{drag.current=e.clientX;e.currentTarget.setPointerCapture(e.pointerId)}}
      onPointerMove={e=>{if(drag.current!==null && Math.abs(e.clientX-drag.current)>17){setAngle(a=>(a+(e.clientX>drag.current!?1:11))%12);drag.current=e.clientX}}}
      onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}>
      <div role="img" aria-label={t('Космический корабль','Spaceship')} style={{backgroundPosition:(angle*100/11)+'% 50%',backgroundImage:'url('+art(chapter ? 'ships-chapter-'+chapter:'ships')+')'}}/>
    </div>
    <label className="slide-row"><span>{t('Повернуть корабль','Rotate ship')}</span><input type="range" min="0" max="11" value={angle} onChange={e=>setAngle(+e.target.value)}/></label>
    <div className="rows">{cosmetics.map(item=>{
      const own=profile.cosmetics.includes(item.id),active=profile.equipped.includes(item.category+':'+item.id)
      return <article className="data-row" key={item.id}><Sparkle size={22} color={item.color}/><div><b>{t(item.ru,item.en)}</b></div>
        <button className="button quiet" disabled={active||(!own&&profile.coins<item.price)} onClick={()=>append({kind:own?'equip':'buy',item:item.id})}>{active?t('Выбрано','Equipped'):own?t('Выбрать','Equip'):item.price+' '+t('монет','coins')}</button>
      </article>
    })}{unlocks.map(item=><article className="data-row" key={item}><RocketLaunch size={22}/><div><b>{item==='solar'?t('Солнечный корпус','Solar hull'):t('Деталь главы','Chapter part')+' '+item.split('-')[1]}</b></div>
      <button className="button quiet" disabled={profile.equipped.includes('chapter:'+item)} onClick={()=>append({kind:'equip',item})}>{t('Выбрать','Equip')}</button></article>)}</div>
  </>
}

export function Options({t}:{t:Translate}) {
  const {profile,settings}=useJourney()
  const s=profile.settings
  const toggles:[keyof Pick<Settings,'contrast'|'reduced'|'flashes'|'shake'|'vibration'|'background'>,string][]=[
    ['contrast',t('Высокий контраст','High contrast')],['reduced',t('Меньше движения','Reduce motion')],['flashes',t('Вспышки','Flashes')],
    ['shake',t('Тряска поля','Screen shake')],['vibration',t('Вибрация','Vibration')],['background',t('Фоновые эффекты','Background effects')],
  ]
  return <div className="settings">
    <label className="slide-row">{t('Язык','Language')}<select aria-label={t('Язык','Language')} value={s.lang} onChange={e=>settings({lang:e.target.value as Settings['lang']})}><option value="ru">Русский</option><option value="en">English</option></select></label>
    <label className="slide-row">{t('Графика','Graphics')}<select value={s.quality} onChange={e=>settings({quality:e.target.value as Settings['quality']})}>
      <option value="low">{t('Низкая','Low')}</option><option value="medium">{t('Средняя','Medium')}</option><option value="high">{t('Высокая','High')}</option></select></label>
    <label className="slide-row">{t('Частота кадров','Frame rate')}<select value={s.fps} onChange={e=>settings({fps:+e.target.value as Settings['fps']})}>{[30,60,90,120].map(i=><option key={i}>{i}</option>)}</select></label>
    <label className="slide-row">{t('Музыка','Music')}<input type="range" min="0" max="1" step=".05" value={s.music} onChange={e=>settings({music:+e.target.value})}/></label>
    <label className="slide-row">{t('Звуки','Effects')}<input type="range" min="0" max="1" step=".05" value={s.effects} onChange={e=>settings({effects:+e.target.value})}/></label>
    {toggles.map(([key,label])=><label className="slide-row" key={key}>{label}<input type="checkbox" checked={s[key]} onChange={e=>settings({[key]:e.target.checked})}/></label>)}
  </div>
}

export function Account({t,email:account,enabled,onAuth}:{t:Translate;email?:string;enabled:boolean;onAuth:(email?:string)=>void}) {
  const {profile,save,resume}=useJourney()
  const [email,setEmail]=useState(''),[token,setToken]=useState(''),[waiting,setWaiting]=useState(false),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  async function submit(e:FormEvent) {
    e.preventDefault();setBusy(true);setMessage('')
    try {
      const {client}=await import('../state/cloud.ts')
      if(!client)return
      if(waiting) {
        const {error,data}=await client.auth.verifyOtp({email,token,type:'email'})
        if(error)throw error
        await selectAccount(data.session?.user.id)
        onAuth(email)
        await sync()
      }else {
        const {error}=await client.auth.signInWithOtp({email})
        if(error)throw error
        setWaiting(true)
      }
    }catch{setMessage(t('Не удалось завершить действие. Проверь почту, код и подключение.','Check your email, code and connection, then try again.'))}
    finally{setBusy(false)}
  }
  return <>
    <div className="profile-summary"><Planet size={27}/><div><b>{account||t('Гость','Guest')}</b><small>{starCount(profile)} ★ · {Math.min(profile.unlocked-1,1000)} / 1000</small></div></div>
    {!enabled ? <p className="dialog-copy">{t('Прогресс сохранён на устройстве. Для облака нужен подключённый проект Supabase.','Progress is saved on this device. Cloud saves require a connected Supabase project.')}</p>
      : account ? <div className="account-actions"><button className="button quiet" onClick={()=>{setMessage(t('Синхронизация…','Syncing…'));void sync().then(()=>setMessage(t('Прогресс синхронизирован.','Progress synced.'))).catch(()=>setMessage(t('Синхронизация сейчас недоступна.','Sync is currently unavailable.')))}}>{t('Синхронизировать','Sync now')}</button>
        <button className="button quiet" onClick={()=>void import('../state/cloud.ts').then(async({client})=>{await client?.auth.signOut();onAuth(undefined)})}>{t('Выйти','Sign out')}</button></div>
      : <form className="account-form" onSubmit={e=>void submit(e)}>
        <label>{t('Почта','Email')}<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} readOnly={waiting}/></label>
        {waiting && <label>{t('Код из письма','Code from email')}<input inputMode="numeric" autoComplete="one-time-code" required value={token} onChange={e=>setToken(e.target.value.trim())}/></label>}
        <button className="button primary" disabled={busy}>{waiting?t('Подтвердить','Verify'):t('Получить код','Send code')}</button>
      </form>}
    {message && <p className="dialog-copy" role="status">{message}</p>}
    {save.runs.some(run=>outcome(run.board,levelAt(run.level))==='active') && <div className="rows">
      <h3>{t('Незавершённые партии','Saved games')}</h3>
      {save.runs.filter(run=>outcome(run.board,levelAt(run.level))==='active').slice(0,6).map(run=><article className="data-row" key={run.id}><Star size={18}/>
        <div><b>{t('Уровень','Level')} {run.level}</b><small>{new Date(run.updated).toLocaleString(profile.settings.lang)}</small></div>
        <button className="button quiet" onClick={()=>resume(run)}>{t('Выбрать','Choose')}</button>
      </article>)}
    </div>}
  </>
}
