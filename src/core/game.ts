import type { Action, Container, Database, Item, Result, Skin, State } from './types.ts';
import { casePrice, caseWeights, keyPrice, passiveRate, upgrades, upgradeCost, wearBounds, wearNames } from './balance.ts';
import prices from '../data/prices.json' with { type: 'json' };
import priceModel from '../data/price-model.json' with { type: 'json' };

const colors = ['#4b69ff','#8847ff','#d32ce6','#eb4b4b','#e4ae39'];
export const level = (s: State) => 1 + Math.floor(Math.sqrt(s.xp / 100));
export const wear = (f: number) => wearNames[wearBounds.findIndex(b=>f<b)] ?? wearNames[4];
export const imageFor = (skin: Skin, f = .25) => skin.images[wear(f)] ?? Object.values(skin.images)[0] ?? '';
export const value = (skin: Skin, item: Pick<Item,'float'|'stattrak'>) => {
  const base = (prices as Record<string,number>)[skin.id] ?? priceModel.defaultBase;
  return Math.max(1,Math.round(base * (priceModel.wearBase - item.float * priceModel.wearFactor) * (item.stattrak ? priceModel.stattrakFactor : 1)));
};
export function initial(now = Date.now()): State {
  return {version:1,revision:0,cents:0,search:0,xp:0,cases:{},keys:{},items:[],upgrades:{},
    clicks:0,searches:0,opened:0,sold:0,earned:0,lastTime:now,
    settings:{language:'en',volume:20,muted:false,instant:false,animations:true,numbers:true,speed:1},
    discoveries:[],claimed:[],streak:0,lastClick:0,remainder:0};
}
export class Game {
  db: Database;
  skins: Map<string,Skin>;
  cases: Map<string,Container>;
  random: () => number;
  constructor(db: Database, random = Math.random) {
    this.db=db; this.skins=new Map(db.skins.map(s=>[s.id,s]));
    this.cases=new Map(db.containers.map(c=>[c.id,c])); this.random=random;
  }
  keyFor(id: string) { return this.db.keys.find(k=>k.crates.includes(id)); }
  available(s: State) {
    const preferred = ['Revolution Case','Kilowatt Case','Dreams & Nightmares Case','Recoil Case'];
    return [...this.db.containers].sort((a,b)=>{
      const ai=preferred.indexOf(a.name), bi=preferred.indexOf(b.name);
      return (ai<0?100:ai)-(bi<0?100:bi) || a.name.localeCompare(b.name);
    }).filter((c,i)=>i < 1 + (level(s)-1)*2 && !c.archived && !!c.image && !!this.keyFor(c.id) && c.contains.some(id=>!!this.skins.get(id) && Object.keys(this.skins.get(id)!.images).length>0));
  }
  generate(c: Container, now: number): Item {
    const regular=c.contains.map(id=>this.skins.get(id)).filter((s): s is Skin=>!!s && Object.keys(s.images).length>0);
    const rare=c.rare.map(id=>this.skins.get(id)).filter((s): s is Skin=>!!s && Object.keys(s.images).length>0);
    if (!regular.length) throw Error('No available items');
    const roll=this.random()*100;
    const tier=roll<79.92?0:roll<95.9?1:roll<99.1?2:roll<99.74?3:4;
    let pool=tier===4 ? rare : regular.filter(s=>s.color===colors[tier]);
    if (!pool.length) pool=regular;
    const skin=pool[Math.min(pool.length-1,Math.floor(this.random()*pool.length))];
    const f=skin.min+this.random()*(skin.max-skin.min);
    return {id:crypto.randomUUID(),skinId:skin.id,float:Math.min(skin.max,f),
      pattern:Math.floor(this.random()*1000),stattrak:skin.stattrak && this.random()<.1,
      source:c.id,acquired:now,locked:false};
  }
  apply(old: State, action: Action, now = Date.now()): Result {
    const s=structuredClone(old);
    const u=(id:string)=>s.upgrades[id] || 0;
    const add=(n:number)=>{s.cents+=n;s.earned+=n;s.xp+=Math.max(1,Math.floor(n/10));};
    const discover=(item:Item)=>{s.items.push(item);if(!s.discoveries.includes(item.skinId))s.discoveries.push(item.skinId);};
    const search=(amount:number)=>{
      s.search+=amount;
      const options=this.available(s);
      if (!options.length) {s.search=Math.min(s.search,99);return;}
      while(s.search>=100) {
        s.search-=100;
        const c=options[Math.floor(this.random()*options.length)];
        const count=1+(this.random()<u('double')*.02?1:0)+(this.random()<u('triple')*.01?2:0)+(this.random()<u('caseYield')*.01?1:0);
        s.cases[c.id]=(s.cases[c.id]||0)+count;s.lastCase=c.id;s.searches+=count;s.xp+=20*count;
        if(u('reserve') && Math.floor(s.searches/10)>Math.floor((s.searches-count)/10))s.search+=u('reserve');
      }
    };
    let drops: Item[] | undefined, amount: number | undefined, message: string | undefined;
    switch(action.type) {
      case 'click': {
        s.streak=now-s.lastClick < 1000+u('comboTime')*250 ? s.streak+1 : 1;s.lastClick=now;
        const combo=1+Math.min(u('combo')*.1,Math.floor(s.streak/10)*.1);
        const crit=this.random()<u('critical')*.02 || (u('critFrequency')>0 && (s.clicks+1)%(Math.max(2,20-u('critFrequency')) )===0);
        const raw=(1+u('click'))*(1+u('clickBoost')*.1)*combo*(1+Math.min(10,s.streak)*u('rhythm')*.01)*(crit?2+u('critPower'):1)+(s.clickRemainder||0);
        amount=Math.max(1,Math.floor(raw));s.clickRemainder=raw-amount;
        add(amount);s.clicks++;s.xp++;break;
      }
      case 'search':
        search(Math.max(1,Math.floor((1+u('search'))*(1+u('searchBoost')*.1))));s.xp++;break;
      case 'tick': {
        const seconds=Math.max(0,Math.min(60,(now-s.lastTime)/1000));
        const earned=seconds*(passiveRate(s.upgrades)+u('autoMoney')*(1+u('autoPower')));
        s.remainder+=earned;const whole=Math.floor(s.remainder);s.remainder-=whole;
        if(whole) add(whole);
        if(u('autoSearch')) {
          const progress=(s.autoSearchRemainder||0)+seconds*u('autoSearch')*(1+u('autoSpeed'));
          const wholeProgress=Math.floor(progress);s.autoSearchRemainder=progress-wholeProgress;
          if(wholeProgress)search(wholeProgress);
        }
        break;
      }
      case 'buy': {
        if(!Number.isInteger(action.count)||action.count<1||action.count>1000) throw Error('Invalid quantity');
        const c=this.cases.get(action.id), k=this.db.keys.find(k=>k.id===action.id);
        if(action.kind==='case' ? !c || !this.available(s).some(x=>x.id===c.id) : !k) throw Error('Unavailable');
        const discount=action.count>=10?Math.min(.1,u('bulkDiscount')*.01):0;
        const price=Math.max(1,Math.round((action.kind==='case'?casePrice(u('caseDiscount')):keyPrice(u('discount')))*(1-discount)));
        const cost=price*action.count;
        if(s.cents<cost) throw Error('Insufficient balance');
        s.cents-=cost;
        const bag=action.kind==='case'?s.cases:s.keys;bag[action.id]=(bag[action.id]||0)+action.count;
        if(action.kind==='key') s.cents+=Math.floor(cost*u('keyRebate')*.005);
        s.xp+=action.count;break;
      }
      case 'open': {
        const c=this.cases.get(action.id), key=this.keyFor(action.id);
        if(!c||!key||!Number.isInteger(action.count)||action.count<1||action.count>100) throw Error('Invalid opening');
        const n=action.count;
        if((s.cases[c.id]||0)<n) throw Error('Not enough cases');
        const missing=Math.max(0,n-(s.keys[key.id]||0));
        const cost=missing*keyPrice(u('discount'));
        if(missing && (!action.autoKey || s.cents<cost)) throw Error('Not enough keys or money');
        drops=Array.from({length:n},()=>this.generate(c,now));
        s.cents-=cost;s.cases[c.id]-=n;s.keys[key.id]=Math.max(0,(s.keys[key.id]||0)-n);
        drops.forEach(discover);delete s.lastCase;s.opened+=n;s.xp+=50*n;break;
      }
      case 'sell': {
        const i=s.items.findIndex(x=>x.id===action.id);
        if(i<0||s.items[i].locked) throw Error('Item unavailable or locked');
        const item=s.items[i], skin=this.skins.get(item.skinId);
        if(!skin) throw Error('Unknown item');
        amount=Math.floor(value(skin,item)*(1+u('sell')*.02+u('saleBoost')*.01));
        s.items.splice(i,1);add(amount);s.sold++;break;
      }
      case 'lock': {
        const item=s.items.find(x=>x.id===action.id);if(!item)throw Error('Unknown item');item.locked=!item.locked;break;
      }
      case 'upgrade': {
        const def=upgrades.find(x=>x.id===action.id);
        if(!def||!Number.isInteger(action.count)||action.count<1||action.count>100)throw Error('Invalid upgrade');
        const n=Math.min(action.count,def.max-u(def.id));if(n<=0)throw Error('Maximum level');
        let cost=0;for(let i=0;i<n;i++)cost+=upgradeCost(def.base,def.growth,u(def.id)+i);
        if(s.cents<cost)throw Error('Insufficient balance');
        s.cents-=cost;s.upgrades[def.id]=u(def.id)+n;s.xp+=10*n;break;
      }
      case 'settings': s.settings={...action.settings};break;
      case 'claim': {
        const mission=missions.find(m=>m.id===action.id);
        if(!mission||s.claimed.includes(mission.id)||s[mission.stat]<mission.target)throw Error('Reward unavailable');
        s.claimed.push(mission.id);add(mission.reward);break;
      }
      case 'trade': {
        const ids=[...new Set(action.ids)];
        if(ids.length!==10||action.ids.length!==10)throw Error('Select 10 items');
        const items=ids.map(id=>s.items.find(i=>i.id===id));
        if(items.some(i=>!i||i.locked))throw Error('Invalid items');
        const valid=items as Item[];
        if(valid.some(i=>i.stattrak!==valid[0].stattrak))throw Error('Mixed StatTrak');
        const input=this.skins.get(valid[0].skinId)!;
        if(valid.some(i=>this.skins.get(i.skinId)?.color!==input.color))throw Error('Mixed rarity');
        const tier=colors.indexOf(input.color);
        if(tier<0||tier>=3)throw Error('Unsupported rarity');
        const pools=valid.map(item=>{
          const skin=this.skins.get(item.skinId)!;
          return this.db.skins.filter(x=>x.color===colors[tier+1] && x.collections.some(c=>skin.collections.includes(c)) && Object.keys(x.images).length && (!item.stattrak||x.stattrak));
        });
        if(pools.some(p=>!p.length))throw Error('No compatible collection');
        const candidates=pools[Math.floor(this.random()*pools.length)];
        const skin=candidates[Math.floor(this.random()*candidates.length)];
        const normalized=valid.reduce((a,i)=>{const k=this.skins.get(i.skinId)!;return a+(i.float-k.min)/(k.max-k.min||1);},0)/10;
        const item:Item={id:crypto.randomUUID(),skinId:skin.id,float:skin.min+normalized*(skin.max-skin.min),pattern:Math.floor(this.random()*1000),stattrak:valid[0].stattrak,source:'trade',acquired:now,locked:false};
        s.items=s.items.filter(i=>!ids.includes(i.id));discover(item);drops=[item];s.xp+=100;break;
      }
    }
    s.revision++; if(action.type==='tick' || (!old.upgrades.passive && !old.upgrades.autoMoney && !old.upgrades.autoSearch))s.lastTime=now;
    return {state:s,drops,amount,message};
  }
  offline(old:State, now=Date.now()) {
    const s=structuredClone(old), u=(id:string)=>s.upgrades[id]||0;
    const seconds=Math.max(0,Math.min((now-s.lastTime)/1000,(1+u('offlineTime'))*3600));
    const rate=passiveRate(s.upgrades)*(u('offline')*.05)+u('offlineBase');
    const cents=Math.floor(seconds*rate);
    s.cents+=cents;s.earned+=cents;s.lastTime=now;s.revision++;
    const options=this.available(s), count=options.length?Math.floor(seconds/3600*u('offlineSearch')):0;
    for(let i=0;i<count;i++) {
      const c=options[Math.floor(this.random()*options.length)];
      s.cases[c.id]=(s.cases[c.id]||0)+1;s.lastCase=c.id;s.searches++;s.xp+=20;
    }
    return {state:s,cents,seconds,found:count};
  }
}
export const missions: {id:string;name:string;ru:string;stat:'clicks'|'searches'|'opened'|'sold';target:number;reward:number}[] = [
  {id:'firstClick',name:'First steps',ru:'Первые шаги',stat:'clicks',target:10,reward:50},
  {id:'search',name:'Case hunter',ru:'Охотник за кейсами',stat:'searches',target:1,reward:150},
  {id:'open',name:'Unboxing',ru:'Первое открытие',stat:'opened',target:1,reward:200},
  {id:'sell',name:'First sale',ru:'Первая продажа',stat:'sold',target:1,reward:100},
  {id:'click1000',name:'Dedicated operator',ru:'Опытный оператор',stat:'clicks',target:1000,reward:2500}
];
