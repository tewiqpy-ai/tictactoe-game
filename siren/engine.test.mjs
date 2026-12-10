import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rooms, districts, research } from './content.mjs';
import { migrate, settle, add, rates, build, buildingOffer, launchExpedition, expeditionReward,
  achievements, updateAchievements, stage, claimQuest, quests, useItem, assign, discover } from './engine.mjs';

const start=1_800_000_000_000;
const legacy={facilities:[{id:'toolbench',orbitId:'coil'}],sectors:[{id:'yard',intel:2}]};
const make=()=>migrate(null,null,null,legacy,start);

test('preserves old resources, installed equipment, opened areas and an unclaimed expedition',()=>{
  const original={supplies:650,intel:8,updated:start,levels:{toolbench:4,generator:7},
    completed:{yard:start},projects:{coordination:3},sortie:{id:'alleys',readyAt:start+1000,supplies:40,intel:2}};
  const game=migrate(original,null,null,legacy,start);
  assert.equal(game.recovery.stock.scrap,650);
  assert.equal(game.recovery.stock.data,8);
  assert.equal(game.recovery.rooms.generator,7);
  assert.equal(game.recovery.upgrades.output,3);
  assert(Object.hasOwn(game.completed,'yard'));
  settle(game,start+2000);
  assert(expeditionReward(game,'help'));
  assert(!expeditionReward(game,'help'));
  const orbit=migrate(null,{energy:300,updated:start,stage:1,levels:{coil:6}},null,legacy,start);
  assert.equal(orbit.recovery.stock.scrap,300);
  assert.equal(orbit.recovery.rooms.toolbench,6);
  assert(Object.hasOwn(orbit.completed,'yard'));
});

test('upgrades old audio settings and preserves saved mixer values including mute',()=>{
  const saved=make();
  saved.recovery.settings={music:0,effects:66,vibration:true};
  const migrated=migrate(saved,null,null,legacy,start);
  assert.deepEqual(migrated.recovery.settings,{
    quality:'medium',motion:true,vibration:true,music:0,effects:66,ambience:0,interface:66,
    softAudio:false,master:50,
  });
  Object.assign(migrated.recovery.settings,{master:0,music:70,softAudio:true});
  assert.deepEqual(migrate(migrated,null,null,legacy,start).recovery.settings,migrated.recovery.settings);
});

test('offline production is applied once, the clock cannot move backwards, and stock is preserved',()=>{
  const game=make();
  add(game,{scrap:10});
  assert(build(game,rooms[0],1));
  assert(settle(game,start+3600000).earned.scrap>3000);
  const balance=game.recovery.stock.scrap;
  assert.equal(settle(game,start-10000).duration,0);
  assert.deepEqual(settle(game,start+3600000).earned,{});
  assert.equal(game.recovery.stock.scrap,balance);
});

test('automation can take a starter shelter through every development stage',()=>{
  const game=make();
  assert(useItem(game,'cache'));
  assert(build(game,rooms[0],1));
  let time=start;
  for (let hour=0;hour<24*14 && stage(game)<9;hour++) {
    time+=3600000;
    settle(game,time);
    for (const room of rooms) {
      const desired=room.id==='generator'?18:room.id==='waterworks'?18:14;
      if (game.recovery.rooms[room.id]<desired) build(game,room,1);
    }
    if (game.recovery.mission) expeditionReward(game,'help');
    const district=districts.find(entry=>!game.recovery.explored[entry.id] && entry.unlock<=stage(game));
    if (district) launchExpedition(game,district);
    for (const tech of research) discover(game,tech);
    for (const quest of quests) claimQuest(game,quest);
    updateAchievements(game);
    assert(Object.values(rates(game).net).every(value=>value>=-1e-8 && Number.isFinite(value)));
  }
  assert.equal(stage(game),9);
  assert(time-start>=3600000);
  assert(game.recovery.rooms.hub>0);
  assert(Object.keys(game.recovery.tech).length>0);
});

test('bulk buys, first-time rewards, and unstaffed vs staffed output remain consistent',()=>{
  const game=make();
  add(game,{scrap:360});
  const offer=buildingOffer(game,rooms[0],Infinity);
  assert(offer.amount>=10);
  assert(build(game,rooms[0],Infinity));
  assert.equal(game.recovery.rooms.toolbench,offer.amount);
  assert(buildingOffer(game,rooms[0],Infinity).amount===0);
  assert(launchExpedition(game,districts[0]));
  assert(!expeditionReward(game,'help'));
  settle(game,start+18000);
  assert(expeditionReward(game,'help'));
  const recruit=Object.keys(game.recovery.recruited)[0];
  const before=rates(game).net.scrap;
  assert(assign(game,Number(recruit),'toolbench'));
  assert(rates(game).net.scrap>before);
  assert(updateAchievements(game).length>0);
  assert.equal(updateAchievements(game).length,0);
  assert.equal(research.length,80);
  assert(achievements.length>=100);
  assert.equal(new Set(achievements.map(a=>a.id)).size,achievements.length);
});

test('a research queued before closing finishes exactly once when the shelter opens',()=>{
  const game=make();
  game.recovery.rooms.lab=1;
  add(game,{data:100,power:100});
  assert(discover(game,research[0]));
  assert(discover(game,research[1]));
  const ends=game.recovery.researchJob.ends;
  assert(!game.recovery.tech[research[1].id]);
  assert(!discover(game,research[2]));
  const loaded=migrate(JSON.parse(JSON.stringify(game)),null,null,legacy,start);
  assert.equal(settle(loaded,ends-100).research,undefined);
  assert.equal(settle(loaded,ends+100).research,research[1].name);
  assert(loaded.recovery.tech[research[1].id]);
  assert.equal(settle(loaded,ends+100).research,undefined);
});
