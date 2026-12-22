import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const root = 'cs2-assets-main/static/panorama/images/econ';
const cache = 'data-cache';
const out = 'public/assets/items';
let previous={skins:[],containers:[],keys:[]};
try { previous=JSON.parse(await fs.readFile('public/data/game.json','utf8')); } catch {}
const local = process.argv.includes('--local');
const categories = ['skins','skins_not_grouped','crates','keys','collections','stickers','sticker_slabs','collectibles','agents','patches','graffiti','music_kits','base_weapons','keychains'];
await fs.mkdir(cache, {recursive:true});
await fs.mkdir(out, {recursive:true});
await fs.mkdir('public/data', {recursive:true});
async function load(lang, name) {
  const file = path.join(cache, lang + '-' + name + '.json');
  if (local) return JSON.parse(await fs.readFile(file, 'utf8'));
  const repo=lang==='ru'?'Ksorgh/CSGO-API':'ByMykel/CSGO-API';
  const response = await fetch('https://raw.githubusercontent.com/' + repo + '/main/public/api/' + lang + '/' + name + '.json');
  if (!response.ok) throw Error(name + ': HTTP ' + response.status);
  const value = await response.json();
  await fs.writeFile(file, JSON.stringify(value));
  return value;
}
if(process.argv.includes('--names-only')) {
  const file='public/data/game.json',db=JSON.parse(await fs.readFile(file,'utf8'));
  for(const [category,field] of [['skins','skins'],['crates','containers'],['keys','keys']]) {
    const names=new Map((await load('ru',category)).map(x=>[x.id,x.name]));
    for(const item of db[field])item.ru=names.get(item.id)??item.name;
  }
  const ruCollections=new Map((await load('ru','collections')).map(x=>[x.id,x.name]));
  const enCollections=JSON.parse(await fs.readFile(path.join(cache,'en-collections.json'),'utf8'));
  db.collectionNames=Object.fromEntries(enCollections.map(c=>[c.name,ruCollections.get(c.id)??c.name]));
  await fs.writeFile(file,JSON.stringify(db));console.log('Russian names updated');process.exit(0);
}
const data = {};
for (const name of categories) {
  try { data[name] = await load('en', name); }
  catch (e) {
    if (['skins','skins_not_grouped','crates','keys','collections'].includes(name)) throw e;
    console.warn('Optional category unavailable:', name, e.message);
  }
}
const ru = {};
for (const name of ['skins','crates','keys','collections']) {
  try { ru[name] = new Map((await load('ru',name)).map(x=>[x.id,x.name])); }
  catch (e) { console.warn('Russian names unavailable:',name,e.message); ru[name] = new Map(); }
}
const mapping = new Map();
const sourceById = new Map();
const files = new Set();
for (const dir of ['default_generated','weapon_cases','tools']) {
  for (const f of await fs.readdir(path.join(root,dir))) files.add(dir + '/' + f);
}
function findImage(original) {
  if (!original) return null;
  const stem = original.replace(/^econ\//,'');
  for (const suffix of ['_png.png','.png','_light_png.png']) {
    if (files.has(stem + suffix)) return stem + suffix;
  }
  return null;
}
for (const s of data.skins_not_grouped) {
  const source = findImage(s.original?.image_inventory);
  if (source) {
    const entry = sourceById.get(s.skin_id) ?? {};
    entry[s.wear?.name ?? 'default'] = source;
    sourceById.set(s.skin_id,entry);
  }
}
const jobs = new Set();
for (const entry of sourceById.values()) for (const f of Object.values(entry)) jobs.add(f);
const crates = data.crates.filter(c=>c.type === 'Case' && c.contains?.length);
const keys = data.keys;
for (const c of [...crates,...keys]) {
  const f = findImage(c.original?.image_inventory);
  if (f) { jobs.add(f); mapping.set(c.id,f); }
}
const hashes = new Map();
const optimized = new Map();
let sourceBytes=0, outputBytes=0, duplicates=0;
const queue = [...jobs];
let cursor=0;
async function worker() {
  while (cursor < queue.length) {
    const f=queue[cursor++];
    const buffer=await fs.readFile(path.join(root,f));
    sourceBytes+=buffer.length;
    const hash=crypto.createHash('sha256').update(buffer).digest('hex');
    if (hashes.has(hash)) { optimized.set(f,hashes.get(hash)); duplicates++; continue; }
    const target=hash + '.webp';
    hashes.set(hash,target);
    optimized.set(f,target);
    try {
      const existing=await fs.stat(path.join(out,target));
      outputBytes+=existing.size;continue;
    } catch {}
    const image=await sharp(buffer).resize({width:512,height:512,fit:'inside',withoutEnlargement:true}).webp({quality:84,alphaQuality:95}).toBuffer();
    await fs.writeFile(path.join(out,target),image);
    outputBytes+=image.length;
  }
}
await Promise.all(Array.from({length:8},worker));
const imagePath = f => f && optimized.has(f) ? 'assets/items/' + optimized.get(f) : null;
const skins = data.skins.map(s=>({
  id:s.id, name:s.name, ru:ru.skins.get(s.id) ?? s.name,
  weapon:s.weapon?.name, category:s.category?.name, rarity:s.rarity?.name,
  color:s.rarity?.color, min:s.min_float ?? 0, max:s.max_float ?? 1,
  paint:Number(s.paint_index ?? 0), stattrak:!!s.stattrak, souvenir:!!s.souvenir,
  collections:(s.collections ?? []).map(c=>c.name),
  images:Object.fromEntries(Object.entries(sourceById.get(s.id) ?? {}).map(([wear,f])=>[wear,imagePath(f)]))
}));
const skinIds=new Set(skins.map(s=>s.id));
const containers=crates.map(c=>({
  id:c.id, name:c.name, ru:ru.crates.get(c.id) ?? c.name, image:imagePath(mapping.get(c.id)),
  contains:c.contains.map(x=>x.id).filter(id=>skinIds.has(id)),
  rare:(c.contains_rare ?? []).map(x=>x.id).filter(id=>skinIds.has(id)),
  hasRare:!!c.contains_rare?.length
})).filter(c=>c.contains.length);
const keyData=keys.map(k=>({id:k.id,name:k.name,ru:ru.keys.get(k.id) ?? k.name,image:imagePath(mapping.get(k.id)),crates:(k.crates ?? []).map(c=>c.id)}));
const changes={};
for(const [field,items] of [['skins',skins],['containers',containers],['keys',keyData]]) {
  const old=new Map(previous[field].map(x=>[x.id,x])), current=new Set(items.map(x=>x.id));
  const added=items.filter(x=>!old.has(x.id)).map(x=>x.id);
  const updated=items.filter(x=>old.has(x.id)&&JSON.stringify(x)!==JSON.stringify(old.get(x.id))).map(x=>x.id);
  const retained=previous[field].filter(x=>!current.has(x.id));
  items.push(...retained.map(x=>({...x,archived:true})));
  changes[field]={added,updated,retained:retained.map(x=>x.id)};
}
const report={source:'ByMykel/CSGO-API', generated:new Date().toISOString(), skinCount:skins.length, caseCount:containers.length,
  optimizedImages:hashes.size, duplicateImages:duplicates, sourceBytes, outputBytes,
  missingSkinImages:skins.filter(s=>!Object.keys(s.images).length).length,
  missingCaseImages:containers.filter(c=>!c.image).length, missingKeyImages:keyData.filter(k=>!k.image).length};
const collectionNames=Object.fromEntries(data.collections.map(c=>[c.name,ru.collections.get(c.id)??c.name]));
await fs.writeFile('public/data/game.json',JSON.stringify({skins,containers,keys:keyData,collectionNames}));
await fs.writeFile('public/data/asset-report.json',JSON.stringify(report,null,2));
await fs.mkdir('docs',{recursive:true});
await fs.writeFile('docs/data-changes.json',JSON.stringify(changes,null,2));
await fs.writeFile('docs/missing-images.json',JSON.stringify(skins.filter(s=>!Object.keys(s.images).length).map(s=>({id:s.id,name:s.name})),null,2));
console.log(report);
