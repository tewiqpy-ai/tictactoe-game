import { boosterKeys, type Booster } from '../engine/types.ts'

export type Settings = {
  lang:'ru'|'en'; music:number; effects:number; quality:'low'|'medium'|'high'; fps:30|60|90|120;
  contrast:boolean; reduced:boolean; flashes:boolean; shake:boolean; vibration:boolean; background:boolean;
}
export const defaultSettings: Settings = {
  lang:'ru',music:.4,effects:.65,quality:'medium',fps:60,contrast:false,reduced:false,flashes:true,shake:true,vibration:true,background:true,
}
export type Result = { score:number; stars:number; matched:number; blue:number; rockets:number; bombs:number; combo:number; combos:number; boosters:number }
export type Metrics = { wins:number; blue:number; rockets:number; bombs:number; combo:number; combos:number; clean:number; gems:number; stars:number }
export type Loot = {coins?:number; items?:Partial<Record<Booster,number>>; cosmetic?:string}
export type Journal =
  | { kind:'win'; level:number; result:Result }
  | { kind:'spend'; item:Booster }
  | { kind:'buy'; item:Booster|string }
  | { kind:'visit'; trustedDay:number; proof?:string }
  | { kind:'quest'; key:string }
  | { kind:'equip'; item:string }
  | { kind:'settings'; values:Partial<Settings> }
