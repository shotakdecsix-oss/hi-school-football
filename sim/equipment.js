import {EQUIP_SLOTS,EQUIP_PRICE,EQUIP_CAP,ENV_CAP,WEAR_WARN,WEAR_DUE,WORN_EFFECT,ITEMS,STANDARD,BUY_CHOICES,itemPrice,currentUpgradeId} from '../data/equipment-upgrades.js';
import {calendar} from './clock.js';
import {groundGrowth} from './finance.js';
import {recordVendorVisit} from './vendorVisit.js';

// 保存は club.gear?。購入した枠だけを記録し、記録のない枠は標準品。
const monthKey=c=>c.year*12+c.month;
const clone=o=>structuredClone(o);
export const stdSlot=slot=>({itemId:STANDARD[slot],level:0,condition:'good',usesSinceWear:0});
export function slotOf(state,slot) {
  const g=state.club.gear?.[slot];
  return g&&ITEMS[g.itemId]?.slot===slot?g:stdSlot(slot);
}
export const itemOf=(state,slot)=>ITEMS[slotOf(state,slot).itemId];
export const isStandard=g=>g.level===0;
export function slotBonus(g) {
  const it=ITEMS[g.itemId];if(!it||it.level===0||g.std)return 0;
  return g.condition==='due'?0:it.bonus*(g.condition==='worn'?WORN_EFFECT:1);
}

// 1コマ分の加点。従来の広い効果と、選手・能力を指定する追加品をまとめる。
export function equipProfile(state,menu,replacement) {
  const profile={base:0,scoped:[]};
  for(const slot of EQUIP_SLOTS){
    const gear=replacement?.slot===slot?replacement.gear:state.club.gear?.[slot];
    if(!gear)continue;
    const item=ITEMS[gear.itemId],bonus=slotBonus(gear);
    if(!bonus||!item.menus.includes(menu))continue;
    if(item.abilities)profile.scoped.push({item,bonus});
    else profile.base+=bonus;
  }
  return profile;
}
export function equipBonusFor(profile,ability,keeper) {
  let bonus=profile.base;
  for(const {item,bonus:extra} of profile.scoped) {
    if(item.keeper===keeper&&item.abilities.includes(ability))bonus+=extra;
  }
  return Math.min(EQUIP_CAP,bonus);
}
export const equipBonus=(state,menu,ability,keeper)=>equipBonusFor(equipProfile(state,menu),ability,keeper);

function cappedTargets(state,slot,item) {
  const ground=groundGrowth(state);
  const replacement={slot,gear:{itemId:item.id,condition:'good'}};
  return item.menus.flatMap(menu=>{
    const before=equipProfile(state,menu),after=equipProfile(state,menu,replacement);
    const blocked=(ability,keeper)=>{
      const oldBonus=equipBonusFor(before,ability,keeper),newBonus=equipBonusFor(after,ability,keeper);
      return (oldBonus>=EQUIP_CAP||ground+oldBonus>=ENV_CAP-1e-9)&&
        Math.min(ground+newBonus,ENV_CAP)<=Math.min(ground+oldBonus,ENV_CAP)+1e-9;
    };
    if(!item.abilities&&blocked())return [{menu}];
    const targets=item.abilities?[item]:after.scoped.map(scope=>scope.item);
    const abilities=[...new Set(targets.flatMap(target=>target.abilities.filter(ability=>blocked(ability,target.keeper))))];
    return abilities.length?[{menu,abilities}]:[];
  });
}
export const equipMenus=state=>{
  const menus=new Set();
  for(const slot of EQUIP_SLOTS){
    const gear=slotOf(state,slot);
    if(slotBonus(gear)>0)ITEMS[gear.itemId].menus.forEach(menu=>menus.add(menu));
  }
  return menus;
};
export const conditionLabel=c=>c==='due'?'整備時期':c==='worn'?'消耗':'良好';
export const durabilityLeft=g=>{
  const it=ITEMS[g.itemId];
  return it.dur===Infinity?null:Math.max(0,Math.round(100*(1-g.usesSinceWear/it.dur)));
};

