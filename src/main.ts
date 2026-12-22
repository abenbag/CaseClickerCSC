import './style.css';
import { Game, initial, level, missions, wear, imageFor, value } from './core/game.ts';
import { SaveStore, validState } from './core/save.ts';
import { upgrades, upgradeCost, casePrice, keyPrice, passiveRate } from './core/balance.ts';
import type { Action, Database, Item, State } from './core/types.ts';
import { icon, logo } from './ui/icons.ts';
import { translate } from './ui/locale.ts';

const app=document.querySelector<HTMLDivElement>('#app')!;
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const money=(c:number)=>'$'+(c/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const navGroups=[['play',['terminal','inventory','shop']],['progression',['upgrades','collections','trade','missions','achievements']],['system',['profile','stats','settings']]] as const;
type Page=typeof navGroups[number][1][number];
let page:Page='terminal', state:State=initial(), game:Game, store:SaveStore;
let modal='', modalId='', query='', filter='all', sort='newest', limit=48, selected=new Set<string>();
let mobileNav=false, busy=false, toastTimer=0, animationTimer=0, rollTimer=0, pendingRare=false, audioContext:AudioContext|undefined, lastSound=0;
const t=(k:string)=>translate(k,state.settings.language);
const name=(x:{name:string;ru:string})=>state.settings.language==='ru'?x.ru:x.name;
const collectionName=(n:string)=>state.settings.language==='ru'?(game.db.collectionNames?.[n]||n):n;
const img=(src:string|null|undefined,cls='',alt='')=>src?`<img class="${cls}" src="./${esc(src)}" alt="${esc(alt)}" loading="lazy" />`:'';
const btn=(label:string,action:string,id='',cls='button')=>`<button class="${cls}" data-action="${action}" data-id="${esc(id)}">${label}</button>`;
type SoundKind='click'|'search'|'good'|'error'|'buy'|'sell'|'upgrade'|'open'|'roll'|'rare'|'level'|'mission';
function sound(kind:SoundKind='click') {
  if(state.settings.muted || !state.settings.volume || Date.now()-lastSound<45)return;
  lastSound=Date.now();
  try {
    audioContext??=new AudioContext();
    if(audioContext.state==='suspended')void audioContext.resume();
    const o=audioContext.createOscillator(), g=audioContext.createGain(), now=audioContext.currentTime;
    o.type='sine';o.frequency.value={click:520,search:370,good:760,error:170,buy:620,sell:440,upgrade:820,open:300,roll:250,rare:980,level:880,mission:690}[kind];
    g.gain.setValueAtTime(state.settings.volume/100*.16,now);g.gain.exponentialRampToValueAtTime(.001,now+.07);
    o.connect(g);g.connect(audioContext.destination);o.start();o.stop(now+.08);
  } catch { /* Audio is optional. */ }
}
function toast(message:string) {
  const el=document.querySelector<HTMLElement>('#toast');if(!el)return;
  el.textContent=message;el.classList.add('visible');clearTimeout(toastTimer);
  toastTimer=window.setTimeout(()=>el.classList.remove('visible'),2600);
}
function nav() {
  return navGroups.map(([group,links])=>`<div class="nav-group"><div class="nav-label">${t(group)}</div>${links.map(p=>
    `<button class="nav-item ${page===p?'active':''}" data-action="navigate" data-id="${p}" ${page===p?'aria-current="page"':''}>${icon(p==='achievements'?'trophy':p)}<span>${t(p)}</span>${page===p?'<i></i>':''}</button>`).join('')}</div>`).join('');
}
function shell() {
  app.innerHTML=`<div class="layout">
    <aside class="sidebar ${mobileNav?'show':''}">
      <div class="brand"><div class="brand-mark">${logo}</div><div><strong>CASE CLICKER</strong><small>REBORN <b> / </b> 0.1</small></div></div>
      <nav>${nav()}</nav>
      <div class="sidebar-foot"><span class="status-dot"></span>${t('saveStatus')}<span class="version">v0.1.0</span></div>
    </aside>
    <div class="workspace">
      <header class="topbar">
        ${btn(icon('menu'),'menu','','menu-button')}
        <div class="operator"><div class="avatar">${icon(state.settings.avatar||'profile',22)}</div><div><strong>${esc(state.settings.nickname||t('operator'))}</strong><small id="rank"></small></div></div>
        <div class="top-stats"><div class="top-stat balance"><span class="stat-icon">${icon('coin',21)}</span><div><small>${t('balance')}</small><strong id="balance"></strong></div></div>
        <div class="top-stat level"><span class="level-badge" id="levelBadge"></span><div><small>${t('level')}</small><strong id="levelText"></strong></div></div>
        ${btn(icon('settings',21),'navigate','settings','icon-button top-settings')}</div>
      </header>
      <main id="main"></main>
    </div>
    <div id="modalRoot"></div><div id="toast" role="status"></div>
  </div>`;
  renderPage();
}
function updateHeader() {
  const set=(id:string,v:string)=>{const e=document.getElementById(id);if(e)e.textContent=v;};
  set('balance',money(state.cents));set('levelText',String(level(state)));set('levelBadge',String(level(state)));
  set('rank',level(state)<5?t('rank'):state.settings.language==='ru'?'Оператор':'Operator');
  set('clickValue',money(clickEstimate()));set('passiveValue',money(passiveRate(state.upgrades))+'/s');
  set('searchPercent',state.search+'%');
  const fill=document.getElementById('searchFill');if(fill)fill.style.width=state.search+'%';
  set('foundCount',String(state.searches));set('ownedCount',String(state.items.length));
  set('levelProgressText',state.xp+' XP');
}
function clickEstimate() {return Math.floor((1+(state.upgrades.click||0))*(1+(state.upgrades.clickBoost||0)*.1));}
function heading(title:string,sub:string,eyebrow=t('terminalCode')) {
  return `<div class="page-heading"><div class="eyebrow"><span class="accent-line"></span>${esc(eyebrow)}</div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>`;
}
function terminal() {
  const c=game.available(state)[0];
  const recent=state.items.at(-1);
  const skin=recent?game.skins.get(recent.skinId):undefined;
  const found=state.lastCase?game.cases.get(state.lastCase):undefined;
  return heading(t('terminal'),t('terminalSub'))+
  `<section class="hero">
    <div class="hero-grid"></div><div class="hero-rings"></div>
    <div class="hero-art">${img(c?.image,'case-art','')}`+
    `<div class="art-caption"><span class="tiny-square"></span>${esc(c?.name??'')}</div></div>
    <div class="hero-content"><div class="section-tag"><span class="tag-square"></span>${t('searchLabel')} <span class="tag-separator">/</span> 01</div>
    <h2>${t('searchTitle')}</h2><p>${t('searchSub')}</p>
    <div class="progress-label"><span>${t('progress')}</span><strong id="searchPercent"></strong></div>
    <div class="progress-track"><div id="searchFill"></div></div>
    ${btn(icon('search',18)+t('searchBtn'),'search','','button primary search-button')}
    <span class="key-hint">+ ${1+(state.upgrades.search||0)}% ${t('perClick')}</span></div>
  </section>
  <div class="dashboard-grid">
    <section class="panel generator"><div class="panel-icon orange">${icon('bolt',23)}</div>
      <div class="panel-title"><div class="mini-label">02 / ${t('play')}</div><h2>${t('moneyTitle')}</h2></div>
      <p>${t('moneySub')}</p>
      <div class="metrics"><div><small>${t('income')}</small><strong id="clickValue"></strong></div><div><small>${t('passive')}</small><strong id="passiveValue"></strong></div></div>
      <div class="earn-wrap">${btn(icon('bolt',18)+t('earn'),'click','','button secondary earn-button')}<span id="floatNumber"></span></div>
    </section>
    <section class="panel activity"><div class="panel-icon blue">${icon('inventory',23)}</div>
      <div class="panel-title"><div class="mini-label">03 / ${t('inventory')}</div><h2>${t('recent')}</h2></div>
      <p>${t('recentSub')}</p>
      <div class="activity-body">${found?`<div class="recent-item">${img(found.image,'recent-img')}<div><strong>${esc(name(found))}</strong><small>${t('cases')} · ×${state.cases[found.id]||0}</small></div></div>`:skin&&recent?`<div class="recent-item">${img(imageFor(skin,recent.float),'recent-img')}<div><strong>${esc(name(skin))}</strong><small>${t(wear(recent.float))}</small></div></div>`:
      `<div class="empty-state"><div class="empty-icon">${icon('inventory',24)}</div><div><strong>${t('empty')}</strong><small>${t('emptySub')}</small></div></div>`}</div>
      ${btn(t('viewInventory')+icon('chevron',16),'navigate','inventory','text-button')}
    </section>
  </div>
  <div class="bottom-strip"><span><span class="status-dot"></span>${t('saveStatus')}</span><span>${t('searches')} <b id="foundCount"></b></span><span>${t('items')} <b id="ownedCount"></b></span></div>`;
}
function toolbar(filters:string[]) {
  return `<div class="toolbar"><label class="search-field">${icon('search',18)}<input id="query" placeholder="${t('search')}" value="${esc(query)}" /></label>
    <select id="filter" aria-label="${t('all')}">${['all',...filters].map(f=>`<option value="${f}" ${filter===f?'selected':''}>${t(f)}</option>`).join('')}</select>
    <select id="sort" aria-label="${t('sort')}">${['newest','name','value','float','rarity'].map(f=>`<option value="${f}" ${sort===f?'selected':''}>${t(f)}</option>`).join('')}</select></div>`;
}
function itemCard(i:Item,trade=false) {
  const s=game.skins.get(i.skinId);if(!s)return '';
  return `<article class="item-card" style="--rarity:${esc(s.color)}">
    <button class="item-picture" data-action="${trade?'selectTrade':'inspect'}" data-id="${esc(i.id)}">${img(imageFor(s,i.float))}</button>
    <div class="item-info"><small>${esc(t(s.rarity))} ${i.stattrak?' · StatTrak':''} ${i.locked?' · '+icon('lock',13):''}</small>
    <strong>${esc(name(s))}</strong><span>${t(wear(i.float))} · ${money(value(s,i))}</span>
    ${trade?btn(selected.has(i.id)?t('selected'):t('trade'),'selectTrade',i.id,'button compact'):
    btn(t('inspect'),'inspect',i.id,'button compact')}</div></article>`;
}
function stackCard(kind:'case'|'key',id:string,n:number) {
  const obj=kind==='case'?game.cases.get(id):game.db.keys.find(k=>k.id===id);if(!obj)return '';
  return `<article class="item-card"><button class="item-picture" data-action="${kind==='case'?'case':'keyInfo'}" data-id="${esc(id)}">${img(obj.image)}</button>
    <div class="item-info"><small>${t(kind==='case'?'cases':'keys')} · ×${n}</small><strong>${esc(name(obj))}</strong>
    ${btn(t(kind==='case'?'open':'inspect'),kind==='case'?'case':'keyInfo',id,'button compact')}</div></article>`;
}
function listContent() {
  let entries:{html:()=>string;search:string;kind:string;order:number;name:string;val:number;float:number;rarity:string}[]=[];
  if(page==='inventory'||page==='trade') {
    if(page==='inventory') {
      for(const [id,n] of Object.entries(state.cases))if(n) {const c=game.cases.get(id);if(c)entries.push({html:()=>stackCard('case',id,n),search:name(c),kind:'cases',order:0,name:name(c),val:casePrice(0),float:0,rarity:''});}
      for(const [id,n] of Object.entries(state.keys))if(n) {const c=game.db.keys.find(k=>k.id===id);if(c)entries.push({html:()=>stackCard('key',id,n),search:name(c),kind:'keys',order:0,name:name(c),val:keyPrice(0),float:0,rarity:''});}
    }
    for(const i of state.items) {
      const s=game.skins.get(i.skinId);if(!s)continue;
      entries.push({html:()=>itemCard(i,page==='trade'),search:name(s),kind:'items',order:i.acquired,name:name(s),val:value(s,i),float:i.float,rarity:s.color});
    }
  } else if(page==='shop') {
    for(const c of game.available(state))entries.push({html:()=>`<article class="item-card"><button class="item-picture" data-action="case" data-id="${c.id}">${img(c.image)}</button><div class="item-info"><small>${t('cases')}</small><strong>${esc(name(c))}</strong><span>${money(casePrice(state.upgrades.caseDiscount||0))}</span>${btn(t('buy'),'buyCase',c.id,'button compact')}</div></article>`,search:name(c),kind:'cases',order:0,name:name(c),val:casePrice(0),float:0,rarity:''});
    const keys=game.db.keys.filter(k=>game.available(state).some(c=>k.crates.includes(c.id)));
    for(const k of keys)entries.push({html:()=>`<article class="item-card"><div class="item-picture">${img(k.image)}</div><div class="item-info"><small>${t('keys')}</small><strong>${esc(name(k))}</strong><span>${money(keyPrice(state.upgrades.discount||0))}</span>${btn(t('buy'),'buyKey',k.id,'button compact')}</div></article>`,search:name(k),kind:'keys',order:0,name:name(k),val:keyPrice(0),float:0,rarity:''});
  }
  entries=entries.filter(e=>(filter==='all'||filter===e.kind)&&e.search.toLowerCase().includes(query.toLowerCase()));
  entries.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='value'?b.val-a.val:sort==='float'?a.float-b.float:sort==='rarity'?b.rarity.localeCompare(a.rarity):b.order-a.order);
  return entries.length?`<div class="cards">${entries.slice(0,limit).map(e=>e.html()).join('')}</div>${entries.length>limit?btn(t('next'),'more','','button secondary'):''}`:`<div class="blank">${icon('inventory',28)}<p>${t('emptyList')}</p></div>`;
}
function listPage() {
  const filters=page==='inventory'?['cases','keys','items']:page==='shop'?['cases','keys']:[];
  return heading(t(page),page==='trade'?t('selectTrade'):t('priceNote'))+
    (page==='trade'?`<div class="trade-bar"><span>${t('selected')} · <b id="tradeCount">${selected.size}/10</b></span>${btn(t('execute'),'executeTrade','','button primary')}</div>`:'')+
    toolbar(filters)+`<div id="listContent">${listContent()}</div>`;
}
function upgradePage() {
  return heading(t('upgrades'),t('priceNote'))+`<div class="upgrade-grid">${upgrades.map(d=>{
    const n=state.upgrades[d.id]||0, cost=upgradeCost(d.base,d.growth,n);
    return `<article class="upgrade-card"><div class="upgrade-top"><span class="mini-label">${esc(t(d.group==='Search'?'searchGroup':d.group==='Offline'?'offlineGroup':d.group==='Income'?'incomeGroup':d.group.toLowerCase()))}</span><span class="level-pill">${n} / ${d.max}</span></div>
      <h3>${esc(name(d))}</h3><div class="upgrade-track"><i style="width:${n/d.max*100}%"></i></div>
      <div class="upgrade-bottom"><strong>${n===d.max?t('max'):money(cost)}</strong>${btn(t('buyUpgrade'),'upgrade',d.id,'button compact')}</div></article>`;
  }).join('')}</div>`;
}
function collectionPage() {
  const groups=new Map<string,string[]>();
  for(const s of game.db.skins)for(const c of s.collections){const a=groups.get(c)??[];a.push(s.id);groups.set(c,a);}
  return heading(t('collections'),t('discovered'))+`<div class="upgrade-grid">${[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([c,ids])=>{
    const n=ids.filter(id=>state.discoveries.includes(id)).length;
    return `<article class="upgrade-card"><span class="mini-label">${t('collection')}</span><h3>${esc(collectionName(c))}</h3>
    <div class="upgrade-track"><i style="width:${100*n/ids.length}%"></i></div><div class="upgrade-bottom"><strong>${n} / ${ids.length}</strong>${btn(t('inspect'),'collection',c,'button compact')}</div></article>`;
  }).join('')}</div>`;
}
function missionPage(achievements=false) {
  if(achievements) {
    const milestones=[['clicks',100],['clicks',1000],['searches',10],['opened',10],['sold',10]] as const;
    return heading(t('achievements'),t('progress'))+`<div class="upgrade-grid">${milestones.map(([stat,target])=>{
      const done=state[stat]>=target;
      return `<article class="upgrade-card"><div class="upgrade-top"><span class="mini-label">${t(stat)}</span>${icon('trophy',18)}</div>
        <h3>${target} · ${t(stat)}</h3><div class="upgrade-track"><i style="width:${Math.min(100,state[stat]/target*100)}%"></i></div>
        <span class="level-pill">${done?t('unlocked'):t('locked')}</span></article>`;
    }).join('')}</div>`;
  }
  return heading(t(achievements?'achievements':'missions'),t('progress'))+`<div class="upgrade-grid">${missions.map(m=>{
    const n=state[m.stat], claimed=state.claimed.includes(m.id);
    return `<article class="upgrade-card"><span class="mini-label">${t(m.stat)}</span><h3>${esc(name(m))}</h3>
      <div class="upgrade-track"><i style="width:${Math.min(100,n/m.target*100)}%"></i></div>
      <div class="upgrade-bottom"><strong>${Math.min(n,m.target)} / ${m.target}</strong>
      <button class="button compact" data-action="claim" data-id="${m.id}" ${claimed||n<m.target?'disabled':''}>${claimed?t('claimed'):t('claim')} · ${money(m.reward)}</button></div></article>`;
  }).join('')}</div>`;
}
function statsPage() {
  const keys=page==='profile'?['level','xp','earned','clicks']:['clicks','searches','opened','sold','earned','xp'];
  return heading(t(page),t('operator'))+
    (page==='profile'?`<div class="settings-panel profile-settings">
      <label class="setting-row"><span>${t('nickname')}</span><input id="nickname" maxlength="24" value="${esc(state.settings.nickname||'')}" placeholder="${t('operator')}" /></label>
      <label class="setting-row"><span>${t('avatar')}</span><select id="avatar">${['profile','target','bolt','inventory'].map(k=>`<option value="${k}" ${(state.settings.avatar||'profile')===k?'selected':''}>${t(k)}</option>`).join('')}</select></label>
    </div>`:'')+
    `<div class="upgrade-grid">${keys.map(k=>`<article class="upgrade-card"><span class="mini-label">${t(k)}</span><h2>${k==='level'?level(state):k==='earned'?money(state.earned):state[k as 'clicks']}</h2></article>`).join('')}</div>`;
}
function settingsPage() {
  const s=state.settings;
  return heading(t('settings'),t('saveStatus'))+`<div class="settings-panel">
    <label class="setting-row"><span>${t('language')}</span><select id="language"><option value="en" ${s.language==='en'?'selected':''}>English</option><option value="ru" ${s.language==='ru'?'selected':''}>Русский</option></select></label>
    <label class="setting-row"><span>${t('volume')}</span><input id="volume" type="range" min="0" max="100" value="${s.volume}" /></label>
    ${(['muted','instant','animations','numbers'] as const).map(k=>`<label class="setting-row"><span>${t(k==='muted'?'mute':k)}</span><input type="checkbox" id="setting-${k}" ${s[k]?'checked':''}/></label>`).join('')}
    <label class="setting-row"><span>${t('speed')}</span><select id="speed">${[.5,1,1.5,2,3].map(n=>`<option value="${n}" ${s.speed===n?'selected':''}>${n}×</option>`).join('')}</select></label>
    <div class="settings-actions">${btn(t('fullscreen'),'fullscreen','','button secondary')}${btn(t('export'),'export','','button secondary')}${btn(t('import'),'import','','button secondary')}${btn(t('reset'),'reset','','button danger')}<input type="file" id="importFile" accept=".json,application/json" hidden /></div>
  </div>`;
}
function renderPage() {
  const main=document.getElementById('main');if(!main)return;
  main.innerHTML=page==='terminal'?terminal():['inventory','shop','trade'].includes(page)?listPage():
    page==='upgrades'?upgradePage():page==='collections'?collectionPage():
    page==='missions'||page==='achievements'?missionPage(page==='achievements'):
    page==='settings'?settingsPage():statsPage();
  updateHeader();
}
function refreshList() {
  const el=document.getElementById('listContent');if(el)el.innerHTML=listContent();
  const n=document.getElementById('tradeCount');if(n)n.textContent=selected.size+'/10';
}
function showModal(title:string,body:string) {
  document.getElementById('modalRoot')!.innerHTML=`<div class="overlay" data-action="overlay"><section class="dialog" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="dialog-head"><h2>${esc(title)}</h2>${btn(icon('close'),'close','','icon-button')}</div><div class="dialog-body">${body}</div></section></div>`;
  document.querySelector<HTMLElement>('.dialog button')?.focus();
}
function closeModal() {modal='';modalId='';document.getElementById('modalRoot')!.innerHTML='';clearTimeout(animationTimer);clearInterval(rollTimer);}
function caseModal(id:string) {
  const c=game.cases.get(id);if(!c)return;
  modal='case';modalId=id;
  const k=game.keyFor(id);
  const contents=[...new Set([...c.contains,...c.rare])].map(i=>game.skins.get(i)).filter(s=>s&&Object.keys(s.images).length);
  showModal(name(c),`<div class="case-detail">${img(c.image,'detail-img')}<div><p>${t('owned')} · ${state.cases[id]||0}</p>
    <p>${t('requiredKey')} · ${esc(k?name(k):'—')} · ${money(keyPrice(state.upgrades.discount||0))}</p>
    <label>${t('quantity')} <select id="openCount">${[1,2,3,5,10,25,100].map(n=>`<option>${n}</option>`).join('')}</select></label>
    <label class="check-line"><input id="autoKey" type="checkbox" checked />${t('autoKey')}</label>
    <div class="dialog-actions">${btn(t('open'),'openCase',id,'button primary')}${btn(t('buy'),'buyCase',id,'button secondary')}</div></div></div>
    <h3>${t('contents')} · ${contents.length}</h3><div class="content-grid">${contents.slice(0,150).map(s=>`<div class="content-item" style="--rarity:${esc(s!.color)}">${img(imageFor(s!))}<small>${esc(name(s!))}</small></div>`).join('')}</div>`);
}
function inspect(id:string) {
  const i=state.items.find(x=>x.id===id), s=i&&game.skins.get(i.skinId);if(!i||!s)return;
  modal='inspect';modalId=id;
  const source=game.cases.get(i.source);
  showModal(name(s),`<div class="inspect-art" style="--rarity:${esc(s.color)}">${img(imageFor(s,i.float),'detail-img')}</div>
    <div class="detail-grid">${[[t('rarity'),t(s.rarity)],[t('value'),money(value(s,i))],[t('float'),i.float.toFixed(8)],
      [t('range'),s.min+' – '+s.max],[t('pattern'),i.pattern],[t('paint'),s.paint],['StatTrak',i.stattrak?t('yes'):t('no')],
      [t('collection'),s.collections.map(collectionName).join(', ')||'—'],[t('source'),source?name(source):i.source],[t('acquired'),new Date(i.acquired).toLocaleString(state.settings.language)]].map(([k,v])=>`<div><small>${esc(k)}</small><strong>${esc(v)}</strong></div>`).join('')}</div>
    <div class="float-track"><i style="left:${i.float*100}%"></i></div><div class="dialog-actions">
    ${btn(t(i.locked?'unlock':'lock'),'lock',id,'button secondary')}
    <button class="button primary" data-action="sell" data-id="${esc(id)}" ${i.locked?'disabled':''}>${t('sell')}</button></div>`);
}
function buyModal(kind:'case'|'key',id:string) {
  const obj=kind==='case'?game.cases.get(id):game.db.keys.find(k=>k.id===id);if(!obj)return;
  modal=kind;modalId=id;
  const price=kind==='case'?casePrice(state.upgrades.caseDiscount||0):keyPrice(state.upgrades.discount||0);
  showModal(name(obj),`<div class="inspect-art">${img(obj.image,'detail-img')}</div>
    <p>${money(price)} / 1</p><label>${t('quantity')} <input id="buyCount" type="number" min="1" max="1000" value="1" /></label>
    <div class="dialog-actions">${btn(t('buy'),'confirmBuy',id,'button primary')}</div>`);
}
function resultModal(drops:Item[]) {
  modal='result';
  const i=drops[0],s=game.skins.get(i.skinId)!;
  pendingRare=s.color==='#e4ae39'||s.category==='Knives'||s.category==='Gloves';
  const container=game.cases.get(i.source);
  const cards=drops.map(d=>{const k=game.skins.get(d.skinId)!;return `<div class="content-item" style="--rarity:${esc(k.color)}">${img(imageFor(k,d.float))}<small>${esc(name(k))}</small></div>`;}).join('');
  const animate=!state.settings.instant && state.settings.animations && drops.length===1 && !!container;
  const strip=animate?`<div class="roulette"><div class="roulette-marker"></div><div class="roulette-strip" style="animation-duration:${3/state.settings.speed}s">
    ${Array.from({length:18},(_,j)=>{const item=j===15?i:game.generate(container!,Date.now());const k=game.skins.get(item.skinId)!;return `<div style="--rarity:${esc(k.color)}">${img(imageFor(k,item.float))}</div>`;}).join('')}</div></div>
    ${btn(t('skip'),'skip','','button secondary')}`:'';
  showModal(t('result'),`<div id="animationArea">${strip}</div><div id="resultArea" ${animate?'hidden':''}>
    <div class="content-grid">${cards}</div><div class="dialog-actions">${btn(t('keep'),'close','','button primary')}${drops.length===1?btn(t('inspect'),'inspect',i.id,'button secondary'):''}</div></div>`);
  if(animate) {
    const stripEl=document.querySelector<HTMLElement>('.roulette-strip')!;
    const width=document.querySelector<HTMLElement>('.roulette')!.clientWidth;
    stripEl.style.setProperty('--end',width/2-1550+'px');
    rollTimer=window.setInterval(()=>sound('roll'),180/state.settings.speed);
    animationTimer=window.setTimeout(revealResult,3000/state.settings.speed);
  } else sound(s.color==='#e4ae39'?'rare':'good');
}
function revealResult() {
  document.getElementById('animationArea')?.remove();
  const area=document.getElementById('resultArea');if(area)area.hidden=false;
  clearTimeout(animationTimer);clearInterval(rollTimer);sound(pendingRare?'rare':'good');
}
async function dispatch(action:Action) {
  const oldLevel=level(state);
  const result=await store.update(action);
  if(result.state.revision>=state.revision || action.type==='settings') state=result.state;
  if(level(state)>oldLevel)sound('level');
  updateHeader();return result;
}
function saveFile() {
  const blob=new Blob([JSON.stringify(state)],{type:'application/json'});
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url;a.download='case-clicker-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function handleAction(action:string,id:string) {
  if(action==='navigate') {
    if(!navGroups.some(([,links])=>(links as readonly string[]).includes(id)))return;
    page=id as Page;query='';filter='all';sort='newest';limit=48;selected.clear();mobileNav=false;closeModal();shell();window.scrollTo(0,0);return;
  }
  if(action==='menu'){mobileNav=!mobileNav;document.querySelector('.sidebar')?.classList.toggle('show',mobileNav);return;}
  if(action==='close'||action==='skip'&&modal!=='result'){closeModal();return;}
  if(action==='skip'){revealResult();return;}
  if(action==='click') {
    const r=await dispatch({type:'click'});sound();
    const f=document.getElementById('floatNumber');
    if(f&&state.settings.numbers&&state.settings.animations){f.textContent='+'+money(r.amount||1);f.classList.remove('pop');void f.offsetWidth;f.classList.add('pop');}
    return;
  }
  if(action==='search') {
    const before=state.searches;await dispatch({type:'search'});sound('search');
    if(state.searches>before){toast(t('searches')+' +'+(state.searches-before));sound('good');renderPage();}
    return;
  }
  if(action==='case'){caseModal(id);return;}
  if(action==='keyInfo') {
    const k=game.db.keys.find(k=>k.id===id);if(k){modal='key';showModal(name(k),`<div class="inspect-art">${img(k.image,'detail-img')}</div><p>${t('owned')} · ${state.keys[id]||0}</p>`);}return;
  }
  if(action==='buyCase'||action==='buyKey'){buyModal(action==='buyCase'?'case':'key',id);return;}
  if(action==='confirmBuy') {
    const count=Number(document.querySelector<HTMLInputElement>('#buyCount')?.value);
    await dispatch({type:'buy',kind:modal==='case'?'case':'key',id,count});
    closeModal();renderPage();sound('buy');return;
  }
  if(action==='openCase') {
    if(busy)return;busy=true;
    try {
      const count=Number(document.querySelector<HTMLSelectElement>('#openCount')?.value||1);
      const autoKey=!!document.querySelector<HTMLInputElement>('#autoKey')?.checked;
      const r=await dispatch({type:'open',id,count,autoKey});
      renderPage();sound('open');if(r.drops)resultModal(r.drops);
    } finally {busy=false;}return;
  }
  if(action==='inspect'){inspect(id);return;}
  if(action==='lock'){await dispatch({type:'lock',id});renderPage();inspect(id);sound();return;}
  if(action==='sell') {
    modal='sell';modalId=id;showModal(t('confirmSell'),`<div class="dialog-actions">${btn(t('cancel'),'inspect',id,'button secondary')}${btn(t('sell'),'confirmSell',id,'button primary')}</div>`);return;
  }
  if(action==='confirmSell'){await dispatch({type:'sell',id});closeModal();renderPage();sound('sell');return;}
  if(action==='upgrade') {
    const d=upgrades.find(x=>x.id===id);if(!d)return;
    const n=state.upgrades[id]||0, remaining=d.max-n;
    modal='upgrade';modalId=id;
    showModal(name(d),`<p>${n} / ${d.max}</p><label>${t('quantity')} <select id="upgradeCount">
      ${[...new Set([1,10,100,remaining])].filter(x=>x>0&&x<=remaining).map(x=>`<option value="${x}">${x===remaining?t('max')+' · ':''}${x}</option>`).join('')}</select></label>
      <p id="upgradeTotal"></p><div class="dialog-actions">${btn(t('buy'),'confirmUpgrade',id,'button primary')}</div>`);
    updateUpgradeTotal();return;
  }
  if(action==='confirmUpgrade') {
    const count=Number(document.querySelector<HTMLSelectElement>('#upgradeCount')?.value);
    await dispatch({type:'upgrade',id,count});closeModal();renderPage();sound('upgrade');return;
  }
  if(action==='claim'){await dispatch({type:'claim',id});renderPage();sound('mission');return;}
  if(action==='more'){limit+=48;refreshList();return;}
  if(action==='selectTrade') {
    const i=state.items.find(x=>x.id===id);if(!i||i.locked)throw Error('Item locked');
    if(selected.has(id))selected.delete(id);else if(selected.size<10)selected.add(id);
    refreshList();return;
  }
  if(action==='executeTrade') {
    const r=await dispatch({type:'trade',ids:[...selected]});selected.clear();renderPage();if(r.drops)resultModal(r.drops);return;
  }
  if(action==='collection') {
    modal='collection';const skins=game.db.skins.filter(s=>s.collections.includes(id));
    showModal(collectionName(id),`<div class="content-grid">${skins.map(s=>`<div class="content-item ${state.discoveries.includes(s.id)?'':'undiscovered'}" style="--rarity:${esc(s.color)}">${img(imageFor(s))}<small>${esc(name(s))}</small></div>`).join('')}</div>`);return;
  }
  if(action==='fullscreen'){if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();return;}
  if(action==='export'){saveFile();return;}
  if(action==='import'){document.querySelector<HTMLInputElement>('#importFile')?.click();return;}
  if(action==='reset') {
    modal='reset';showModal(t('reset'),`<p>${t('confirmReset')}</p><div class="dialog-actions">${btn(t('cancel'),'close','','button secondary')}${btn(t('reset'),'resetStep','','button danger')}</div>`);return;
  }
  if(action==='resetStep') {
    showModal(t('confirmReset'),`<div class="dialog-actions">${btn(t('cancel'),'close','','button secondary')}${btn(t('resetAgain'),'resetConfirm','','button danger')}</div>`);return;
  }
  if(action==='resetConfirm') {
    const r=await store.replace(initial());state=r.state;closeModal();shell();toast(t('resetDone'));return;
  }
  if(action==='importConfirm' && pendingImport) {
    const r=await store.replace(pendingImport);state=r.state;pendingImport=undefined;closeModal();shell();return;
  }
}
let pendingImport:State|undefined;
function updateUpgradeTotal() {
  const d=upgrades.find(x=>x.id===modalId),el=document.getElementById('upgradeTotal');
  if(!d||!el)return;
  const count=Number(document.querySelector<HTMLSelectElement>('#upgradeCount')?.value||1);
  let cost=0;for(let i=0;i<count;i++)cost+=upgradeCost(d.base,d.growth,(state.upgrades[d.id]||0)+i);
  el.textContent=money(cost);
}
document.addEventListener('click',e=>{
  const target=(e.target as Element).closest<HTMLElement>('[data-action]');if(!target)return;
  if(target.dataset.action==='overlay' && e.target!==target)return;
  const action=target.dataset.action!;
  if(action==='overlay'){closeModal();return;}
  void handleAction(action,target.dataset.id||'').catch(err=>{toast(err instanceof Error?err.message:String(err));sound('error');});
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeModal();mobileNav=false;document.querySelector('.sidebar')?.classList.remove('show');}});
document.addEventListener('input',e=>{
  const el=e.target as HTMLInputElement;
  if(el.id==='query'){query=el.value;limit=48;refreshList();}
});
document.addEventListener('change',e=>{
  const el=e.target as HTMLInputElement;
  if(el.id==='upgradeCount'){updateUpgradeTotal();return;}
  if(el.id==='nickname'||el.id==='avatar') {
    const settings={...state.settings};
    if(el.id==='nickname')settings.nickname=el.value.trim().slice(0,24);
    else settings.avatar=el.value as NonNullable<typeof settings.avatar>;
    void dispatch({type:'settings',settings}).then(()=>shell()).catch(err=>toast(err.message));return;
  }
  if(el.id==='filter'||el.id==='sort') {
    if(el.id==='filter')filter=el.value;else sort=el.value;
    limit=48;refreshList();return;
  }
  if(el.id==='importFile') {
    const file=el.files?.[0];if(!file)return;
    void file.text().then(text=>{
      const data:unknown=JSON.parse(text);if(!validState(data,game))throw Error('Invalid save');
      pendingImport=data;modal='import';showModal(t('import'),`<p>${t('confirmReset')}</p><div class="dialog-actions">${btn(t('cancel'),'close','','button secondary')}${btn(t('import'),'importConfirm','','button primary')}</div>`);
    }).catch(err=>toast(err.message));el.value='';return;
  }
  if(['language','volume','speed','setting-muted','setting-instant','setting-animations','setting-numbers'].includes(el.id)) {
    const settings={...state.settings};
    if(el.id==='language')settings.language=el.value==='ru'?'ru':'en';
    else if(el.id==='volume')settings.volume=Number(el.value);
    else if(el.id==='speed')settings.speed=Number(el.value);
    else if(el.id==='setting-muted')settings.muted=el.checked;
    else if(el.id==='setting-instant')settings.instant=el.checked;
    else if(el.id==='setting-animations')settings.animations=el.checked;
    else settings.numbers=el.checked;
    void dispatch({type:'settings',settings}).then(()=>{shell();}).catch(err=>toast(err.message));
  }
});
async function start() {
  const response=await fetch('./data/game.json');
  if(!response.ok)throw Error('Could not load game data');
  game=new Game(await response.json() as Database);
  const dev=import.meta.env.DEV && new URLSearchParams(location.search).get('dev')==='1';
  store=await SaveStore.open(game,dev?'case-clicker-dev':'case-clicker-reborn');
  const resumed=await store.resume();state=resumed.state;
  store.onChange=s=>{if(s.revision>state.revision){state=s;renderPage();}};
  shell();
  if(dev) {
    const {installDevTools}=await import('./dev.ts');
    installDevTools(game,()=>state,async next=>{
      const r=await store.replace(next);state=r.state;renderPage();
    });
  }
  if(resumed.amount||resumed.found) {
    modal='offline';showModal(t('offline'),`<div class="detail-grid">
      <div><small>${t('balance')}</small><strong>${money(resumed.amount||0)}</strong></div>
      <div><small>${t('searches')}</small><strong>${resumed.found||0}</strong></div>
      <div><small>${t('clock')}</small><strong>${Math.floor((resumed.seconds||0)/60)} min</strong></div></div>
      ${btn(t('keep'),'close','','button primary')}`);
  }
  window.setInterval(()=>{
    if(!state.upgrades.passive&&!state.upgrades.autoMoney&&!state.upgrades.autoSearch)return;
    const before=state.searches;
    void dispatch({type:'tick'}).then(()=>{if(state.searches!==before){if(page==='terminal')toast(t('searches')+' +'+(state.searches-before));}}).catch(err=>toast(err.message));
  },1000);
}
void start().catch(err=>{app.innerHTML=`<div class="blank"><h1>Case Clicker</h1><p>${esc(err.message)}</p></div>`;});
if(import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load',()=>{void navigator.serviceWorker.register('./sw.js').catch(()=>{});});
}
