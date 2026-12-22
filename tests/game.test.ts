import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, initial, wear, value, level } from '../src/core/game.ts';
import { validState } from '../src/core/save.ts';
import type { Database } from '../src/core/types.ts';

const db=JSON.parse(readFileSync('public/data/game.json','utf8')) as Database;
let seed=42;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
const game=new Game(db,random);
const start=1700000000000;
test('initial state and integer click income',()=>{
  const s=initial(start),r=game.apply(s,{type:'click'},start);
  assert.equal(s.cents,0);assert.equal(r.state.cents,1);assert.equal(r.state.clicks,1);
  assert.ok(validState(r.state,game));assert.equal(level(r.state),1);
});
test('search carries excess and grants an available case',()=>{
  const s=initial(start);s.search=98;s.upgrades.search=4;
  const r=game.apply(s,{type:'search'},start).state;
  assert.equal(r.search,3);assert.equal(r.searches,1);assert.equal(Object.values(r.cases)[0],1);
});
test('opening is atomic, keys are required and items belong to the case',()=>{
  const s=initial(start),c=game.available(s)[0],key=game.keyFor(c.id)!;
  s.cases[c.id]=2;s.cents=1000;
  assert.throws(()=>game.apply(s,{type:'open',id:c.id,count:3,autoKey:true},start));
  assert.equal(s.cents,1000);assert.equal(s.cases[c.id],2);
  const r=game.apply(s,{type:'open',id:c.id,count:2,autoKey:true},start);
  assert.equal(r.state.cents,760);assert.equal(r.state.cases[c.id],0);
  assert.equal(r.state.keys[key.id],0);assert.equal(r.drops?.length,2);
  assert.notEqual(r.drops![0].id,r.drops![1].id);
  for(const i of r.drops!){assert.ok([...c.contains,...c.rare].includes(i.skinId));const skin=game.skins.get(i.skinId)!;assert.ok(i.float>=skin.min&&i.float<=skin.max);assert.ok(!i.stattrak||skin.stattrak);}
  assert.ok(validState(r.state,game));
});
test('buy, upgrades, locked sales and collection history',()=>{
  let s=initial(start);const c=game.available(s)[0],k=game.keyFor(c.id)!;
  assert.throws(()=>game.apply(s,{type:'buy',kind:'key',id:k.id,count:1},start));
  s.cents=10000;
  s=game.apply(s,{type:'buy',kind:'case',id:c.id,count:1},start).state;
  s=game.apply(s,{type:'buy',kind:'key',id:k.id,count:1},start).state;
  s=game.apply(s,{type:'upgrade',id:'click',count:2},start).state;
  assert.equal(s.upgrades.click,2);
  s=game.apply(s,{type:'open',id:c.id,count:1,autoKey:false},start).state;
  const item=s.items[0];s=game.apply(s,{type:'lock',id:item.id},start).state;
  assert.throws(()=>game.apply(s,{type:'sell',id:item.id},start));
  s=game.apply(s,{type:'lock',id:item.id},start).state;
  s=game.apply(s,{type:'sell',id:item.id},start).state;
  assert.equal(s.items.length,0);assert.ok(s.discoveries.includes(item.skinId));assert.ok(s.cents>=0);
});
test('wear, valuation, offline limits and rewards',()=>{
  assert.equal(wear(0),'Factory New');assert.equal(wear(.07),'Minimal Wear');assert.equal(wear(1),'Battle-Scarred');
  const s=initial(start);s.upgrades.passive=2;s.upgrades.offlineBase=1;
  const offline=game.offline(s,start+7200000);assert.equal(offline.seconds,3600);assert.equal(offline.cents,3600);
  assert.equal(game.offline(s,start-1000).cents,0);
  s.clicks=10;const r=game.apply(s,{type:'claim',id:'firstClick'},start).state;
  assert.equal(r.cents,50);assert.throws(()=>game.apply(r,{type:'claim',id:'firstClick'},start));
  assert.ok(value(db.skins[0],{float:.1,stattrak:false})>0);
});
test('reject corrupted and duplicate saves',()=>{
  const s=initial(start);s.cents=-1;assert.equal(validState(s,game),false);
  const a=initial(start),c=game.available(a)[0];a.cases[c.id]=1;
  const i=game.generate(c,start);a.items=[i,i];assert.equal(validState(a,game),false);
});
test('automatic search, offline cases and bulk purchases',()=>{
  const s=initial(start);s.upgrades.autoSearch=1;s.search=99;
  const a=game.apply(s,{type:'tick'},start+1000).state;
  assert.equal(a.searches,1);assert.equal(a.search,0);
  a.upgrades.offlineSearch=2;
  const offline=game.offline(a,start+3601000);
  assert.equal(offline.found,2);assert.equal(offline.state.searches,3);
  const c=game.available(s)[0];s.cents=10000;
  const bought=game.apply(s,{type:'buy',kind:'case',id:c.id,count:10},start).state;
  assert.equal(bought.cases[c.id],10);assert.equal(bought.cents,7500);
});
test('validate large inventories',()=>{
  const s=initial(start),c=game.available(s)[0],sample=game.generate(c,start);
  for(const count of [10000,50000,100000]){
    s.items=Array.from({length:count},(_,i)=>({...sample,id:String(i)}));
    const t=performance.now();assert.ok(validState(s,game));
    console.log(count+' items validated in '+(performance.now()-t).toFixed(1)+' ms');
  }
});
test('one million independent openings follow configured distribution',()=>{
  const c=game.available(initial(start))[0],counts:Record<string,number>={};
  const t=performance.now();
  for(let n=0;n<1000000;n++){
    const i=game.generate(c,start),tier=c.rare.includes(i.skinId)?'rare':game.skins.get(i.skinId)!.color;
    counts[tier]=(counts[tier]||0)+1;
  }
  const expected:Record<string,number>={'#4b69ff':799200,'#8847ff':159800,'#d32ce6':32000,'#eb4b4b':6400,rare:2600};
  console.log('1M openings',counts,Math.round(performance.now()-t)+' ms');
  for(const [k,n] of Object.entries(expected))assert.ok(Math.abs((counts[k]||0)-n)<Math.max(1000,6*Math.sqrt(n)),k);
});
