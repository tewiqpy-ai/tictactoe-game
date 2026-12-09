import { random } from './random.ts'
import { colors, type Block, type Color, type Goal, type Level } from './types.ts'

export const worlds = [
  { ru:'Плутон', en:'Pluto', tint:'#8adff9', dark:'#233d73', note:'frost', music:53 },
  { ru:'Нептун', en:'Neptune', tint:'#759cff', dark:'#202d81', note:'vortex', music:45 },
  { ru:'Уран', en:'Uranus', tint:'#79e6d3', dark:'#16515a', note:'gravity', music:52 },
  { ru:'Сатурн', en:'Saturn', tint:'#f7c37a', dark:'#614362', note:'ring', music:48 },
  { ru:'Юпитер', en:'Jupiter', tint:'#f9a58e', dark:'#693657', note:'storm', music:50 },
  { ru:'Марс', en:'Mars', tint:'#ff816c', dark:'#5e2a41', note:'dust', music:46 },
  { ru:'Земля', en:'Earth', tint:'#75eac4', dark:'#194e76', note:'portal', music:55 },
  { ru:'Венера', en:'Venus', tint:'#ffce81', dark:'#654047', note:'spread', music:56 },
  { ru:'Меркурий', en:'Mercury', tint:'#eac6a0', dark:'#55475c', note:'heat', music:47 },
  { ru:'Солнце', en:'Sun', tint:'#ffb467', dark:'#7a3526', note:'plasma', music:57 },
] as const

const shapeNames = ['full','corners','channel','islands','diamond','steps','arch','crown'] as const
const finalShapes = ['diamond','channel','arch','crown','islands','steps','channel','arch','corners','diamond'] as const
const chapterLayers: Block[] = ['frost','frost','frost','rock','rock','dust','frost','cloud','heat','plasma']
const first: { tutorial: Level['tutorial']; goal: Goal; size: number; moves: number }[] = [
  {tutorial:'swap',goal:{key:'score',target:650},size:5,moves:12},
  {tutorial:'frost',goal:{key:'frost',target:2},size:5,moves:15},
  {tutorial:'rocket',goal:{key:'ice',target:16},size:6,moves:18},
  {tutorial:'drone',goal:{key:'charge',target:18},size:6,moves:17},
  {tutorial:'bomb',goal:{key:'frost',target:3},size:6,moves:19},
  {tutorial:'nova',goal:{key:'score',target:1650},size:7,moves:21},
  {tutorial:'frost',goal:{key:'star',target:1},size:6,moves:21},
  {tutorial:'swap',goal:{key:'artifact',target:1},size:7,moves:21},
  {tutorial:'rocket',goal:{key:'emerald',target:20},size:7,moves:21},
  {tutorial:'bomb',goal:{key:'charge',target:39},size:7,moves:23},
]

function mask(n: number, shape: typeof shapeNames[number], variant: number) {
  const m = (n-1)/2
  const off = (x: number,y: number) => {
    if (shape === 'diamond') return Math.abs(x-m)+Math.abs(y-m) > m+1.6
    if (shape === 'corners') return (x === 0 || x === n-1) && (y === 0 || y === n-1)
    if (shape === 'channel') return x === Math.floor(m) && y !== 0 && y !== n-1 && y !== Math.floor(m)
    if (shape === 'islands') return (y === 1 || y === n-2) && (x === 1 || x === n-2)
    if (shape === 'steps') return (y === 0 && x < 2) || (y === n-1 && x > n-3)
    if (shape === 'arch') return y === n-1 && Math.abs(x-m) <= 1
    if (shape === 'crown') return y === 0 && x%2 === 1
    return false
  }
  return Array.from({length:n},(_,y) => Array.from({length:n},(_,x) =>
    off(variant%2 ? n-1-x : x,variant%4 >= 2 ? n-1-y : y) ? '0' : '1').join(''))
}