export type Entry = Journal & { id:string; day:number; seq?:number }
export const counters = ():Metrics => ({wins:0,blue:0,rockets:0,bombs:0,combo:0,combos:0,clean:0,gems:0,stars:0})
export type Profile = {
  unlocked:number; medals:Record<number,Pick<Result,'score'|'stars'>>; coins:number; bag:Record<Booster,number>;
  visits:number; lastVisit:number; stats:Record<string,Metrics>; claimed:string[]; cosmetics:string[];
  equipped:string[]; settings:Settings; milestones:string[];
}
export const DAY = 86400000
export const dayFrom = (ms:number) => Math.floor(ms/DAY)
export const weekFrom = (day:number) => Math.floor((day+3)/7)
export const shop:Record<Booster,number> = {bomb:130,rocket:85,nova:245,moves3:100,moves5:175,hammer:90,laser:145,shift:115,shuffle:90,impulse:110,time:115}
export const cosmetics = [
  {id:'aurora',category:'trail',price:420,ru:'След «Аврора»',en:'Aurora wake',color:'#82f4d0'},
  {id:'corona',category:'effects',price:620,ru:'Солнечные искры',en:'Solar sparks',color:'#ffbd7a'},
  {id:'amethyst',category:'board',price:520,ru:'Поле «Туманность»',en:'Nebula board',color:'#b8a4ff'},
  {id:'livery',category:'hull',price:760,ru:'Обшивка «Восход»',en:'Sunrise livery',color:'#ffd292'},
  {id:'ion',category:'engine',price:480,ru:'Ионные двигатели',en:'Ion engines',color:'#a9a7ff'},
  {id:'beacon',category:'charm',price:340,ru:'Бортовой маяк',en:'Flight beacon',color:'#ffe5a0'},
  {id:'cockpit',category:'cockpit',price:580,ru:'Кабина «Звёздный порт»',en:'Starport cockpit',color:'#8bf7dd'},
] as const
export function newProfile(): Profile {
  const starter:Partial<Record<Booster,number>>={bomb:1,hammer:1,rocket:1}
  return {unlocked:1,medals:{},coins:0,bag:Object.fromEntries(boosterKeys.map(key=>[key,starter[key]||0])) as Profile['bag'],
    visits:0,lastVisit:-1,stats:{},claimed:[],cosmetics:['default'],equipped:[],settings:{...defaultSettings},milestones:[]}
}
export const visitCycle:Loot[] = [
  {items:{bomb:1}},{coins:100},{items:{rocket:2}},{items:{hammer:1}},{coins:250},{items:{nova:1}},
  {coins:180,items:{rocket:1,hammer:1,bomb:1}},
]
export function visitLoot(number:number):Loot {
  if (number%30===0) return {coins:500,items:{nova:2,bomb:2,moves5:2,laser:1}}
  if (number%30===14) return {coins:280,items:{nova:1,rocket:2,moves3:1}}
  return visitCycle[(number-1)%7]
}
export type Quest = { id:string; field:keyof Metrics; target:number; loot:Loot; ru:string; en:string }
export const daily:Quest[] = [
  {id:'wins',field:'wins',target:3,loot:{coins:100},ru:'Пройди 3 уровня',en:'Win 3 levels'},
  {id:'blue',field:'blue',target:50,loot:{items:{rocket:1}},ru:'Собери 50 синих кристаллов',en:'Collect 50 blue crystals'},
  {id:'rockets',field:'rockets',target:5,loot:{items:{laser:1}},ru:'Создай 5 ракет',en:'Make 5 rockets'},
  {id:'combo',field:'combo',target:3,loot:{coins:80},ru:'Получи комбо ×3',en:'Make a ×3 combo'},
  {id:'mix',field:'combos',target:1,loot:{coins:110},ru:'Объедини особые фигурки',en:'Combine two specials'},
  {id:'clean',field:'clean',target:1,loot:{items:{bomb:1}},ru:'Победи без бустеров',en:'Win without boosters'},
]
export const weekly:Quest[] = [
  {id:'wins',field:'wins',target:15,loot:{coins:400,items:{rocket:2}},ru:'Пройди 15 уровней',en:'Win 15 levels'},
  {id:'gems',field:'gems',target:500,loot:{coins:180,items:{hammer:2}},ru:'Собери 500 фигурок',en:'Collect 500 pieces'},
  {id:'combo',field:'combo',target:7,loot:{items:{nova:2}},ru:'Получи комбо ×7',en:'Make a ×7 combo'},
  {id:'bombs',field:'bombs',target:20,loot:{coins:350,items:{bomb:1}},ru:'Создай 20 бомб',en:'Make 20 bombs'},
  {id:'stars',field:'stars',target:30,loot:{coins:420,items:{moves5:1}},ru:'Заработай 30 звёзд',en:'Earn 30 stars'},
]
export const achievements = [
  {id:'flight',ru:'Первый полёт',en:'First Flight',test:(p:Profile)=>p.unlocked>1,loot:{coins:80}},
  {id:'pluto',ru:'Покоритель Плутона',en:'Pluto Pathfinder',test:(p:Profile)=>p.unlocked>100,loot:{items:{nova:1}}},
  {id:'neptune',ru:'Исследователь Нептуна',en:'Neptune Explorer',test:(p:Profile)=>p.unlocked>200,loot:{coins:250}},
  {id:'rings',ru:'Повелитель колец',en:'Lord of the Rings',test:(p:Profile)=>p.unlocked>400,loot:{items:{bomb:2}}},
  {id:'master',ru:'Мастер комбинаций',en:'Combo Master',test:(p:Profile)=>Boolean(p.milestones.includes('combo7')),loot:{items:{nova:1,laser:1}}},
  {id:'strategist',ru:'Галактический стратег',en:'Galactic Strategist',test:(p:Profile)=>Boolean(p.milestones.includes('clean100')),loot:{coins:500}},
  {id:'system',ru:'До самого Солнца',en:'All the Way to the Sun',test:(p:Profile)=>p.unlocked>1000,loot:{coins:1500,cosmetic:'solar'}},
]
export const starCount = (p:Profile) => Object.values(p.medals).reduce((sum,m)=>sum+m.stars,0)
const award = (p:Profile, loot:Loot) => {
  p.coins += loot.coins ?? 0
  for (const [item,count] of Object.entries(loot.items ?? {})) p.bag[item as Booster] += count
  if (loot.cosmetic && !p.cosmetics.includes(loot.cosmetic)) p.cosmetics.push(loot.cosmetic)
}
const cleanNumber = (x:number,max:number) => Number.isFinite(x) ? Math.min(max,Math.max(0,Math.floor(x))) : 0
function record(p:Profile,key:string,r:Result,newStars:number) {
  const m = p.stats[key] ??= counters()
  m.wins++; m.blue+=cleanNumber(r.blue,10000); m.rockets+=cleanNumber(r.rockets,1000); m.bombs+=cleanNumber(r.bombs,1000)
  m.combo=Math.max(m.combo,cleanNumber(r.combo,24)); m.combos+=cleanNumber(r.combos,1000); m.clean+=r.boosters===0 ? 1:0
  m.gems+=cleanNumber(r.matched,10000); m.stars+=newStars
}
function win(p:Profile, e: Extract<Entry,{kind:'win'}>, reward: (id:number)=>number) {
  if (!Number.isInteger(e.level) || e.level < 1 || e.level > Math.min(1000,p.unlocked) || !e.result) return
  const r=e.result, score=cleanNumber(r.score,1e9), stars=cleanNumber(r.stars,3)
  if (!stars) return
  const previous=p.medals[e.level]
  const improvement=Math.max(0,stars-(previous?.stars ?? 0))
  p.medals[e.level]={score:Math.max(score,previous?.score ?? 0),stars:Math.max(stars,previous?.stars ?? 0)}
  p.unlocked=Math.max(p.unlocked,e.level+1)
  const chapter=e.level%100===0
  if (!previous) {
    award(p,{coins:reward(e.level),items:chapter ? {nova:1,bomb:1,moves5:1} : e.level%3===0 ? {rocket:1} : e.level%7===0 ? {hammer:1} : undefined,
      cosmetic:chapter ? 'chapter-'+(e.level/100) : undefined})
  }
  award(p,{coins:improvement*18})
  if (r.combo>=7 && !p.milestones.includes('combo7')) p.milestones.push('combo7')
  if (chapter && r.boosters===0 && !p.milestones.includes('clean100')) p.milestones.push('clean100')
  record(p,'d'+e.day,r,improvement)
  record(p,'w'+weekFrom(e.day),r,improvement)
  for (const value of [25,50,100,250]) if (improvement && !p.milestones.includes('stars'+value) && starCount(p)>=value) {
    p.milestones.push('stars'+value)
    award(p,{coins:value*4,items:{nova:1}})
  }
}
export function tasksFor(day:number) {
  return [
    ...daily.filter((_,i)=>((i+day)%daily.length)<3).map(quest=>({quest,bucket:'d'+day,key:'d'+day+':'+quest.id})),
    ...weekly.map(quest=>({quest,bucket:'w'+weekFrom(day),key:'w'+weekFrom(day)+':'+quest.id})),
  ]
}
function claim(p:Profile,e:Extract<Entry,{kind:'quest'}>) {
  if (p.claimed.includes(e.key)) return
  const task=tasksFor(e.day).find(t=>t.key===e.key)
  const achievement=achievements.find(a=>'achievement:'+a.id===e.key)
  if (task && (p.stats[task.bucket] ?? counters())[task.quest.field]>=task.quest.target) award(p,task.quest.loot)
  else if (achievement?.test(p)) award(p,achievement.loot)
  else return
  p.claimed.push(e.key)
}
export function replay(events:Entry[], reward:(id:number)=>number):Profile {
  const p=newProfile(), seen=new Set<string>()
  for (const e of events) {
    if (seen.has(e.id)) continue
    seen.add(e.id)
    switch(e.kind) {
      case 'win': win(p,e,reward); break
      case 'visit':
        if (e.day>p.lastVisit && e.day===e.trustedDay) { p.lastVisit=e.day; p.visits++; award(p,visitLoot(p.visits)) }
        break
      case 'spend': if (boosterKeys.includes(e.item) && p.bag[e.item]>0) p.bag[e.item]--; break
      case 'buy': {
        const item=e.item as Booster
        if (boosterKeys.includes(item) && p.coins>=shop[item]) {p.coins-=shop[item];p.bag[item]++;break}
        const cosmetic=cosmetics.find(c=>c.id===e.item)
        if (cosmetic && p.coins>=cosmetic.price && !p.cosmetics.includes(cosmetic.id)) {
          p.coins-=cosmetic.price; p.cosmetics.push(cosmetic.id)
        }
        break
      }
      case 'quest': claim(p,e); break
      case 'equip':
        if (p.cosmetics.includes(e.item)) {
          const category = cosmetics.find(c=>c.id===e.item)?.category || 'chapter'
          p.equipped=p.equipped.filter(id=>!id.startsWith(category+':')).concat(category+':'+e.item)
        }
        break
      case 'settings': p.settings={...p.settings,...e.values}; break
    }
  }
  return p
}

export function mergeJournal(local:Entry[], remote:Entry[]) {
  const byId=new Map(remote.map(e=>[e.id,e]))
  const confirmed=[...remote].sort((a,b)=>(a.seq ?? 0)-(b.seq ?? 0))
  return confirmed.concat(local.filter(e=>!byId.has(e.id)))
}
