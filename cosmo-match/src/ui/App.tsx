import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { DownloadSimple, ArrowLeft, ArrowRight, Backpack, CalendarDots, CaretRight, CirclesThreePlus, Coins, Crosshair, Gear, Gift, GlobeHemisphereWest, LockKey, MapTrifold, Planet, RocketLaunch, Star, UserCircle } from '@phosphor-icons/react'
import { Game } from './Game.tsx'
import { SpaceField } from './Space.tsx'
import { Account, Calendar, Dialog, Hangar, Inventory, MapPanel, Missions, Options } from './Panels.tsx'
import { art, type Translate } from './labels.ts'
import { worlds } from '../engine/campaign.ts'
import { outcome } from '../engine/board.ts'
import { initialize, levelAt, selectAccount, sync, useJourney } from '../state/store.ts'
import { starCount } from '../state/economy.ts'
import { playTheme, setVolume, unlockSound, visibility } from '../audio/sound.ts'

type Panel = 'map'|'missions'|'calendar'|'inventory'|'hangar'|'settings'|'account'|'pause'
type InstallPrompt = Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>}
function launcherSettings(): Partial<ReturnType<typeof useJourney.getState>['profile']['settings']> | undefined {
  try {
    const raw=localStorage.getItem('arcade-launcher-v1:settings')
    if(!raw || !sessionStorage.getItem('arcade-launcher-return'))return
    const preferences=JSON.parse(raw)
    type Settings=ReturnType<typeof useJourney.getState>['profile']['settings']
    const settings:Partial<Settings>={}
    if(preferences.language==='ru'||preferences.language==='en')settings.lang=preferences.language
    for(const key of ['music','effects'] as const) {
      const volume:unknown=preferences[key]
      if(typeof volume==='number' && volume>=0 && volume<=100)settings[key]=volume/100
    }
    if(preferences.quality==='low'||preferences.quality==='medium'||preferences.quality==='high')settings.quality=preferences.quality
    if([30,60,90,120].includes(preferences.fps))settings.fps=preferences.fps
    for(const key of ['contrast','vibration','background'] as const) {
      if(typeof preferences[key]==='boolean')settings[key]=preferences[key]
    }
    if(typeof preferences.motion==='boolean')settings.reduced=!preferences.motion
    return settings
  } catch {
    return
  }
}
const links = [
  {id:'map',ru:'Карта',en:'Star map',icon:MapTrifold},
  {id:'missions',ru:'Задания',en:'Missions',icon:Crosshair},
  {id:'calendar',ru:'Награды',en:'Rewards',icon:CalendarDots},
  {id:'hangar',ru:'Ангар',en:'Hangar',icon:RocketLaunch},
  {id:'inventory',ru:'Инвентарь',en:'Inventory',icon:Backpack},
] as const

