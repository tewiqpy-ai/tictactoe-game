import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { boost, createBoard, legalMoves, outcome, remaining, stars, swap } from '../src/engine/board.ts'
import { findMatches } from '../src/engine/matches.ts'
import { colors, type Board, type Gem, type Level } from '../src/engine/types.ts'

const levels=JSON.parse(readFileSync(new URL('../public/levels.json',import.meta.url),'utf8')) as Level[]
const paths=JSON.parse(readFileSync(new URL('../scripts/solutions.json',import.meta.url),'utf8')) as [number,number][][]
const [first]=levels
const tile=(color:number,id=1):Gem=>({id,color:colors[color]})
const blank=()=>Array<Gem|null>(25).fill(null)

test('straight, square, T and complex matches create the correct specials',()=>{
  const check=(indices:number[],kind:string|undefined)=>{
    const cells=blank()
    indices.forEach(i=>cells[i]=tile(0,i))
    const groups=findMatches(cells,5)
    assert.equal(groups.length,1)
    assert.equal(groups[0].special,kind)
    assert.equal(groups[0].cells.size,indices.length)
  }
  check([5,6,7],undefined)
  check([5,6,7,8],'row')
  check([3,8,13,18],'column')
  check([0,1,2,3,4],'nova')
  check([5,6,10,11],'drone')
  check([5,6,7,11,16],'bomb')
  check([5,6,7,8,11,16],'pulse')
})

test('generation is deterministic with a clean grid and at least one move',()=>{
  assert.deepEqual(createBoard(first),createBoard(first))
  const board=createBoard(first)
  assert.equal(findMatches(board.cells,first.size).length,0)
  assert.ok(legalMoves(board,first).length>0)
})

test('invalid swaps revert at no cost and a valid swap spends one move',()=>{
  const board=createBoard(first), legal=legalMoves(board,first)
  const invalid=board.cells.flatMap((_,i)=>i%first.size<first.size-1 ? [[i,i+1] as const] : []).find(([a,b])=>!legal.some(([x,y])=>x===a&&y===b))!
  const result=swap(board,first,...invalid)
  assert.equal(result.valid,false)
  assert.equal(result.board,board)
  assert.equal(result.frames.at(-1)?.kind,'revert')
  const turn=swap(board,first,...legal[0])
  assert.equal(turn.board.moves,board.moves-1)
  assert.ok(turn.frames.some(frame=>frame.kind==='drop'))
  assert.ok(turn.board.matched>=3)
  assert.ok((turn.board.total.score??0)>0)
  assert.equal(findMatches(turn.board.cells,first.size).length,0)
})

test('two rockets activate a cross, consume one turn and count a combo',()=>{
  const board=createBoard(first)
  board.cells[0]={...board.cells[0]!,special:'row'}
  board.cells[1]={...board.cells[1]!,special:'column'}
  const turn=swap(board,first,0,1)
  assert.equal(turn.valid,true)
  assert.equal(turn.board.combos,1)
  assert.ok(turn.frames.find(frame=>frame.kind==='clear')?.removed?.length!>=first.size*2-1)
})

test('a supernova targets a color and boosters spend no normal moves',()=>{
  const board=createBoard(first)
  board.cells[0]={...board.cells[0]!,special:'nova'}
  const color=board.cells[1]!.color
  const target=board.cells.filter(g=>g?.color===color).length
  const change=swap(board,first,0,1)
  assert.ok((change.board.total[color]??0)>=target)
  const hammer=boost(board,first,'hammer',5)
  assert.equal(hammer.board.moves,board.moves)
  assert.equal(hammer.board.boosters,1)
  assert.equal(boost(board,first,'time').board.moves,board.moves+3)
  assert.equal(boost(board,first,'impulse',5).valid,false)
  assert.ok(legalMoves(boost(board,first,'shuffle').board,first).length)
})

test('goals and stars determine victory, defeat and restored mid-run outcomes',()=>{
  let board=createBoard(first)
  const initial:Board=structuredClone(board)
  const [a,b]=paths[0][0]
  board=swap(board,first,a,b).board
  let restored=JSON.parse(JSON.stringify(board)) as Board
  assert.equal(outcome({...initial,moves:0},first),'lose')
  for(const [x,y] of paths[0].slice(1))restored=swap(restored,first,x,y).board
  assert.equal(outcome(restored,first),'win')
  assert.equal(remaining(restored,first.goals[0]),0)
  assert.ok(stars(restored,first)>=1)
})

test('all ten chapter finales have distinct seeds, shapes or obstacle patterns and winning paths',()=>{
  const finals=levels.filter(l=>l.difficulty==='final')
  assert.equal(finals.length,10)
  assert.equal(new Set(finals.map(l=>l.mask.join(''))).size,10)
  for(const l of finals) {
    let b=createBoard(l)
    for (const [a,t] of paths[l.id-1]) b=swap(b,l,a,t,false).board
    assert.equal(outcome(b,l),'win','level '+l.id)
    assert.equal(b.boosters,0)
  }
})
