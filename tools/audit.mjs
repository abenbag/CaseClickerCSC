import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const root='cs2-assets-main/static/panorama/images/econ';
async function walk(dir) {
  const files=[];
  for(const e of await fs.readdir(dir,{withFileTypes:true})) {
    const f=path.join(dir,e.name);
    if(e.isDirectory())files.push(...await walk(f));else if(e.isFile())files.push(f);
  }
  return files;
}
const files=await walk(root), hashes=new Map(), dimensions={}, formats={}, categories={};
let cursor=0,bytes=0,duplicates=0;
async function worker() {
  while(cursor<files.length) {
    const f=files[cursor++], b=await fs.readFile(f), rel=path.relative(root,f);
    const category=rel.split(path.sep)[0];categories[category]=(categories[category]||0)+1;
    bytes+=b.length;
    const format=b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'PNG':path.extname(f).slice(1).toUpperCase();
    formats[format]=(formats[format]||0)+1;
    if(format==='PNG'&&b.length>=24) {
      const d=b.readUInt32BE(16)+'x'+b.readUInt32BE(20);dimensions[d]=(dimensions[d]||0)+1;
    }
    const hash=crypto.createHash('sha256').update(b).digest('hex');
    if(hashes.has(hash))duplicates++;else hashes.set(hash,rel);
  }
}
await Promise.all(Array.from({length:8},worker));
const report={files:files.length,bytes,identicalDuplicates:duplicates,formats,dimensions,categories};
await fs.mkdir('docs',{recursive:true});
await fs.writeFile('docs/asset-audit.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,dimensions:Object.entries(dimensions).sort((a,b)=>b[1]-a[1]).slice(0,12)},null,2));
