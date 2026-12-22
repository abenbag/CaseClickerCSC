import { readFileSync } from 'node:fs';
import { Game, initial } from '../src/core/game.ts';
const db=JSON.parse(readFileSync('public/data/game.json','utf8'));
const game=new Game(db),c=game.available(initial())[0],counts={};
const n=Number(process.argv[2]||1000000),start=performance.now();
for(let i=0;i<n;i++){
  const item=game.generate(c,Date.now());
  const tier=c.rare.includes(item.skinId)?'Rare special':game.skins.get(item.skinId).rarity;
  counts[tier]=(counts[tier]||0)+1;
}
console.log({case:c.name,openings:n,counts,ms:Math.round(performance.now()-start)});
