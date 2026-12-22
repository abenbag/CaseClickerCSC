export const rarityOrder = ['rarity_rare_weapon','rarity_mythical_weapon','rarity_legendary_weapon','rarity_ancient_weapon','rarity_ancient'];
export const caseWeights = [79.92,15.98,3.20,0.64,0.26];
export const rarityValues: Record<string,number> = {
  '#4b69ff': 45, '#8847ff': 180, '#d32ce6': 850, '#eb4b4b': 4200, '#e4ae39': 18000
};
export const wearNames = ['Factory New','Minimal Wear','Field-Tested','Well-Worn','Battle-Scarred'];
export const wearBounds = [0.07,0.15,0.38,0.45,1.01];
export const upgrades = [
  {id:'click',name:'Click value',ru:'Доход за клик',base:25,growth:1.65,max:60,step:1,group:'Income'},
  {id:'critical',name:'Critical chance',ru:'Шанс критического клика',base:150,growth:1.8,max:10,step:2,group:'Income'},
  {id:'critPower',name:'Critical power',ru:'Сила критического клика',base:400,growth:2,max:10,step:1,group:'Income'},
  {id:'combo',name:'Combo ceiling',ru:'Предел комбо',base:250,growth:1.8,max:10,step:0.1,group:'Income'},
  {id:'comboTime',name:'Combo duration',ru:'Длительность комбо',base:200,growth:1.9,max:8,step:0.25,group:'Income'},
  {id:'passive',name:'Passive income',ru:'Пассивный доход',base:100,growth:1.6,max:60,step:1,group:'Income'},
  {id:'passiveBoost',name:'Passive multiplier',ru:'Множитель дохода',base:500,growth:2,max:10,step:0.15,group:'Income'},
  {id:'search',name:'Search efficiency',ru:'Скорость поиска',base:50,growth:1.7,max:50,step:1,group:'Search'},
  {id:'autoSearch',name:'Automatic search',ru:'Автопоиск',base:1500,growth:2,max:10,step:1,group:'Search'},
  {id:'double',name:'Extra case chance',ru:'Шанс дополнительного кейса',base:1000,growth:1.9,max:10,step:2,group:'Search'},
  {id:'discount',name:'Key discount',ru:'Скидка на ключи',base:750,growth:1.9,max:10,step:3,group:'Economy'},
  {id:'caseDiscount',name:'Case discount',ru:'Скидка на кейсы',base:800,growth:1.9,max:10,step:3,group:'Economy'},
  {id:'sell',name:'Sale bonus',ru:'Бонус продажи',base:1200,growth:2,max:10,step:2,group:'Economy'},
  {id:'offline',name:'Offline efficiency',ru:'Офлайн-эффективность',base:900,growth:1.8,max:10,step:5,group:'Offline'},
  {id:'offlineTime',name:'Offline hours',ru:'Офлайн-часы',base:1000,growth:1.9,max:12,step:1,group:'Offline'},
  {id:'autoMoney',name:'Automatic clicks',ru:'Автоклики',base:1800,growth:2,max:10,step:1,group:'Income'},
  {id:'triple',name:'Triple case chance',ru:'Шанс тройного кейса',base:3000,growth:2,max:10,step:1,group:'Search'},
  {id:'reserve',name:'Search milestone',ru:'Бонус поиска',base:1200,growth:1.8,max:10,step:1,group:'Search'},
  {id:'clickBoost',name:'Income multiplier',ru:'Множитель клика',base:600,growth:2,max:10,step:0.1,group:'Income'},
  {id:'rhythm',name:'Rhythm bonus',ru:'Бонус темпа',base:500,growth:1.9,max:10,step:1,group:'Income'},
  {id:'autoSpeed',name:'Auto-search speed',ru:'Скорость автопоиска',base:2000,growth:1.8,max:10,step:1,group:'Search'},
  {id:'autoPower',name:'Auto-click value',ru:'Сила автоклика',base:2200,growth:1.9,max:10,step:1,group:'Income'},
  {id:'critFrequency',name:'Critical frequency',ru:'Серия критов',base:2400,growth:2,max:10,step:1,group:'Income'},
  {id:'caseYield',name:'Search bonus chance',ru:'Шанс бонуса поиска',base:2500,growth:2,max:10,step:1,group:'Search'},
  {id:'saleBoost',name:'Collector sales',ru:'Бонус коллекционера',base:3000,growth:2,max:10,step:1,group:'Economy'},
  {id:'bulkDiscount',name:'Bulk discount',ru:'Оптовая скидка',base:3200,growth:2,max:10,step:1,group:'Economy'},
  {id:'offlineBase',name:'Offline income base',ru:'Базовый офлайн-доход',base:3500,growth:2,max:10,step:1,group:'Offline'},
  {id:'offlineSearch',name:'Offline search',ru:'Офлайн-поиск',base:4000,growth:2,max:5,step:1,group:'Offline'},
  {id:'searchBoost',name:'Search multiplier',ru:'Множитель поиска',base:4200,growth:2,max:10,step:1,group:'Search'},
  {id:'keyRebate',name:'Key rebate',ru:'Возврат за ключ',base:4500,growth:2,max:10,step:1,group:'Economy'}
];
export const upgradeCost = (base: number,growth: number,level: number) => Math.ceil(base * growth ** level);
export const casePrice = (level: number) => Math.max(1,Math.round(250 * (1-level*.03)));
export const keyPrice = (level: number) => Math.max(1,Math.round(120 * (1-level*.03)));
export const passiveRate = (u: Record<string,number>) => (u.passive || 0) * (1+(u.passiveBoost || 0)*.15);
