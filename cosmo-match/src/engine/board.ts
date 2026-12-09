import { findMatches, matchColor, matchesAt } from './matches.ts'
import { random } from './random.ts'
import type { Board, Booster, Color, Frame, Gem, GoalKey, Level, Special, Turn } from './types.ts'

const COSTS = { gem: 35, layer: 75, cargo: 180 }
export const copy = (board: Board): Board => ({ ...board, cells: [...board.cells], layers: [...board.layers], total: { ...board.total } })
export const adjacent = (n: number, a: number, b: number) =>
  Math.abs(Math.floor(a/n)-Math.floor(b/n))+Math.abs(a%n-b%n) === 1
const live = (level: Level, i: number) => level.mask[Math.floor(i/level.size)]?.[i%level.size] === '1'
const rock = (board: Board, i: number) => board.layers[i]?.kind === 'rock'
const exchange = (cells: Board['cells'], a: number, b: number) => { [cells[a],cells[b]] = [cells[b],cells[a]] }
const increment = (b: Board, key: GoalKey, value = 1) => { b.total[key] = (b.total[key] ?? 0) + value }
export const remaining = (b: Board, g: Level['goals'][number]) => Math.max(0, g.target-(b.total[g.key] ?? 0))
export const outcome = (b: Board, level: Level) => level.goals.every(g => !remaining(b,g)) ? 'win' : b.moves <= 0 ? 'lose' : 'active'
export const stars = (b: Board, l: Level) => Math.max(1, l.thresholds.filter(value => value <= (b.total.score ?? 0)+b.moves*90).length)
const swappable = (b: Board, i: number) => Boolean(b.cells[i] && !b.cells[i]?.cargo && b.layers[i]?.kind !== 'dust')

function gem(b: Board, color: Color): Gem { return { id: b.nextId++, color } }
function choose<T>(pool: readonly T[], rng: ReturnType<typeof random>): T { return pool[Math.floor(rng.next()*pool.length)] }
function snapshot(frames: Frame[] | null, kind: Frame['kind'], board: Board, removed?: number[], combo?: number) {
  if (frames) frames.push({ kind, board: copy(board), removed, combo })
}

export function createBoard(level: Level): Board {
  const n = level.size
  const board: Board = { cells: Array(n*n).fill(null), layers: Array(n*n).fill(null), rng: level.seed, nextId: 1,
    moves: level.moves, turns: 0, total: {}, bestCombo: 0, matched: 0, rockets: 0, bombs: 0, combos: 0, boosters: 0 }
  for (const {at, kind, hp} of level.layers) board.layers[at] = {kind,hp}
  populate(board, level)
  for (const { at, kind } of level.cargo) {
    const previous = board.cells[at]
    if (previous) board.cells[at] = { ...previous, cargo: kind }
  }
  if (!legalMoves(board,level).length) shuffle(board,level)
  return board
}

function populate(b: Board, level: Level) {
  const rng = random(b.rng)
  for (let i = 0; i < b.cells.length; i++) {
    if (!live(level,i) || rock(b,i) || b.cells[i]?.cargo) continue
    const piece = gem(b,level.palette[0])
    b.cells[i] = piece
    const start = Math.floor(rng.next()*level.palette.length)
    for (let k = 0; k < level.palette.length; k++) {
      b.cells[i] = { ...piece, color: level.palette[(start+k)%level.palette.length] }
      if (!matchesAt(b.cells,level.size,i)) break
    }
  }
  b.rng = rng.state
}

function allowed(cells: Board['cells'], n: number, a: number, b: number) {
  const x = cells[a]?.special, y = cells[b]?.special
  if ((x && y) || x === 'nova' || y === 'nova') return true
  if (cells[a]?.color === cells[b]?.color) return false
  exchange(cells,a,b)
  const valid = matchesAt(cells,n,a) || matchesAt(cells,n,b)
  exchange(cells,a,b)
  return valid
}