function ensure(state) {
  state.club.gear||={lastWearMonth:monthKey(calendar(state.clock.day))};
  return state.club.gear;
}
function pay(state,price) {
  const finance=state.club.finance;
  if(!finance)throw new Error('運営の準備ができていません');
  if(finance.budget<price)throw new Error(`年間予算が不足しています（残り${finance.budget}万円・必要${price}万円）`);
  finance.budget-=price;
}
// 操作の一覧（UI用）。新品の能力別加点と現在の併用品を比較する。
export function equipActions(state,slot) {
  const g=slotOf(state,slot),it=ITEMS[g.itemId],budget=state.club.finance?.budget??0,out=[];
  const add=(kind,label,price,extra={})=>out.push({kind,label,price,after:budget-price,ok:budget>=price,...extra});
  const offer=(kind,label,id)=>add(kind,label,itemPrice(id),{itemId:id,capped:cappedTargets(state,slot,ITEMS[id])});
  if(g.level===0)for(const id of BUY_CHOICES[slot])offer('buy',`${ITEMS[id].name}を購入`,id);
  else{
    for(const id of it.next)offer('upgrade',`${ITEMS[id].name}へ強化`,id);
    if(g.condition!=='good'||g.usesSinceWear>0)add('repair','修理・手入れ',EQUIP_PRICE.repair);
  }
  return out;
}
export function buyEquipment(state,slot,itemId) {
  if(!EQUIP_SLOTS.includes(slot))throw new Error('未知の枠です');
  if(!BUY_CHOICES[slot].includes(itemId))throw new Error('その装備は購入できません');
  if(slotOf(state,slot).level>0)throw new Error('すでに購入済みです');
  const next=clone(state),gear=ensure(next);
  pay(next,itemPrice(itemId));
  gear[slot]={itemId,level:1,condition:'good',usesSinceWear:0};
  return next;
}
export function upgradeEquipment(state,slot,itemId) {
  const current=itemOf(state,slot);
  if(current?.level!==1)throw new Error('強化できる装備がありません');
  const id=currentUpgradeId(current.id,itemId);
  if(!current.next.includes(id))throw new Error('その強化はできません');
  const next=clone(state),gear=ensure(next);
  pay(next,itemPrice(id));
  gear[slot]={...gear[slot],itemId:id,level:2,condition:'good',usesSinceWear:0};
  return next;
}
export const dueSlots=state=>EQUIP_SLOTS.filter(s=>slotOf(state,s).condition==='due'&&slotOf(state,s).level!==0);
const repairableSlots=(state,slots)=>[...new Set(slots)].filter(slot=>{
  const gear=state.club.gear?.[slot];
  return EQUIP_SLOTS.includes(slot)&&gear?.level>0&&(gear.condition!=='good'||gear.usesSinceWear>0);
});
export function repairEquipment(state,slots=dueSlots(state)) {
  const list=repairableSlots(state,slots);
  if(!list.length)throw new Error('修理が必要な装備がありません');
  const next=clone(state),gear=next.club.gear;
  pay(next,EQUIP_PRICE.repair*list.length);
  for(const slot of list){gear[slot].usesSinceWear=0;gear[slot].condition='good';}
  return next;
}
export const repairCost=(state,slots=dueSlots(state))=>EQUIP_PRICE.repair*repairableSlots(state,slots).length;
// この枠で標準品を使う／使わない（整備時期でも標準品に切り替えられる。無料）
export function setStandardUse(state,slot,on) {
  const next=clone(state),gear=next.club.gear?.[slot];
  if(!EQUIP_SLOTS.includes(slot)||!gear?.level)return next;
  if(on)gear.std=true;
  else delete gear.std;
  return next;
}
// 対象の選手が実際に参加した通常練習のコマを数える。
export function recordEquipmentUse(state,menus,keeperTrained,outfieldTrained) {
  const gear=state.club.gear;
  if(!gear||(!keeperTrained&&!outfieldTrained))return;
  for(const key of EQUIP_SLOTS){
    const slot=gear[key];
    if(!slot||slot.level===0||slot.std)continue;
    const item=ITEMS[slot.itemId];
    if(!item||(item.keeper===true&&!keeperTrained)||(item.keeper===false&&!outfieldTrained))continue;
    slot.usesSinceWear+=menus.filter(menu=>item.menus.includes(menu)).length;
  }
}
// 月初に、使用コマ数から 良好／消耗／整備時期 へ反映する（lastWearMonth で二重処理を防ぐ）
export function equipmentMonth(state) {
  recordVendorVisit(state); // 業者の売り込み（来訪日だけ。保存はお知らせのみ）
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