export function design(id: number, variant = 0): Level {
  const world = Math.floor((id-1)/100), slot = (id-1)%100+1, final = slot === 100
  const tutorial = first[id-1]
  const mixed = (Math.imul(id,0x9e3779b1)+Math.imul(variant,0x85ebca6b)) >>> 0
  const rng = random(mixed)
  const size = tutorial?.size ?? (final ? 9 : 6+(slot+world)%4)
  const difficulty = final ? 'final' : slot%10 === 9 ? 'expert' : slot%5 === 4 ? 'hard' : 'normal'
  let layout = mask(size,tutorial ? id < 5 ? 'full' : 'corners' : final ? finalShapes[world] : shapeNames[(slot+world*3)%shapeNames.length],id)
  const eclipse = world === 6 ? [2,3] : world === 7 ? [2,5] : world === 9 ? [1,4,7] : []
  if (final && eclipse.length) layout=layout.map((row,y)=>y===2 ? [...row].map((c,x)=>eclipse.includes(x)?'0':c).join('') : row)
  const available = layout.flatMap((row,y) => [...row].flatMap((cell,x) => cell === '1' ? [y*size+x] : []))
  const paletteCount = final ? 6 : tutorial ? id < 4 ? 4 : 5 : 5+(slot%5 === 0 ? 1 : 0)+(world >= 7 && slot%11 === 0 ? 1 : 0)
  const palette = (tutorial ? colors.slice(0,paletteCount) : Array.from({length:paletteCount},(_,i) => colors[(i+world)%colors.length])) as Color[]
  const layers: Level['layers'] = [], cargo: Level['cargo'] = []
  const used = new Set<number>()
  const take = (rows: number[], exclude?: Set<number>) => {
    const options = available.filter(i => !used.has(i) && rows.includes(Math.floor(i/size)) && !exclude?.has(i))
    const at = options[Math.floor(rng.next()*options.length)]
    if (at !== undefined) used.add(at)
    return at
  }
  const kind = chapterLayers[world]
  const count = tutorial ? (tutorial.goal.key === 'frost' ? tutorial.goal.target+1 : 0)
    : final ? 8+world%3 : 2+slot%5
  for (let i=0;i<count;i++) {
    const at = take(Array.from({length:size-2},(_,j) => j+1))
    if (at === undefined) break
    layers.push({at, kind: world === 3 && i%3 === 0 ? 'ring' : kind, hp: world === 0 || tutorial ? 1 : final ? 2+(i%3===0 ? 1 : 0) : 1+((world+i+slot)%3===0 ? 1 : 0)})
  }
  if (final && world >= 4) {
    const at = take([1,2,size-3])
    if (at !== undefined) layers.push({at,kind:world === 9 ? 'ring' : 'frost',hp:2})
  }
  const pressure = difficulty === 'expert' ? 1.24 : difficulty === 'hard' ? 1.12 : 1
  const objective: Goal = tutorial?.goal ?? (() => {
    if (final) return {key:kind,target: Math.min(layers.filter(x => x.kind===kind).length,4+Math.floor(world/3))}
    if (slot%8 === 1) return {key:'score',target:Math.round((1800+slot*24+world*110)*pressure)}
    if (slot%8 === 2) return {key: palette[slot%palette.length],target: Math.round((18+slot/7+world)*pressure)}
    if (slot%8 === 3 || slot%8 === 7) return {key:kind,target: Math.min(layers.filter(x => x.kind===kind).length,2+Math.floor(slot/40))}
    if (slot%8 === 4) return {key:'capsule',target:1}
    if (slot%8 === 5) return {key:'artifact',target:1}
    if (slot%8 === 6) return {key:'star',target:1}
    return world >= 6 && slot%16 === 0 ? {key:'portal',target:2} : {key:'charge',target:Math.round((36+slot/3)*pressure)}
  })()
  const goals: Goal[] = [objective]
  if (final) goals.push({key:world === 9 ? 'core' : 'charge',target:world === 9 ? 2 : 65+world*6})
  else if (!tutorial && difficulty !== 'normal' && objective.key !== 'score') goals.push({key:'score',target:1650+world*220})
  const columns = new Set<number>()
  for (const goal of goals) {
    if (goal.key !== 'artifact' && goal.key !== 'star' && goal.key !== 'capsule' && goal.key !== 'core') continue
    for (let i=0;i<goal.target;i++) {
      const options = available.filter(at => Math.floor(at/size) === size-2 && !columns.has(at%size)
        && layout[size-1][at%size] === '1' && !used.has(at))
      const at = options[Math.floor(rng.next()*options.length)]
      if (at === undefined) break
      columns.add(at%size)
      cargo.push({at,kind:goal.key})
    }
  }
  const portals: Level['portals'] = world >= 6 && (world === 6 || objective.key === 'portal' || final)
    ? [[available[Math.floor(available.length*.35)],available[Math.floor(available.length*.62)]]] : undefined
  const moves = tutorial?.moves ?? (final ? 27+world : 18+Math.floor(slot/15)+Math.floor(world/2)+(difficulty === 'expert' ? 3 : 0))
  const score = Math.max(objective.key === 'score' ? objective.target : 0, (tutorial ? 950+id*110 : final ? 6900+world*500 : 2600+slot*24+world*160))
  return {id,planet:world,seed:mixed,size,moves,mask:layout,palette,layers,cargo,goals,
    thresholds:[Math.round(score*.7),score,Math.round(score*1.65)],difficulty,reward:final ? 320+world*35 : 40+Math.floor(slot/5)+(difficulty === 'expert' ? 35 : 0),
    gravity: world === 2 || (world === 9 && slot%4 === 0) ? [size-1] : undefined, portals,
    weather: world === 1 ? 'vortex' : world === 4 ? 'storm' : world === 7 ? 'spread' : world === 8 ? 'heat' : undefined,
    tutorial: tutorial?.tutorial ?? (slot === 1 ? 'chapter' : undefined) }
}
