import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createBoard, legalMoves, outcome, remaining, swap } from '../src/engine/board.ts'
import { design } from '../src/engine/campaign.ts'
import { findMatches } from '../src/engine/matches.ts'
import { random } from '../src/engine/random.ts'
import type { Board, Level } from '../src/engine/types.ts'

function score(b: Board, before: Board, l: Level) {
  if (outcome(b,l) === 'win') return 1e9
  let utility = (b.total.score ?? 0)*.001 + Math.max(0,b.bestCombo-before.bestCombo)*.3
  for (const goal of l.goals) {
    utility += (remaining(before,goal)-remaining(b,goal))*100/goal.target
    if (goal.key === 'artifact' || goal.key === 'capsule' || goal.key === 'star' || goal.key === 'core') {
      utility += b.cells.reduce((sum,p,i) => sum+(p?.cargo === goal.key ? Math.floor(i/l.size)*.6 : 0),0)
    } else {
      const hp = (board: Board) => board.layers.reduce((sum,layer) => sum+(layer?.kind===goal.key ? layer.hp : 0),0)
      utility += (hp(before)-hp(b))*1.6
    }
  }
  return utility
}

function solve(l: Level, offset = 0) {
  let b = createBoard(l)
  const rng = random(l.seed+offset)
  if (!legalMoves(b,l).length || findMatches(b.cells,l.size).length) return null
  const path: [number,number][] = []
  while (outcome(b,l) === 'active') {
    const choices = legalMoves(b,l)
    let best = -Infinity, next: Board | undefined, move: [number,number] | undefined
    for (const [a,t] of choices) {
      const result = swap(b,l,a,t,false)
      if (!result.valid) continue
      const weight = score(result.board,b,l) + rng.next()*(offset ? 4 : .12)
      if (weight > best) { best=weight; next=result.board; move=[a,t] }
    }
    if (!next || !move) break
    b = next
    path.push(move)
  }
  return outcome(b,l) === 'win' ? { moves: path, score: b.total.score ?? 0 } : null
}

const base = new URL('../public/',import.meta.url)
const levelFile = new URL('levels.json',base)
if (process.argv.includes('--verify')) {
  const levels = JSON.parse(readFileSync(levelFile,'utf8')) as Level[]
  const witnesses = JSON.parse(readFileSync(new URL('./solutions.json',import.meta.url),'utf8')) as [number,number][][]
  if (levels.length !== 1000 || witnesses.length !== 1000) throw new Error('Expected 1000 levels and proofs')
  const distinct = new Set<string>()
  for (const [i,l] of levels.entries()) {
    const key = JSON.stringify([l.seed,l.mask,l.palette,l.layers,l.goals,l.cargo,l.weather])
    if (l.id !== i+1 || distinct.has(key) || l.planet !== Math.floor(i/100)) throw new Error('Invalid level '+l.id)
    distinct.add(key)
    let b = createBoard(l)
    const first = legalMoves(b,l)
    if (!first.length || findMatches(b.cells,l.size).length) throw new Error('Invalid start '+l.id)
    for (const [a,t] of witnesses[i]) {
      const result = swap(b,l,a,t,false)
      if (!result.valid) throw new Error('Invalid proof move '+l.id)
      b = result.board
    }
    if (outcome(b,l) !== 'win' || b.boosters) throw new Error('Proof did not win '+l.id)
  }
  console.log('Verified 1000 deterministic starts and replayed 1000 winning paths with no boosters.')
} else {
  const levels: Level[] = [], witnesses: [number,number][][] = []
  const count = Number(process.argv[2]) || 1000
  for (let id=1; id<=count; id++) {
    let selected: Level | undefined, witness: ReturnType<typeof solve> = null
    for (let variation=0; variation<28 && !witness; variation++) {
      const l = design(id,variation)
      l.moves += Math.floor(variation/5)*3
      witness = solve(l,variation%5===4 ? variation : 0)
      if (witness) selected = l
    }
    if (!selected || !witness) throw new Error('Unsolved level '+id)
    levels.push(selected)
    witnesses.push(witness.moves)
    if (id%100===0 || id===count) console.log('Solved through level '+id)
  }
  mkdirSync(base,{recursive:true})
  writeFileSync(levelFile,'[\n'+levels.map(l => JSON.stringify(l)).join(',\n')+'\n]\n')
  writeFileSync(new URL('./solutions.json',import.meta.url),'[\n'+witnesses.map(w => JSON.stringify(w)).join(',\n')+'\n]\n')
}