export function legalMoves(b: Board, level: Level): [number, number][] {
  const moves: [number,number][] = [], n = level.size, cells = [...b.cells]
  for (let a = 0; a < cells.length; a++) {
    if (!swappable(b,a)) continue
    for (const target of [a%n < n-1 ? a+1 : -1, a+n]) {
      if (target >= 0 && swappable(b,target) && allowed(cells,n,a,target)) moves.push([a,target])
    }
  }
  return moves
}

function shuffle(b: Board, l: Level) {
  const specials = b.cells.flatMap((item,i) => item?.special ? [[i,item.special] as const] : [])
  for (let attempt = 0; attempt < 30; attempt++) {
    b.cells = b.cells.map(g => g?.cargo ? g : null)
    populate(b,l)
    if (legalMoves(b,l).length) {
      for (const [i,special] of specials) if (b.cells[i]) b.cells[i] = { ...b.cells[i]!, special }
      if (legalMoves(b,l).length) return
    }
  }
  const i = b.cells.findIndex((g,i) => g && swappable(b,i) && [i-l.size,i+l.size,i-1,i+1].some(j => adjacent(l.size,i,j) && swappable(b,j)))
  if (i !== -1) b.cells[i] = { ...b.cells[i]!, special: 'nova' }
}

const ring = (n: number, hit: number, radius: number) => {
  const x = hit%n, y = Math.floor(hit/n), result: number[] = []
  for (let row = Math.max(0,y-radius); row <= Math.min(n-1,y+radius); row++)
    for (let col = Math.max(0,x-radius); col <= Math.min(n-1,x+radius); col++) result.push(row*n+col)
  return result
}
const lane = (n: number, hit: number, type: 'row' | 'column') =>
  Array.from({length:n}, (_,i) => type === 'row' ? Math.floor(hit/n)*n+i : i*n+hit%n)
const rockets = (special?: Special) => special === 'row' || special === 'column'
function useful(b: Board, l: Level, hit: number) {
  return b.layers.flatMap((layer,i) => layer && i !== hit ? [i] : []).slice(0,2).concat(
    b.cells.flatMap((g,i) => g && g.color === l.goals.find(goal => goal.key === g.color)?.key && i !== hit ? [i] : []).slice(0,2),
    [hit+l.size, hit-l.size].filter(i => i >= 0 && live(l,i)).slice(0,1),
  )
}
function effect(b: Board, l: Level, at: number, special: Special, color?: Color): number[] {
  if (special === 'row' || special === 'column') return lane(l.size,at,special)
  if (special === 'bomb' || special === 'pulse') return ring(l.size,at,special === 'pulse' ? 2 : 1)
  if (special === 'drone') return [at,...useful(b,l,at)]
  const target = color ?? b.cells[at]?.color
  return b.cells.flatMap((g,i) => g?.color === target && !g?.cargo ? [i] : [])
}

function specialHits(b: Board, l: Level, a: number, t: number) {
  const x = b.cells[a]!, y = b.cells[t]!, n = l.size
  if (x.special === 'nova' || y.special === 'nova') {
    const other = x.special === 'nova' ? y : x
    if (other.special === 'nova') return b.cells.map((_,i) => i)
    const affected = effect(b,l,t,'nova',other.color)
    return [a,t,...affected,...(other.special ? affected.flatMap(i => effect(b,l,i,other.special!)) : [])]
  }
  if (rockets(x.special) && rockets(y.special)) return [a,t,...lane(n,t,'row'),...lane(n,t,'column')]
  if ((x.special === 'bomb' && rockets(y.special)) || (y.special === 'bomb' && rockets(x.special))) {
    return [a,t,...ring(n,t,1).flatMap(i => [...lane(n,i,'row'),...lane(n,i,'column')])]
  }
  if (x.special === 'bomb' && y.special === 'bomb') return [a,t,...ring(n,t,2)]
  return [a,t,...effect(b,l,a,x.special!),...effect(b,l,t,y.special!)]
}

