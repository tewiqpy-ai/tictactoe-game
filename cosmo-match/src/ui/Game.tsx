import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { ArrowLeft, ArrowRight, ArrowsClockwise, ArrowsLeftRight, Bomb, Lightning, Meteor, Pause, RocketLaunch, Sparkle, Star, Timer } from '@phosphor-icons/react'
import { adjacent, legalMoves, outcome, remaining, stars } from '../engine/board.ts'
import { worlds } from '../engine/campaign.ts'
import { colors, type Board, type Booster, type Frame } from '../engine/types.ts'
import { levelAt, useJourney } from '../state/store.ts'
import { playEffect, playTheme } from '../audio/sound.ts'
import { art, boosters, names, tutorialText, type Translate } from './labels.ts'
import { SpaceField } from './Space.tsx'
import { motionDuration } from './motion.ts'

const activeBoosts = ['hammer','laser','shift','shuffle','impulse','time'] as const
const startBoosts = ['bomb','rocket','nova','moves3','moves5'] as const
const glyph = { hammer:Meteor,laser:Lightning,shift:ArrowsLeftRight,shuffle:ArrowsClockwise,impulse:Sparkle,time:Timer,bomb:Bomb,rocket:RocketLaunch,nova:Star,moves3:Timer,moves5:Timer }
const titles:Record<number,string> = {2:'Double Combo',3:'Cosmic Combo',5:'Supernova Combo',7:'Galactic Combo',10:'Universal Combo',15:'Infinity Combo'}

