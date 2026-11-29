import {EQUIP_SLOTS,EQUIP_PRICE,EQUIP_CAP,WEAR_WARN,WEAR_DUE,WORN_EFFECT,ITEMS,STANDARD,BUY_CHOICES} from '../data/equipment.js';
import {calendar} from './clock.js';

// 保存: club.gear?（任意項目。既存の club.equipment は空配列のまま触らない）
//   { shoes:{itemId,level,condition,usesSinceWear,std?}, gear:{…}, lastWearMonth }
//   condition: 'good' | 'worn' | 'due'（月初に usesSinceWear から決める）。std: true＝この枠は標準品を使う（摩耗しない）。
const monthKey=c=>c.year*12+c.month;
const clone=o=>structuredClone(o);
export const stdSlot=slot=>({itemId:STANDARD[slot],level:0,condition:'good',usesSinceWear:0});
export function slotOf(state,slot) {
  const g=state.club.gear?.[slot];
  return g&&ITEMS[g.itemId]?.slot===slot?g:stdSlot(slot);
}
export const itemOf=(state,slot)=>ITEMS[slotOf(state,slot).itemId];
export const isStandard=g=>g.level===0;
// 練習ポイントへ効く加点（0〜）。標準品・標準を選択中・整備時期は 0、消耗中は半分。
export function slotBonus(g) {
  const it=ITEMS[g.itemId];if(!it||it.level===0||g.std)return 0;
  return g.condition==='due'?0:it.bonus*(g.condition==='worn'?WORN_EFFECT:1);
}
// メニュー menu の練習へ効く装備の加点（枠が重なっても EQUIP_CAP まで）
export function equipBonus(state,menu) {
  let b=0;
  for(const slot of EQUIP_SLOTS){const g=slotOf(state,slot),it=ITEMS[g.itemId];if(it.menus.includes(menu))b+=slotBonus(g);}
  return Math.min(EQUIP_CAP,b);
}
export const equipMenus=state=>{const s=new Set();for(const slot of EQUIP_SLOTS){const g=slotOf(state,slot);if(slotBonus(g)>0)ITEMS[g.itemId].menus.forEach(m=>s.add(m));}return s;};
export const conditionLabel=c=>c==='due'?'整備時期':c==='worn'?'消耗':'良好';
export const durabilityLeft=g=>{const it=ITEMS[g.itemId];return it.dur===Infinity?null:Math.max(0,Math.round(100*(1-g.usesSinceWear/it.dur)));};