function clear(b: Board, l: Level, hits: Set<number>, preserved: Set<number>, combo: number, triggered = new Set<number>()) {
  const n = l.size
  for (const i of hits) {
    if (preserved.has(i)) continue
    const special = b.cells[i]?.special
    if (!special || triggered.has(i)) continue
    triggered.add(i)
    for (const next of effect(b,l,i,special)) if (live(l,next)) hits.add(next)
  }
  const damage = new Set(hits)
  for (const i of hits) for (const near of [i-1,i+1,i-n,i+n]) {
    if (live(l,near) && adjacent(n,i,near) && rock(b,near)) damage.add(near)
  }
  let points = 0
  for (const i of damage) {
    if (!live(l,i)) continue
    const layer = b.layers[i]
    if (layer) {
      const step = layer.kind === 'heat' && b.turns%2 === 0 ? 2 : 1
      if (layer.hp <= step) {
        increment(b,layer.kind)
        b.layers[i] = null
      } else b.layers[i] = { ...layer, hp: layer.hp-step }
      points += COSTS.layer
    }
    const piece = b.cells[i]
    if (hits.has(i) && piece && !piece.cargo) {
      increment(b,piece.color)
      increment(b,'charge')
      b.matched++
      points += COSTS.gem
      if (!preserved.has(i)) b.cells[i] = null
    }
  }
  for (const [a,t] of l.portals ?? []) {
    if (hits.has(a) || hits.has(t)) increment(b,'portal')
    if (!b.cells[a] && b.cells[t] && !rock(b,a)) exchange(b.cells,a,t)
    else if (!b.cells[t] && b.cells[a] && !rock(b,t)) exchange(b.cells,a,t)
  }
  increment(b,'score',points*Math.min(15,combo))
}

function gravity(b: Board, l: Level) {
  const n = l.size, rng = random(b.rng)
  for (let x = 0; x < n; x++) {
    const reverse = l.gravity?.includes(x)
    let segment: number[] = []
    const settle = () => {
      if (!segment.length) return
      const pieces = segment.flatMap(i => b.cells[i] ? [b.cells[i]!] : [])
      while (pieces[0]?.cargo) {
        increment(b,pieces.shift()!.cargo!)
        increment(b,'score',COSTS.cargo)
      }
      for (const [j,i] of segment.entries()) b.cells[i] = pieces[j] || gem(b,choose(l.palette,rng))
      segment = []
    }
    for (let dy = 0; dy < n; dy++) {
      const i = (reverse ? dy : n-1-dy)*n+x
      if (!live(l,i) || rock(b,i)) settle()
      else segment.push(i)
    }
    settle()
  }
  b.rng = rng.state
}

function settle(b: Board, l: Level, frames: Frame[] | null, preferred: number[] = [], initial?: Set<number>) {
  let combo = 0
  for (; combo < 24; ) {
    const matches = initial ? [] : findMatches(b.cells,l.size,preferred)
    if (!initial && !matches.length) break
    combo++
    const hit = initial ?? new Set(matches.flatMap(g => [...g.cells]))
    const preserve = new Set<number>()
    for (const group of matches) {
      const current = b.cells[group.anchor]
      if (!group.special || !current) continue
      b.cells[group.anchor] = { ...current,special:group.special }
      preserve.add(group.anchor)
      if (rockets(group.special)) b.rockets++
      if (group.special === 'bomb' || group.special === 'pulse') b.bombs++
    }
    clear(b,l,hit,preserve,combo,initial ? new Set(preferred) : undefined)
    snapshot(frames,'clear',b,[...hit].filter(i => !preserve.has(i)),combo)
    gravity(b,l)
    snapshot(frames,'drop',b)
    initial = undefined
    preferred = []
  }
  b.bestCombo = Math.max(b.bestCombo,combo)
  if (combo === 24 || (!legalMoves(b,l).length && outcome(b,l) === 'active')) {
    shuffle(b,l)
    snapshot(frames,'shuffle',b)
  }
}