export function App() {
  const {profile,run,ready,diskError,loadError,start}=useJourney()
  const {settings}=profile
  const [launcher]=useState(()=>{
    try {
      const expected=new URL('../hub/',document.baseURI).href
      return sessionStorage.getItem('arcade-launcher-return')===expected ? expected : undefined
    } catch { return undefined }
  })
  const [panel,setPanel]=useState<Panel>()
  const [mode,setMode]=useState<'home'|'game'>('home')
  const [mapInitial,setMapInitial]=useState<number>()
  const [profileEmail,setProfileEmail]=useState<string>()
  const [cloudEnabled,setCloudEnabled]=useState(false)
  const [install,setInstall]=useState<InstallPrompt>()
  const [online,setOnline]=useState(navigator.onLine)
  const stage = Math.min(1000,profile.unlocked)
  const chapter = Math.floor((stage-1)/100)
  const world = worlds[chapter]
  const t:Translate = (ru,en)=>settings.lang==='ru'?ru:en
  const cloudTimer=useRef<number | undefined>(undefined)
  const canResume=ready && run && outcome(run.board,levelAt(run.level))==='active'

  useEffect(()=>{
    if(!ready || !launcher)return
    const values=launcherSettings()
    const current=useJourney.getState()
    if(values && Object.entries(values).some(([key,value])=>current.profile.settings[key as keyof typeof values]!==value)) {
      current.settings(values)
    }
  },[ready,launcher])

  useEffect(()=>{
    document.documentElement.lang=settings.lang
    document.documentElement.dataset.motion=settings.reduced?'reduced':'full'
    document.documentElement.dataset.contrast=settings.contrast?'high':'standard'
    setVolume(settings)
  },[settings])
  useEffect(()=>{
    const handler=(event:Event)=>{event.preventDefault();setInstall(event as InstallPrompt)}
    const connection=()=>{setOnline(navigator.onLine); if(navigator.onLine)void sync().catch(()=>{})}
    const changed=()=>visibility(document.hidden)
    window.addEventListener('beforeinstallprompt',handler)
    window.addEventListener('online',connection);window.addEventListener('offline',connection)
    document.addEventListener('visibilitychange',changed)
    return ()=>{
      window.removeEventListener('beforeinstallprompt',handler)
      window.removeEventListener('online',connection);window.removeEventListener('offline',connection)
      document.removeEventListener('visibilitychange',changed)
    }
  },[])
  useEffect(()=>{
    if(mode==='home')playTheme()
  },[mode])
  useEffect(()=>{
    if(!ready)return
    let active=true, close:(()=>void)|undefined
    void import('../state/cloud.ts').then(async({client,configured})=>{
      if (!active)return
      setCloudEnabled(configured)
      if (!client)return
      const {data}=await client.auth.getSession()
      if (!active)return
      setProfileEmail(data.session?.user.email)
      if(data.session || navigator.onLine) await selectAccount(data.session?.user.id)
      if(data.session)void sync().catch(()=>{})
      const subscription=client.auth.onAuthStateChange((event,session)=>{
        setProfileEmail(session?.user.email)
        if(!session && !navigator.onLine && event!=='SIGNED_OUT')return
        window.setTimeout(()=>void selectAccount(session?.user.id).then(()=>{
          if(session)return sync()
          setMode('home')
        }).catch(()=>{}),0)
      })
      close=()=>subscription.data.subscription.unsubscribe()
    }).catch(()=>{})
    return ()=>{active=false;close?.()}
  },[ready])
  const save=useJourney(s=>s.save)
  useEffect(()=>{
    if(!profileEmail||!online||!ready)return
    cloudTimer.current=window.setTimeout(()=>void sync().catch(()=>{}),1500)
    return ()=>window.clearTimeout(cloudTimer.current)
  },[save.entries.at(-1)?.id,save.runs[0]?.step,profileEmail,online,ready])
  useEffect(()=>{
    if(!profileEmail||!online||!ready)return
    const interval=window.setInterval(()=>{if(!document.hidden)void sync().catch(()=>{})},20000)
    return ()=>window.clearInterval(interval)
  },[profileEmail,online,ready])

  function show(next:Panel,worldIndex?:number) {
    unlockSound()
    setMapInitial(worldIndex)
    setPanel(next)
  }
  function play(id:number) {
    if(!ready)return
    unlockSound()
    start(id)
    setPanel(undefined);setMode('game')
    window.scrollTo(0,0)
  }
  function resume() {
    if(!canResume)return
    unlockSound();setPanel(undefined);setMode('game');window.scrollTo(0,0)
  }
  const titles:Record<Panel,string>={map:t('Карта Солнечной системы','Solar system map'),missions:t('Задания','Missions'),calendar:t('Календарь наград','Reward calendar'),
    inventory:t('Инвентарь','Inventory'),hangar:t('Ангар','Hangar'),settings:t('Настройки','Settings'),account:t('Профиль','Profile'),pause:t('Пауза','Paused')}
  const destinations=[0,1,2,3].map(i=>Math.min(6,Math.max(0,chapter-1))+i)
  const visited=Math.min(100,Math.max(0,profile.unlocked-1-chapter*100))
  const stars=starCount(profile)
  return <div className={'app '+(settings.background?'atmosphere ':'')+'quality-'+settings.quality} onPointerDown={unlockSound}>
    {mode==='home' ? <>
      <header className="topbar shell">
        <button className="brand" onClick={()=>{setPanel(undefined);window.scrollTo(0,0)}} aria-label="Cosmo Match">
          <span><Planet size={27} weight="duotone"/></span> <b>COSMO<span> MATCH</span></b>
        </button>
        <nav className="top-links" aria-label={t('Меню','Menu')}>
          {links.slice(0,3).map(item=><button key={item.id} onClick={()=>show(item.id)}><item.icon size={17}/>{t(item.ru,item.en)}</button>)}
        </nav>
        <div className="top-meta">
          <button className="coin-total" onClick={()=>show('inventory')} aria-label={t('Монеты','Coins')+' · '+profile.coins}><Coins size={19} weight="fill" />{profile.coins.toLocaleString(settings.lang)}</button>
          <button className="icon-btn" onClick={()=>show('settings')} aria-label={titles.settings}><Gear size={20}/></button>
          <button className="icon-btn" onClick={()=>show('account')} aria-label={titles.account}><UserCircle size={23}/></button>
        </div>
      </header>
      <main className="shell">
        {launcher && <a className="text-button" href={launcher}><ArrowLeft size={16}/> {t('Все игры','All games')}</a>}
        <section className="hero" style={{'--world':world.tint,'--world-dark':world.dark} as CSSProperties}>
          {settings.background && settings.quality==='high' && !settings.reduced && <SpaceField fps={settings.fps}/>}
          <div className="hero-copy">
            <p className="eyebrow"><span/> {t('Путешествие к Солнцу','Journey to the Sun')}</p>
            <h1>Cosmo<br/><em>Match</em><span>.</span></h1>
            <p>{t('Собирай созвездия и прокладывай путь от ледяного Плутона до самого Солнца.','Match constellations and chart a course from icy Pluto to the heart of the Solar System.')}</p>
            <div className="hero-actions">
              <button className="button primary launch" disabled={!ready} onClick={()=>canResume?resume():play(stage)}>
                <RocketLaunch size={23} weight="duotone"/><strong>{canResume?t('Продолжить','Resume'):t('Играть','Play')}</strong><span>{t('Ур.','Lv.')} {canResume?run.level:stage}</span><ArrowRight size={20}/>
              </button>
              <button className="button quiet" onClick={()=>show('map')}><MapTrifold size={18}/>{t('Карта','Star map')}</button>
            </div>
            {loadError && <p role="status">{t('Кампания не загрузилась.','The campaign could not be loaded.')} <button className="text-button" onClick={()=>void initialize()}>{t('Повторить','Retry')}</button></p>}
            {!loadError && !ready && <p role="status">{t('Готовим маршрут…','Preparing the route…')}</p>}
          </div>
          {settings.background && chapter>0 && <img className="hero-world" src={art('world-'+chapter)} alt=""/>}
          <img className={'hero-ship '+(profile.equipped.includes('trail:aurora')?'aurora':'')} src={art('ship-hero')} alt=""/>
          <div className="hero-coordinate"><Crosshair size={16}/> <span>{t('Сектор','Sector')} {String(chapter+1).padStart(2,'0')}</span><b>{t(world.ru,world.en)}</b></div>
        </section>
        <div className="dashboard">
          <section className="journey-log" aria-labelledby="route-title">
            <header><div><h2 id="route-title">{t('Маршрут полёта','Flight path')}</h2><p>{t('От окраины системы к её сердцу','From the outer system to its heart')}</p></div>
              <button className="text-button" onClick={()=>show('map')}>{t('Вся карта','Full map')}<ArrowRight size={16}/></button></header>
            <div className="planet-strip">
              {destinations.map(i=>{
                const w=worlds[i], locked=profile.unlocked<=i*100
                return <button key={i} style={{'--world':w.tint} as CSSProperties} onClick={()=>show('map',i)} className={i===chapter?'current':''}>
                  <img src={art('world-'+i)} alt=""/><b>{t(w.ru,w.en)}</b>
                  <small>{locked?<LockKey size={14}/>:i===chapter?visited+' / 100':'100 / 100'}</small>
                </button>
              })}
            </div>
          </section>
          <aside className="mission-rail" aria-label={t('Запасы и награды','Supplies and rewards')}>
            <button onClick={()=>show('calendar')}><span className="mini-icon orange"><Gift size={26} weight="duotone"/></span><span><b>{t('Подарок дня','Daily gift')}</b><small>{t('Календарь полёта','Flight calendar')}</small></span><CaretRight size={17}/></button>
            <button onClick={()=>show('missions')}><span className="mini-icon violet"><Crosshair size={24} weight="duotone"/></span><span><b>{t('Задания','Missions')}</b><small>{t('Дневные и недельные','Daily and weekly')}</small></span><CaretRight size={17}/></button>
            <button onClick={()=>show('hangar')}><span className="mini-icon mint"><RocketLaunch size={25} weight="duotone"/></span><span><b>{t('Ангар','Hangar')}</b><small>{t('Твой корабль','Your ship')}</small></span><CaretRight size={17}/></button>
          </aside>
        </div>
        <footer className="footer">
          <span><Star weight="fill" size={16}/> {stars.toLocaleString(settings.lang)} / 3000</span>
          <button onClick={()=>show('inventory')}><Backpack size={17}/>{titles.inventory}</button>
          {install&&<button onClick={()=>void install.prompt().then(()=>install.userChoice).then(()=>setInstall(undefined))}><DownloadSimple size={17}/>{t('Установить','Install')}</button>}
          {!online&&<span><GlobeHemisphereWest size={17}/>{t('Офлайн','Offline')}</span>}
        </footer>
      </main>
      <nav className="mobile-nav" aria-label={t('Основное меню','Main menu')}>{links.map(item=><button onClick={()=>show(item.id)} key={item.id}><item.icon size={21}/><small>{t(item.ru,item.en)}</small></button>)}</nav>
    </> : run && <Game t={t} onBack={()=>{setMode('home');show('map',Math.floor((run.level-1)/100))}} onPause={()=>show('pause')}/>}
    {diskError&&<p className="storage-warning" role="status">{t('Сохранение на устройстве недоступно.','Device storage is unavailable.')}</p>}
    {panel&&<Dialog title={titles[panel]} t={t} onClose={()=>setPanel(undefined)}>
      {panel==='map'&&ready&&<MapPanel t={t} initial={mapInitial} play={play}/>}
      {panel==='map'&&!ready&&<p>{t('Карта загружается…','Loading the map…')}</p>}
      {panel==='missions'&&<Missions t={t}/>}
      {panel==='calendar'&&<Calendar t={t}/>}
      {panel==='inventory'&&<Inventory t={t}/>}
      {panel==='hangar'&&<Hangar t={t}/>}
      {panel==='settings'&&<Options t={t}/>}
      {panel==='account'&&ready&&<Account t={t} email={profileEmail} enabled={cloudEnabled} onAuth={setProfileEmail}/>}
      {panel==='pause'&&<div className="pause-actions">
        <button className="button primary" onClick={()=>setPanel(undefined)}>{t('Продолжить','Resume')}</button>
        <button className="button quiet" onClick={()=>setPanel('settings')}><Gear size={18}/>{titles.settings}</button>
        <button className="button quiet" onClick={()=>{setMode('home');setPanel(undefined)}}><CirclesThreePlus size={19}/>{t('В меню','Main menu')}</button>
      </div>}
    </Dialog>}
  </div>
}
