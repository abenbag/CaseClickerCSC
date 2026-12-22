import fs from 'node:fs/promises';
const model=JSON.parse(await fs.readFile('src/data/price-model.json','utf8'));
const db=JSON.parse(await fs.readFile('public/data/game.json','utf8'));
const prices=Object.fromEntries(db.skins.map(s=>[s.id,model.base[s.color]??model.defaultBase]));
await fs.writeFile('src/data/prices.json',JSON.stringify(prices,null,2)+'\n');
console.log('Updated '+Object.keys(prices).length+' virtual base prices.');