export function swap(source: Board, l: Level, a: number, t: number, animate = true, free = false): Turn {
  const frames: Frame[] = []
  if (a === t || !swappable(source,a) || !swappable(source,t) || outcome(source,l) !== 'active' || (!free && !adjacent(l.size,a,t))) return { board: source, frames, valid:false }
  const b = copy(source), timeline = animate ? frames : null
  const x = b.cells[a]?.special, y = b.cells[t]?.special
  const combined = Boolean((x && y) || x === 'nova' || y === 'nova')
  const hit = combined ? new Set(specialHits(b,l,a,t)) : undefined
  exchange(b.cells,a,t)
  snapshot(timeline,'swap',b)
  if (!free && !combined && !matchesAt(b.cells,l.size,a) && !matchesAt(b.cells,l.size,t)) {
    snapshot(timeline,'revert',source)
    return { board:source, frames, valid:false }
  }
  if (!free) { b.moves--; b.turns++ } else b.boosters++
  if (x && y) b.combos++
  settle(b,l,timeline,[t,a],hit)
  if (!free && outcome(b,l) === 'active') weather(b,l,timeline)
  return {board:b,frames,valid:true}
}

function weather(b: Board, l: Level, frames: Frame[] | null) {
  if (l.weather === 'vortex' && b.turns%6 === 0) {
    shuffle(b,l)
    snapshot(frames,'shuffle',b)
  }
  if (l.weather === 'storm' && b.turns%5 === 0) {
    const target = b.layers.findIndex(layer => layer !== null)
    if (target >= 0) settle(b,l,frames,[],new Set([target]))
  }
  if (l.weather === 'spread' && b.turns%5 === 0 && b.layers.filter(layer => layer?.kind === 'cloud').length < 7) {
    const origin = b.layers.findIndex(layer => layer?.kind === 'cloud')
    const target = [origin-1,origin+1,origin-l.size,origin+l.size].find(to => origin >= 0 && adjacent(l.size,origin,to) && b.cells[to] && !b.layers[to])
    if (target !== undefined) b.layers[target] = {kind:'cloud',hp:1}
  }
}

export function boost(source: Board, l: Level, type: Booster, target?: number, second?: number): Turn {
  if (type === 'shift') return target !== undefined && second !== undefined ? swap(source,l,target,second,true,true) : {board:source,frames:[],valid:false}
  const b = copy(source), frames: Frame[] = []
  if (b.turns>0 && ['bomb','rocket','nova','moves3','moves5'].includes(type)) return {board:source,frames,valid:false}
  if (type === 'moves3' || type === 'moves5' || type === 'time') {
    if (outcome(b,l) === 'win') return {board:source,frames,valid:false}
    b.moves += type === 'moves5' ? 5 : 3
  } else if (type === 'shuffle') {
    if (outcome(b,l) !== 'active') return {board:source,frames,valid:false}
    shuffle(b,l); snapshot(frames,'shuffle',b)
  } else {
    if (outcome(b,l) !== 'active') return {board:source,frames,valid:false}
    const starting = type === 'bomb' || type === 'rocket' || type === 'nova'
    const i = starting ? b.cells.findIndex((g,i) => g && !g.cargo && !g.special && !b.layers[i]) : target ?? -1
    if (i < 0 || !live(l,i) || (type === 'impulse' && !b.layers[i]) || (!b.cells[i] && !b.layers[i])) return {board:source,frames,valid:false}
    if (starting) {
      b.cells[i] = { ...b.cells[i]!, special: type === 'rocket' ? 'row' : type }
    } else if (type === 'impulse') {
      const layer = b.layers[i]!
      if (layer.hp === 1) { b.layers[i] = null; increment(b,layer.kind) }
      else b.layers[i] = { ...layer, hp:layer.hp-1 }
      gravity(b,l)
      snapshot(frames,'drop',b)
      settle(b,l,frames)
    } else settle(b,l,frames,[],new Set(type === 'laser' ? lane(l.size,i,'row') : [i]))
  }
  b.boosters++
  return {board:b,frames,valid:true}
}
