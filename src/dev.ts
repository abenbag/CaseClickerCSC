import { Game, initial, level } from './core/game.ts';
import './dev.css';
import type { State } from './core/types.ts';
import { upgrades } from './core/balance.ts';

export function installDevTools(game:Game,get:()=>State,save:(s:State)=>Promise<void>) {
  const panel=document.createElement('details');
  panel.className='dev-tools';
  panel.innerHTML=`<summary>Development tools</summary><div class="dev-body">
    <label>Credits (cents)<input id="devMoney" type="number" min="0" value="10000"></label>
    <label>Case<select id="devCase"></select></label>
    <label>Skin<select id="devSkin"></select></label>
    <label>Float<input id="devFloat" type="number" min="0" max="1" step=".00000001" value=".2"></label>
    <label>Pattern<input id="devPattern" type="number" min="0" max="999" value="1"></label>
    <label>Rarity<select id="devRarity"><option value="">Any</option></select></label>
    <label>Level<input id="devLevel" type="number" min="1" max="1000" value="10"></label>
    <label>Time speed<select id="devSpeed"><option>1</option><option>2</option><option>5</option><option>10</option><option>30</option></select></label>
    <label>Quantity<input id="devCount" type="number" min="1" max="100000" value="10"></label>
    <div class="dev-actions">
      <button data-dev="money">Add money</button><button data-dev="case">Add cases</button>
      <button data-dev="key">Add keys</button><button data-dev="skin">Add skin</button>
      <button data-dev="level">Set level</button><button data-dev="unlock">Max upgrades</button>
      <button data-dev="open">Simulate openings</button><button data-dev="inventory">Generate inventory</button>
      <button data-dev="offline">Simulate 1h offline</button><button data-dev="perf">Measure validation</button>
      <button data-dev="reset">Reset dev save</button>
    </div><output id="devOutput"></output></div>`;
  document.body.append(panel);
  const select=(id:string)=>panel.querySelector<HTMLSelectElement>('#'+id)!;
  const number=(id:string)=>Number(panel.querySelector<HTMLInputElement>('#'+id)!.value);
  const output=panel.querySelector<HTMLOutputElement>('output')!;
  for(const c of game.db.containers)select('devCase').add(new Option(c.name,c.id));
  const rarities=[...new Set(game.db.skins.map(s=>s.color))];
  for(const color of rarities)select('devRarity').add(new Option(color,color));
  function skinOptions() {
    const rarity=select('devRarity').value;
    select('devSkin').replaceChildren();
    for(const s of game.db.skins)if(!rarity||s.color===rarity)select('devSkin').add(new Option(s.name,s.id));
  }
  skinOptions();select('devRarity').onchange=skinOptions;
  let running=false;
  panel.addEventListener('click',e=>{
    const action=(e.target as HTMLElement).dataset.dev;if(!action||running)return;
    running=true;
    void (async()=>{
      const s=structuredClone(get()),c=game.cases.get(select('devCase').value)!;
      const count=Math.max(1,Math.min(100000,Math.floor(number('devCount'))||1));
      if(action==='money')s.cents+=Math.max(0,Math.floor(number('devMoney')));
      if(action==='case')s.cases[c.id]=(s.cases[c.id]||0)+count;
      if(action==='key'){const k=game.keyFor(c.id);if(!k)throw Error('No key');s.keys[k.id]=(s.keys[k.id]||0)+count;}
      if(action==='level')s.xp=100*(Math.max(1,Math.min(1000,Math.floor(number('devLevel'))))-1)**2;
      if(action==='unlock')for(const u of upgrades)s.upgrades[u.id]=u.max;
      if(action==='skin') {
        const skin=game.skins.get(select('devSkin').value)!;
        const f=number('devFloat'),pattern=number('devPattern');
        if(!skin||f<skin.min||f>skin.max||!Number.isInteger(pattern)||pattern<0||pattern>999)throw Error('Invalid float or pattern');
        s.items.push({id:crypto.randomUUID(),skinId:skin.id,float:f,pattern,stattrak:false,source:'dev',acquired:Date.now(),locked:false});
        if(!s.discoveries.includes(skin.id))s.discoveries.push(skin.id);
      }
      let generated='';
      if(action==='open'||action==='inventory') {
        const start=performance.now(),n=action==='open'?Math.min(count,100000):count;
        const discovered=new Set(s.discoveries);
        for(let i=0;i<n;i++){const item=game.generate(c,Date.now());s.items.push(item);discovered.add(item.skinId);}
        s.discoveries=[...discovered];if(action==='open')s.opened+=n;
        generated=n+' items in '+Math.round(performance.now()-start)+' ms';
      }
      if(action==='offline'){s.lastTime=Date.now()-3600000;const r=game.offline(s);await save(r.state);output.value='Offline: '+r.cents+' cents, '+r.found+' cases';return;}
      if(action==='perf'){const start=performance.now();JSON.stringify(s);output.value='Serialize: '+Math.round(performance.now()-start)+' ms';return;}
      if(action==='reset'){await save(initial());output.value='Dev save reset';return;}
      await save(s);output.value=generated||'Done · level '+level(s);
    })().catch(err=>{output.value=String(err.message);}).finally(()=>{running=false;});
  });
  window.setInterval(()=>{
    const speed=Number(select('devSpeed').value);
    if(speed<=1||running)return;
    const s=get();if(!s.upgrades.passive&&!s.upgrades.autoMoney&&!s.upgrades.autoSearch)return;
    running=true;
    const now=Date.now(),r=game.apply({...s,lastTime:now-(speed-1)*1000},{type:'tick'},now);
    void save(r.state).finally(()=>{running=false;});
  },1000);
}
