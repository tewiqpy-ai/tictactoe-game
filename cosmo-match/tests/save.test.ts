import assert from 'node:assert/strict'
import { test } from 'node:test'
import { replay, mergeJournal, type Entry, type Result } from '../src/state/economy.ts'
import { mergeRuns, type Run } from '../src/state/save.ts'
import { createBoard } from '../src/engine/board.ts'
import { design } from '../src/engine/campaign.ts'

const r:Result={score:2000,stars:2,matched:30,blue:16,rockets:2,bombs:1,combo:3,combos:0,boosters:0}
const reward=()=>100
const visit=(day:number,id='visit:'+day):Entry=>({kind:'visit',id,day,trustedDay:day})
const win=(id:string,level=1):Entry=>({kind:'win',id,day:20010,level,result:r})
test('repeating a successful run or syncing its operation twice cannot duplicate first-clear rewards',()=>{
  const p=replay([win('first'),win('first'),win('retry')],reward)
  assert.equal(p.coins,136)
  assert.equal(p.medals[1].stars,2)
  assert.equal(p.unlocked,2)
  assert.equal(p.stats.d20010.wins,2)
})
test('each trusted calendar day grants one reward, while skipped days preserve the sequence',()=>{
  const p=replay([visit(20000),visit(20000,'other device'),visit(20002),visit(20001)],reward)
  assert.equal(p.visits,2)
  assert.equal(p.bag.bomb,2)
  assert.equal(p.coins,100)
  assert.equal(p.lastVisit,20002)
})
test('synchronization keeps confirmed ordering, unconfirmed local operations, and only the latest step per run',()=>{
  const remote={...win('first'),seq:7}
  const waiting=visit(20010)
  assert.deepEqual(mergeJournal([win('first'),waiting],[remote]),[remote,waiting])
  const board=createBoard(design(1))
  const first:Run={id:'a',level:1,step:2,updated:100,board,awarded:false}
  assert.deepEqual(mergeRuns([first],[{...first,step:1,updated:101},{...first,id:'b',updated:102}]).map(r=>[r.id,r.step]),[['b',2],['a',2]])
})