export function Game({t,onBack,onPause}:{t:Translate;onBack:()=>void;onPause:()=>void}) {
  const {run,profile,frames,revision,move,use,start,failed,save}=useJourney()
  const level=levelAt(run!.level), world=worlds[level.planet]
  const settings=profile.settings
  const reduced=settings.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches
  const touch=matchMedia('(pointer: coarse)').matches
  const renderer=useRef<{paint:(b:Board,f?:Frame,duration?:number)=>void;destroy:()=>void}|null>(null)
  const canvas=useRef<HTMLDivElement>(null)
  const busy=useRef(false), tapInit=useRef<{from:number;x:number;y:number}|null>(null), suppress=useRef(false)
  const resultSeen=useRef('')
  const [present,setPresent]=useState(run!.board)
  const [rendered,setRendered]=useState(false)
  const [animating,setAnimating]=useState(false)
  const [selected,setSelected]=useState<number>()
  const [mode,setMode]=useState<Booster>()
  const [combo,setCombo]=useState(0)
  const [hint,setHint]=useState<number[]>([])
  const [tutorial,setTutorial]=useState(run!.board.turns===0)
  const shown=useRef(present)
  const result=animating || busy.current ? 'active' : outcome(run!.board,level)
  const score=present.total.score ?? 0
  const teach=level.tutorial==='chapter' ? world.note : level.tutorial
  const help=tutorial && teach && tutorialText[teach]

  useEffect(()=>{
    let active=true
    setRendered(false)
    if (canvas.current) void import('./renderer.ts').then(({mountBoard})=>{
      if (!active || !canvas.current) return
      renderer.current=mountBoard(canvas.current,level,{...settings,reduced},shown.current,()=>{
        if (active) setRendered(true)
      })
    }).catch(()=>{})
    return ()=>{active=false;renderer.current?.destroy();renderer.current=null}
  },[level.id,settings.quality,settings.fps,settings.contrast,reduced])

  useEffect(()=>playTheme(level.planet,level.difficulty==='final'),[level.id])
  useEffect(()=>{
    let timer:number|undefined
    let frameRequest:number|undefined
    const show=(b:Board,f?:Frame,duration?:number)=>{
      shown.current=b;setPresent(b);renderer.current?.paint(b,f,duration)
    }
    const finish=()=>{
      show(run!.board);busy.current=false;setAnimating(false);setCombo(0)
    }
    if (!frames.length) {
      finish()
      return
    }
    busy.current=true;setAnimating(true)
    let index=0
    const advance=()=>{
      const frame=frames[index++]
      if (!frame) {
        finish()
        return
      }
      const duration=reduced ? 0 : motionDuration(frame.kind,touch)
      show(frame.board,frame,duration)
      if (frame.kind==='swap') playEffect('move')
      if (frame.kind==='clear') {
        setCombo(frame.combo ?? 1)
        playEffect((frame.combo ?? 1)>=3 ? 'combo' : 'clear',frame.combo)
        if (settings.vibration && (frame.combo ?? 0)>=5) navigator.vibrate?.(16)
      }
      timer=window.setTimeout(()=>{ frameRequest=requestAnimationFrame(advance) },duration || 12)
    }
    frameRequest=requestAnimationFrame(advance)
    return ()=>{ window.clearTimeout(timer); if(frameRequest!==undefined)cancelAnimationFrame(frameRequest) }
  },[revision,reduced,touch])
  useEffect(()=>{
    if (result==='active' || resultSeen.current===run!.id+':'+result) return
    resultSeen.current=run!.id+':'+result
    playEffect(result)
    if (result==='lose') failed()
  },[result,run!.id])

  useEffect(()=>{
    if (animating || result!=='active') return
    const timer=window.setTimeout(()=>setHint(legalMoves(run!.board,level)[0] ?? []),tutorial && level.id===1?1500:7000)
    return ()=>window.clearTimeout(timer)
  },[revision,animating,selected,result,tutorial])

  function transact(action:()=>void) {
    if (busy.current) return
    const previous=useJourney.getState().revision
    busy.current=true
    setHint([]);setSelected(undefined)
    action()
    if (useJourney.getState().revision===previous) busy.current=false
  }
  function cell(i:number) {
    if (busy.current || result!=='active') return
    if (mode && mode!=='shift') {
      transact(()=>use(mode,i));setMode(undefined);return
    }
    if (selected===i) {setSelected(undefined);return}
    if (selected!==undefined && (mode==='shift' || adjacent(level.size,selected,i))) {
      transact(()=>mode==='shift' ? use(mode,selected,i) : move(selected,i))
      setMode(undefined)
    }else setSelected(i)
  }
  function swipe(e:PointerEvent<HTMLButtonElement>,i:number) {
    const from=tapInit.current
    tapInit.current=null
    if(!from || busy.current || mode) return
    const dx=e.clientX-from.x,dy=e.clientY-from.y
    if(Math.max(Math.abs(dx),Math.abs(dy))<17) return
    suppress.current=true
    const n=level.size, next=from.from+(Math.abs(dx)>Math.abs(dy) ? Math.sign(dx) : Math.sign(dy)*n)
    if(next>=0 && next<n*n && adjacent(n,i,next)) transact(()=>move(i,next))
  }
  const maxTier=Object.keys(titles).map(Number).filter(x=>x<=combo).at(-1)
  const shipFinal = level.id===1000
  return <main className={'battle '+(level.difficulty==='final'?'boss ':'')+(profile.equipped.includes('board:amethyst')?'nebula-board ':'')+(profile.equipped.includes('effects:corona')?'solar-effects':'')} style={{'--world':world.tint,'--world-dark':world.dark} as CSSProperties}>
    {settings.background && settings.quality==='high' && !reduced && <SpaceField fps={settings.fps}/>}
    {settings.background && <img className="battle-planet" src={art('world-'+level.planet)} alt="" />}
    <div className="battle-header">
      <button className="icon-btn" onClick={onBack} aria-label={t('На карту','Back to map')}><ArrowLeft size={22}/></button>
      <div><p>{t(world.ru,world.en)}</p><h1>{t('Уровень','Level')} {level.id}</h1></div>
      <button className="icon-btn" onClick={onPause} aria-label={t('Пауза','Pause')}><Pause size={22}/></button>
    </div>
    <div className="battle-info">
      <div className="move-count"><small>{t('Ходы','Moves')}</small><strong>{present.moves}</strong></div>
      <div className="goals">{level.goals.map(g=>{
        const left=remaining(present,g)
        return <div key={g.key} className={'goal '+(!left?'done':'')} title={t(...names[g.key])}>
          {colors.includes(g.key as typeof colors[number]) ? <img src={art('gem-'+g.key)} alt="" /> : <Sparkle size={19}/>}
          <div><small>{t(...names[g.key])}</small><strong>{left ? left.toLocaleString(settings.lang) : '✓'}</strong></div>
        </div>
      })}</div>
    </div>
    <div className="star-track" aria-label={t('Шкала звёзд','Star meter')}>
      <div style={{width:Math.min(100,score/level.thresholds[2]*100)+'%'}}/>
      {level.thresholds.map((v,i)=><Star key={v} weight={score>=v?'fill':'regular'} style={{left:(24+i*34)+'%'}}/>)}
      <span>{score.toLocaleString(settings.lang)}</span>
    </div>
    <div className={'board-bezel '+(combo>=3 && settings.flashes && !reduced?'surge ':'')+(combo>=7 && settings.shake && !reduced?'shake':'')}>
      <div className="board-surface">
        <div ref={canvas} className="phaser-layer" aria-hidden="true"/>
        <div className={'cell-grid '+(rendered?'rendered':'')} style={{'--n':level.size} as CSSProperties} aria-label={t('Игровое поле','Game board')} aria-busy={animating}>
          {present.cells.map((gem,i)=>{
            const layer=present.layers[i], active=level.mask[Math.floor(i/level.size)][i%level.size]==='1'
            if(!active)return <span key={i}/>
            const label=gem ? t(...names[gem.color]) : layer ? t(...names[layer.kind]) : ''
            return <button key={i} data-cell={i} aria-label={t('Клетка','Cell')+' '+(i+1)+' · '+label}
              className={'tile '+(selected===i?'selected ':'')+(hint.includes(i)?'hint ':'')+(!gem&&layer?'obstacle':'')} aria-pressed={selected===i}
              onPointerDown={e=>{tapInit.current={from:i,x:e.clientX,y:e.clientY};suppress.current=false;e.currentTarget.setPointerCapture?.(e.pointerId)}}
              onPointerCancel={()=>{tapInit.current=null}} onPointerUp={e=>swipe(e,i)}
              onClick={()=>{if(!suppress.current)cell(i);suppress.current=false}}
              onKeyDown={e=>{
                const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-level.size,ArrowDown:level.size}[e.key]
                if(delta){e.preventDefault();e.currentTarget.parentElement?.querySelector<HTMLButtonElement>('[data-cell="'+(i+delta)+'"]')?.focus()}
              }}>
              {!rendered && gem && <img src={art('gem-'+gem.color)} alt="" />}
              {!rendered && (gem?.special || gem?.cargo) && <span className="piece-marker">✦</span>}
              {!rendered && layer && <span className={'fallback-layer '+layer.kind}>{layer.hp}</span>}
            </button>
          })}
        </div>
        {maxTier && <div className="combo-callout" data-tier={maxTier} role="status"><strong>{titles[maxTier]}</strong><span>×{combo}</span></div>}
      </div>
    </div>
    <div className="battle-boosts">
      {activeBoosts.map(key=>{
        const Glyph=glyph[key]
        return <button aria-pressed={mode===key} aria-label={t(boosters[key][0],boosters[key][1])+' · '+profile.bag[key]} key={key} className="boost-chip" disabled={!profile.bag[key] || animating}
          onClick={()=>{if(key==='shuffle'||key==='time')transact(()=>use(key));else {setMode(mode===key?undefined:key);setSelected(undefined)}}}><Glyph size={23}/><b>{profile.bag[key]}</b></button>
      })}
    </div>
    {mode && <p className="coach" role="status">{t(boosters[mode][2],boosters[mode][3])}</p>}
    {help && !mode && <div className="coach"><span>{t(...help)}</span><div>
      <button onClick={()=>setHint(legalMoves(run!.board,level)[0]??[])}>{t('Подсказка','Hint')}</button>
      <button onClick={()=>setTutorial(false)}>{t('Понятно','Got it')}</button>
    </div></div>}
    {run!.board.turns===0 && result==='active' && <details className="start-boosts"><summary>{t('Бустеры перед ходом','Starting boosters')}</summary>
      <div>{startBoosts.map(key=><button key={key} disabled={!profile.bag[key]} onClick={()=>transact(()=>use(key))}>{t(boosters[key][0],boosters[key][1])} · {profile.bag[key]}</button>)}</div>
    </details>}
    {result!=='active' && <div className="result-scrim"><section className={'result-card '+(result==='win' && shipFinal?'sun-finale':result==='win'&&level.difficulty==='final'?'chapter-flight':'')} role="dialog" aria-modal="true" aria-label={t('Результат','Result')}>
      {result==='win' ? <>
        <div className="result-orbit"><img src={art('world-'+(shipFinal?9:level.difficulty==='final' && level.planet<9 ? level.planet+1:level.planet))} alt="" className="result-world"/>
          {level.difficulty==='final'&&<img src={art('ship-hero')} alt="" className="result-ship"/>}
        </div>
        <div className="win-stars">{[1,2,3].map(i=><Star key={i} weight={stars(run!.board,level)>=i?'fill':'regular'}/>)}</div>
        <h2>{shipFinal?t('Мы у Солнца','We reached the Sun'):level.difficulty==='final'?t('Глава завершена','Chapter complete'):t('Уровень пройден','Level complete')}</h2>
        <p>{t('Очки','Score')} · {(run!.board.total.score ?? 0).toLocaleString(settings.lang)}</p>
        {!!run!.earned && <p>{t('Награда','Reward')} · +{run!.earned.coins} {t('монет','coins')}{run!.earned.items ? ' · +'+run!.earned.items+' '+t('бустеров','boosters'):''}</p>}
        {level.difficulty==='final' && <p>{t('В ангаре открыта деталь корабля','A new ship part is available in the hangar')}</p>}
        {!shipFinal && <button className="button primary" onClick={()=>{setTutorial(true);start(level.id+1)}}>{t('Следующий уровень','Next level')} <ArrowRight/></button>}
      </> : <>
        <h2>{t('Попробуем ещё раз?','Try again?')}</h2>
        <p>{level.goals.filter(g=>remaining(run!.board,g)).map(g=>t(...names[g.key])+' · '+remaining(run!.board,g)).join(' / ')}</p>
        <button className="button primary" onClick={()=>{setTutorial(true);start(level.id)}}>{t('Новая попытка','Try again')}</button>
        {profile.bag.time>0 && <button className="button quiet" onClick={()=>use('time')}>{t('Временная аномалия','Time anomaly')} · +3</button>}
        {(save.attempts[level.id] ?? 0)>=3 && !run!.board.boosters && <button className="button quiet" onClick={()=>use('time',undefined,undefined,true)}>{t('Бесплатные 3 хода','Three free moves')}</button>}
      </>}
      <button className="button quiet" onClick={onBack}>{t('К карте','Back to map')}</button>
    </section></div>}
  </main>
}
