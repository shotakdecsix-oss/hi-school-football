// 用具の練習への加点と、古い記録の検査。段階・月額の定数は equipPlans.js。
import {EQUIP_CAP,ENV_CAP,ITEMS} from '../data/equipment-upgrades.js';
import {groundGrowth} from './finance.js';
import {recordVendorVisit} from './vendorVisit.js';
import {EQUIP_SLOTS,PLANS,planItem,equipSubOf,validEquipSub} from './equipPlans.js';

// 1コマ分の加点。replacement={slot,level} は比較用の差し替え。
export function equipProfile(state,menu,replacement) {
  const sub=equipSubOf(state),profile={base:0,scoped:[]};
  for(const slot of EQUIP_SLOTS){
    const replaced=replacement?.slot===slot;
    const level=replaced?replacement.level:sub.stopped?0:sub.now[slot];
    if(!level)continue;
    const item=planItem(slot,replaced?replacement.focus??sub.now.focus:sub.now.focus),bonus=PLANS[slot].bonus[level];
    if(!item.menus.includes(menu))continue;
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

// この段階が、1つ下の段階より加点を増やさない練習・能力（上限のため）。次の月の組み合わせで比べる。
export function cappedTargets(state,slot,level) {
  if(!level)return [];
  const plan=equipSubOf(state).next,ground=groundGrowth(state);
  const view={...state,club:{...state.club,equipSub:{now:plan,next:plan,stopped:false}}};
  const total=bonus=>Math.min(ground+bonus,ENV_CAP);
  const item=planItem(slot,plan.focus);
  return item.menus.flatMap(menu=>{
    const low=equipProfile(view,menu,{slot,level:level-1}),high=equipProfile(view,menu,{slot,level});
    const same=(ability,keeper)=>total(equipBonusFor(high,ability,keeper))<=total(equipBonusFor(low,ability,keeper))+1e-9;
    if(item.abilities){
      const abilities=item.abilities.filter(ability=>same(ability,item.keeper));
      return abilities.length?[{menu,abilities}]:[];
    }
    return same()?[{menu}]:[];
  });
}
export const equipMenus=state=>{
  const sub=equipSubOf(state),menus=new Set();
  for(const slot of EQUIP_SLOTS)if(!sub.stopped&&sub.now[slot])planItem(slot,sub.now.focus).menus.forEach(menu=>menus.add(menu));
  return menus;
};
// 毎日呼ばれる。月額の支払いは financeMonth。ここは業者の来訪だけ。
export function equipmentMonth(state) {
  recordVendorVisit(state);
}
export function validEquipment(state) {
  if(!validEquipSub(state.club.equipSub))return false;
  const g=state.club.gear;if(g===undefined)return true;
  if(!g||typeof g!=='object')return false;
  if(g.lastWearMonth!==undefined&&!Number.isSafeInteger(g.lastWearMonth))return false;
  return EQUIP_SLOTS.every(s=>{const x=g[s];return x===undefined||x&&ITEMS[x.itemId]?.slot===s&&ITEMS[x.itemId].level===x.level&&['good','worn','due'].includes(x.condition)&&Number.isSafeInteger(x.usesSinceWear)&&x.usesSinceWear>=0;});
}
