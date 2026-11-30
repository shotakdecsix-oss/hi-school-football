import {EQUIP_SLOTS as OLD_SLOTS,EQUIP_PRICE,ITEMS as OLD_ITEMS,STANDARD as OLD_STANDARD,BUY_CHOICES as OLD_CHOICES} from './equipment.js';

export {EQUIP_PRICE,WEAR_WARN,WEAR_DUE,WORN_EFFECT} from './equipment.js';
export const EQUIP_CAP=0.08, ENV_CAP=1.12;
export const SLOT_NAMES={
  shoes:'スパイク・シューズ類',gear:'練習器具',
  gkGloves:'GKグローブ',reboundBoard:'リバウンドボード',shotTarget:'シュートターゲット',
};
export const ITEMS={...OLD_ITEMS};
export const STANDARD={...OLD_STANDARD};
export const BUY_CHOICES={...OLD_CHOICES};
const newSlots=[
  {slot:'gkGloves',id:'gk_gloves',menu:'defense',abilities:['GKC','GKR','GK1'],keeper:true},
  {slot:'reboundBoard',id:'rebound_board',menu:'pass',abilities:['PAS','TRP'],keeper:false},
  {slot:'shotTarget',id:'shot_target',menu:'shoot',abilities:['SHT'],keeper:false},
];
export const EQUIP_SLOTS=[...OLD_SLOTS,...newSlots.map(x=>x.slot)];
for(const slot of OLD_SLOTS)for(const id of BUY_CHOICES[slot]){
  const item=OLD_ITEMS[id];
  const upgradedId=`${id}_plus`;
  ITEMS[id]={...item,next:[upgradedId]};
  ITEMS[upgradedId]={...item,id:upgradedId,level:2,name:`${item.name}（強化）`,bonus:0.055,dur:180,next:[]};
}
for(const {slot,id,menu,abilities,keeper} of newSlots){
  const name=SLOT_NAMES[slot],standard=`${id}_std`,basic=`${id}_1`,upgraded=`${id}_plus`;
  const item={slot,menus:[menu],abilities,keeper};
  ITEMS[standard]={id:standard,slot,level:0,name:'標準品',bonus:0,dur:Infinity,menus:[],next:[]};
  ITEMS[basic]={...item,id:basic,level:1,name,bonus:0.02,dur:120,price:8,next:[upgraded]};
  ITEMS[upgraded]={...item,id:upgraded,level:2,name:`${name}（強化）`,bonus:0.025,dur:180,price:12,next:[]};
  STANDARD[slot]=standard;
  BUY_CHOICES[slot]=[basic];
}

export const itemPrice=id=>ITEMS[id].price??(ITEMS[id].level===1?EQUIP_PRICE.buy:EQUIP_PRICE.upgrade);

// 旧ツールが旧強化先IDを渡した場合も、現在販売している強化品を購入する。
export const currentUpgradeId=(from,id)=>OLD_ITEMS[from]?.next.includes(id)?ITEMS[from].next[0]:id;