function ensure(n) {
  n.club.gear||={lastWearMonth:monthKey(calendar(n.clock.day))};
  for(const s of EQUIP_SLOTS)n.club.gear[s]||=stdSlot(s);
  return n.club.gear;
}
function pay(n,price) {
  const f=n.club.finance;
  if(!f)throw new Error('運営の準備ができていません');
  if(f.budget<price)throw new Error(`年間予算が不足しています（残り${f.budget}万円・必要${price}万円）`);
  f.budget-=price;
}
// 操作の一覧（UI用）。価格と、支出後の残額
export function equipActions(state,slot) {
  const g=slotOf(state,slot),it=ITEMS[g.itemId],budget=state.club.finance?.budget??0,out=[];
  const add=(kind,label,price,extra={})=>out.push({kind,label,price,after:budget-price,ok:budget>=price,...extra});
  if(it.level===0)for(const id of BUY_CHOICES[slot])add('buy',`${ITEMS[id].name}を購入`,EQUIP_PRICE.buy,{itemId:id});
  else{
    for(const id of it.next)add('upgrade',`${ITEMS[id].name}へ強化`,EQUIP_PRICE.upgrade,{itemId:id});
    if(g.condition!=='good'||g.usesSinceWear>0)add('repair','修理・手入れ',EQUIP_PRICE.repair);
  }
  return out;
}
export function buyEquipment(state,slot,itemId) {
  if(!EQUIP_SLOTS.includes(slot))throw new Error('未知の枠です');
  if(!BUY_CHOICES[slot].includes(itemId))throw new Error('その装備は購入できません');
  const n=clone(state),gear=ensure(n);
  if(ITEMS[gear[slot].itemId].level>0)throw new Error('すでに購入済みです');
  pay(n,EQUIP_PRICE.buy);gear[slot]={itemId,level:1,condition:'good',usesSinceWear:0};return n;
}
export function upgradeEquipment(state,slot,itemId) {
  const n=clone(state),gear=ensure(n),cur=ITEMS[gear[slot]?.itemId];
  if(!cur||cur.level!==1)throw new Error('強化できる装備がありません');
  if(!cur.next.includes(itemId))throw new Error('その強化はできません');
  pay(n,EQUIP_PRICE.upgrade);
  gear[slot]={...gear[slot],itemId,level:2,condition:'good',usesSinceWear:0}; // 強化で整備も済む
  return n;
}
export const dueSlots=state=>EQUIP_SLOTS.filter(s=>slotOf(state,s).condition==='due'&&slotOf(state,s).level!==0);
// 修理・手入れ（耐久だけ回復。level・重点は変わらない）。slots を省くと 整備時期 の枠をまとめて
export function repairEquipment(state,slots=dueSlots(state)) {
  const n=clone(state),gear=ensure(n),list=[...new Set(slots)].filter(s=>EQUIP_SLOTS.includes(s)&&gear[s].level>0&&(gear[s].condition!=='good'||gear[s].usesSinceWear>0));
  if(!list.length)throw new Error('修理が必要な装備がありません');
  pay(n,EQUIP_PRICE.repair*list.length);
  for(const s of list){gear[s].usesSinceWear=0;gear[s].condition='good';}
  return n;
}
export const repairCost=(state,slots=dueSlots(state))=>EQUIP_PRICE.repair*slots.length;
// この枠で標準品を使う／使わない（整備時期でも標準品に切り替えられる。無料）
export function setStandardUse(state,slot,on) {
  const n=clone(state),gear=ensure(n);
  if(gear[slot].level===0)return n;
  gear[slot].std=!!on||undefined;if(!on)delete gear[slot].std;return n;
}
// 通常練習の1日（午前・午後）で使ったコマ数を数える。parts＝その日のコマ（menu）、trained＝実際に練習した人がいるか
export function recordEquipmentUse(state,menus,trained) {
  if(!trained)return;
  const g=state.club.gear;if(!g)return;
  for(const s of EQUIP_SLOTS){
    const slot=g[s];if(!slot||slot.level===0||slot.std)continue;
    const it=ITEMS[slot.itemId];if(!it)continue;
    slot.usesSinceWear+=menus.filter(m=>it.menus.includes(m)).length;
  }
}
// 月初に、使用コマ数から 良好／消耗／整備時期 へ反映する（lastWearMonth で二重処理を防ぐ）
export function equipmentMonth(state) {
  const g=state.club.gear;if(!g)return;
  const key=monthKey(calendar(state.clock.day));
  if(g.lastWearMonth!==undefined&&key<=g.lastWearMonth)return;
  for(const s of EQUIP_SLOTS){
    const slot=g[s];if(!slot||slot.level===0)continue;
    const it=ITEMS[slot.itemId],r=slot.usesSinceWear/it.dur;
    slot.condition=r>=WEAR_DUE?'due':r>=WEAR_WARN?'worn':'good';
  }
  g.lastWearMonth=key;
}
export function validEquipment(state) {
  const g=state.club.gear;if(g===undefined)return true;
  if(!g||typeof g!=='object')return false;
  if(g.lastWearMonth!==undefined&&!Number.isSafeInteger(g.lastWearMonth))return false;
  return EQUIP_SLOTS.every(s=>{const x=g[s];return x===undefined||x&&ITEMS[x.itemId]?.slot===s&&ITEMS[x.itemId].level===x.level&&['good','worn','due'].includes(x.condition)&&Number.isSafeInteger(x.usesSinceWear)&&x.usesSinceWear>=0;});
}
