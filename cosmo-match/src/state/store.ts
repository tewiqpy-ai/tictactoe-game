import { create } from 'zustand'
import { boost, createBoard, outcome, stars, swap } from '../engine/board.ts'
import type { Booster, Frame, Level } from '../engine/types.ts'
import { dayFrom, mergeJournal, newProfile, replay, type Entry, type Journal, type Profile, type Settings } from './economy.ts'
import { initialSave, mergeRuns, readSave, writeSave, type Run, type Save } from './save.ts'

let levels: Level[]=[]
const reward=(id:number)=>levels[id-1]?.reward ?? 0
export const levelAt=(id:number)=>levels[id-1]
type State = {save:Save;profile:Profile;ready:boolean;loadError:boolean;diskError:boolean;run?:Run;frames:Frame[];revision:number;
  start:(id:number)=>void; resume:(run:Run)=>void; move:(a:number,b:number)=>void; use:(type:Booster,a?:number,b?:number,free?:boolean)=>void;
  append:(entry:Journal,day?:number)=>void; settings:(values:Partial<Settings>)=>void; failed:()=>void }

function entry(journal:Journal, day=dayFrom(Date.now())):Entry {
  return {...journal,id:journal.kind==='visit' ? 'visit:'+journal.trustedDay : journal.kind==='quest' ? 'quest:'+journal.key : crypto.randomUUID(),day}
}
function changed(save:Save,run:Run,entries=save.entries):Save {
  return {...save,entries,active:run.id,runs:[run,...save.runs.filter(r=>r.id!==run.id)].slice(0,20)}
}
function durable(save:Save) {
  void writeSave(save).catch(()=>useJourney.setState({diskError:true}))
}
export const useJourney=create<State>((set,get)=>{
  const result=(run:Run,frames:Frame[],journals:Entry[])=>{
    const state=get(), l=levelAt(run.level)
    if (outcome(run.board,l)==='win' && !run.awarded) {
      const b=run.board
      journals.push({...entry({kind:'win',level:run.level,result:{score:b.total.score ?? 0,stars:stars(b,l),matched:b.matched,
        blue:b.total.ice ?? 0,rockets:b.rockets,bombs:b.bombs,combo:b.bestCombo,combos:b.combos,boosters:b.boosters}}),id:'win:'+run.id})
      run={...run,awarded:true}
    }
    const entries=state.save.entries.concat(journals)
    const profile=journals.length ? replay(entries,reward) : state.profile
    if(journals.some(event=>event.kind==='win')) {
      run={...run,earned:{coins:profile.coins-state.profile.coins,items:Object.entries(profile.bag).reduce((sum,[key,count])=>sum+Math.max(0,count-state.profile.bag[key as Booster]),0)}}
    }
    const save=changed(state.save,run,entries)
    durable(save)
    set({save,run,frames,revision:state.revision+1,profile})
  }
  return {
    save:initialSave(),profile:newProfile(),ready:false,loadError:false,diskError:false,frames:[],revision:0,
    start(id) {
      const l=levelAt(id), state=get()
      if (!l || id>state.profile.unlocked) return
      const run={id:crypto.randomUUID(),level:id,board:createBoard(l),updated:Date.now(),step:0,awarded:false}
      const save=changed(state.save,run)
      durable(save)
      set({save,run,frames:[],revision:state.revision+1})
    },
    resume(run) {
      const state=get(), save=changed(state.save,run)
      durable(save)
      set({save,run,frames:[],revision:state.revision+1})
    },
    move(a,b) {
      const state=get(), run=state.run
      if (!run) return
      const t=swap(run.board,levelAt(run.level),a,b)
      if (!t.valid) {
        set({frames:t.frames,revision:state.revision+1})
        return
      }
      result({...run,board:t.board,updated:Date.now(),step:run.step+1},t.frames,[])
    },
    use(type,a,b,free=false) {
      const state=get(), run=state.run
      if (!run || (!free && !state.profile.bag[type])) return
      if (free && (type !== 'time' || outcome(run.board,levelAt(run.level))!=='lose' || (state.save.attempts[run.level]??0)<3 || run.board.boosters>0)) return
      const t=boost(run.board,levelAt(run.level),type,a,b)
      if (!t.valid) return
      result({...run,board:t.board,updated:Date.now(),step:run.step+1},t.frames,free ? [] : [entry({kind:'spend',item:type})])
    },
    append(journal,day) {
      const current=get()
      const log=entry(journal,day)
      if (current.save.entries.some(e=>e.id===log.id)) return
      const save={...current.save,entries:[...current.save.entries,log]}
      durable(save)
      set({save,profile:replay(save.entries,reward)})
    },
    settings(values) { get().append({kind:'settings',values}) },
    failed() {
      const state=get(), run=state.run
      if (!run) return
      const save={...state.save,attempts:{...state.save.attempts,[run.level]:(state.save.attempts[run.level]??0)+1}}
      durable(save)
      set({save})
    },
  }
})

