import { Game, initial } from './game.ts';
import type { Action, Item, Result, State } from './types.ts';
import { upgrades } from './balance.ts';

export function validState(x: unknown, game: Game): x is State {
  if(!x || typeof x!=='object') return false;
  const s=x as State;
  const integer=(n:unknown)=>typeof n==='number' && Number.isSafeInteger(n) && n>=0;
  if(s.version!==1 || ![s.revision,s.cents,s.search,s.xp,s.clicks,s.searches,s.opened,s.sold,s.earned,s.lastTime,s.streak,s.lastClick].every(integer) || s.search>=100) return false;
  if(!Number.isFinite(s.remainder)||s.remainder<0||s.remainder>=1) return false;
  if(s.autoSearchRemainder!==undefined && (!Number.isFinite(s.autoSearchRemainder)||s.autoSearchRemainder<0||s.autoSearchRemainder>=1)) return false;
  if(s.clickRemainder!==undefined && (!Number.isFinite(s.clickRemainder)||s.clickRemainder<0||s.clickRemainder>=1)) return false;
  if(s.lastCase!==undefined && !game.cases.has(s.lastCase)) return false;
  if(!s.cases||!s.keys||!s.upgrades||!s.settings) return false;
  if(!Object.entries(s.cases).every(([id,n])=>game.cases.has(id)&&integer(n))) return false;
  if(!Object.entries(s.keys).every(([id,n])=>game.db.keys.some(k=>k.id===id)&&integer(n))) return false;
  if(!Object.entries(s.upgrades).every(([id,n])=>{const d=upgrades.find(u=>u.id===id);return d && integer(n) && n<=d.max;})) return false;
  if(!Array.isArray(s.items)||!s.items.every(i=>i && typeof i.id==='string' && game.skins.has(i.skinId) && Number.isFinite(i.float) && i.float>=game.skins.get(i.skinId)!.min && i.float<=game.skins.get(i.skinId)!.max && integer(i.pattern) && i.pattern<1000 && typeof i.stattrak==='boolean' && (!i.stattrak||game.skins.get(i.skinId)!.stattrak) && typeof i.locked==='boolean' && integer(i.acquired) && typeof i.source==='string')) return false;
  if(new Set(s.items.map(i=>i.id)).size!==s.items.length) return false;
  if(!Array.isArray(s.discoveries)||!s.discoveries.every(id=>game.skins.has(id))||!Array.isArray(s.claimed)||!s.claimed.every(id=>typeof id==='string')) return false;
  const p=s.settings;
  if(p.nickname!==undefined && (typeof p.nickname!=='string'||p.nickname.length>24)) return false;
  if(p.avatar!==undefined && !['profile','target','bolt','inventory'].includes(p.avatar)) return false;
  return ['en','ru'].includes(p.language) && typeof p.muted==='boolean' && typeof p.instant==='boolean' && typeof p.animations==='boolean' && typeof p.numbers==='boolean' && Number.isFinite(p.volume) && p.volume>=0 && p.volume<=100 && Number.isFinite(p.speed) && p.speed>=.5 && p.speed<=3;
}

interface Stored { state: Omit<State,'items'>; itemsVersion: number }
const request=<T>(r:IDBRequest<T>)=>new Promise<T>((resolve,reject)=>{
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
function pack(s:State,itemsVersion:number):Stored {
  const {items:_,...state}=s;return {state,itemsVersion};
}
function isStored(x:unknown):x is Stored {
  return !!x && typeof x==='object' && 'state' in x && 'itemsVersion' in x;
}
export class SaveStore {
  private db:IDBDatabase;
  private game:Game;
  private channel:BroadcastChannel;
  private cachedVersion=-1;
  private cachedItems:Item[]=[];
  onChange?:(s:State)=>void;
  private constructor(db:IDBDatabase,game:Game,namespace:string) {
    this.db=db;this.game=game;this.channel=new BroadcastChannel(namespace+'-save');
    this.channel.onmessage=()=>{void this.read().then(s=>this.onChange?.(s));};
  }
  static async open(game:Game,namespace='case-clicker-reborn'):Promise<SaveStore> {
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const req=indexedDB.open(namespace,1);
      req.onupgradeneeded=()=>req.result.createObjectStore('save');
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    return new SaveStore(db,game,namespace);
  }
  private async load(store:IDBObjectStore):Promise<{state:State;version:number;legacy:boolean}> {
    const unpack=async(raw:unknown):Promise<{state:State;version:number;legacy:boolean}|null>=>{
      if(isStored(raw)) {
        if(!Number.isSafeInteger(raw.itemsVersion)||raw.itemsVersion<0)return null;
        const meta={...raw.state,items:[]};
        if(!validState(meta,this.game))return null;
        const items=this.cachedVersion===raw.itemsVersion?this.cachedItems:await request(store.get('items:'+raw.itemsVersion));
        if(!Array.isArray(items))return null;
        const state={...raw.state,items};
        if(this.cachedVersion!==raw.itemsVersion && !validState(state,this.game))return null;
        return {state,version:raw.itemsVersion,legacy:false};
      }
      if(validState(raw,this.game))return {state:raw,version:0,legacy:true};
      return null;
    };
    const current=await unpack(await request(store.get('current')));
    if(current)return current;
    const previous=await unpack(await request(store.get('previous')));
    return previous??{state:initial(),version:0,legacy:true};
  }
  async read():Promise<State> {
    const tx=this.db.transaction('save','readonly');
    const loaded=await this.load(tx.objectStore('save'));
    this.cachedVersion=loaded.version;this.cachedItems=loaded.state.items;
    return loaded.state;
  }
  update(action:Action):Promise<Result> {
    const changesItems=['open','sell','lock','trade'].includes(action.type);
    return this.transact(s=>this.game.apply(s,action),changesItems);
  }
  resume():Promise<Result> {
    return this.transact(s=>{const r=this.game.offline(s);return {state:r.state,amount:r.cents,found:r.found,seconds:r.seconds};},false);
  }
  replace(s:State):Promise<Result> {
    if(!validState(s,this.game))return Promise.reject(Error('Invalid save'));
    return this.transact(old=>({state:{...structuredClone(s),revision:old.revision+1}}),true);
  }
  private async transact(fn:(s:State)=>Result,changesItems:boolean):Promise<Result> {
    const tx=this.db.transaction('save','readwrite'),store=tx.objectStore('save');
    const done=new Promise<void>((resolve,reject)=>{
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error??Error('Save failed'));tx.onerror=()=>reject(tx.error);
    });
    try {
      const old=await this.load(store);
      const result=fn(changesItems?old.state:{...old.state,items:[]});
      if(!validState(result.state,this.game))throw Error('Invalid resulting save');
      const version=changesItems?old.version+1:old.version;
      const items=changesItems?result.state.items:old.state.items;
      if(old.legacy)store.put(old.state.items,'items:'+old.version);
      if(changesItems) {
        const previous=await request(store.get('previous'));
        if(isStored(previous)&&previous.itemsVersion!==old.version)store.delete('items:'+previous.itemsVersion);
        store.put(items,'items:'+version);
      }
      store.put(pack(old.state,old.version),'previous');
      store.put(pack(result.state,version),'current');
      await done;
      this.cachedVersion=version;this.cachedItems=items;
      result.state={...result.state,items};
      this.channel.postMessage('updated');
      return result;
    } catch(error) {
      try{tx.abort();}catch{}
      await done.catch(()=>{});
      throw error;
    }
  }
  close() {this.channel.close();this.db.close();}
}