export async function initialize() {
  try {
    const response=await fetch(import.meta.env.BASE_URL+'levels.json')
    if (!response.ok) throw new Error('Campaign could not be loaded')
    levels=await response.json() as Level[]
    const save=await readSave().catch(()=>{
      useJourney.setState({diskError:true})
      return initialSave()
    })
    useJourney.setState({save,profile:replay(save.entries,reward),run:save.runs.find(r=>r.id===save.active),ready:true,loadError:false})
  } catch { useJourney.setState({loadError:true}) }
}

let synchronization:Promise<void> | undefined
export async function selectAccount(user?:string) {
  const current=useJourney.getState()
  if(current.save.account===user)return
  const cached=await readSave(user?'player:'+user:'guest')
  const adopt=Boolean(user&&!current.save.account)
  const entries=adopt ? mergeJournal([...cached.entries.filter(e=>!e.seq),...current.save.entries],cached.entries.filter(e=>e.seq)) : cached.entries
  const runs=adopt ? mergeRuns(current.save.runs,cached.runs) : cached.runs
  const active=(adopt?current.save.active:undefined) ?? cached.active ?? runs[0]?.id
  const save={...cached,account:user,entries,runs,active}
  durable(save)
  useJourney.setState({save,profile:replay(entries,reward),run:runs.find(r=>r.id===active),frames:[],revision:current.revision+1})
}
export async function sync() {
  if (synchronization) return synchronization
  const task=async()=>{
    const {client,exchange}=await import('./cloud.ts')
    if (!client) return
    const {data}=await client.auth.getSession(), user=data.session?.user.id
    if (!user || !navigator.onLine) return
    const before=useJourney.getState()
    if (before.save.account!==user) return
    const pending=before.save.entries.filter(e=>!e.seq)
    const seq=before.save.entries.reduce((max,e)=>Math.max(max,e.seq ?? 0),0)
    const sent=pending.slice(0,250)
    const cloud=await exchange(sent,before.save.runs.slice(0,8),seq)
    const latest=useJourney.getState()
    if (latest.save.account!==user) return
    const remote=[...latest.save.entries.filter(e=>e.seq),...cloud.events]
    const rejected=new Set(cloud.rejected)
    const entries=mergeJournal(latest.save.entries.filter(e=>!rejected.has(e.id)),[...new Map(remote.map(e=>[e.id,e])).values()])
    const runs=mergeRuns(latest.save.runs,cloud.snapshots).slice(0,20)
    const active=latest.save.active ?? runs[0]?.id
    const run=runs.find(r=>r.id===active)
    const save={...latest.save,entries,runs,active,account:user}
    durable(save)
    const changedRun=run?.id!==latest.run?.id || run?.step!==latest.run?.step
    useJourney.setState({save,profile:replay(entries,reward),run,...(changedRun?{frames:[],revision:latest.revision+1}:{})})
  }
  synchronization=task().finally(()=>{synchronization=undefined})
  return synchronization
}
