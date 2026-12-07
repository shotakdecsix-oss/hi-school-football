import {EQUIP_SLOTS,ITEMS,SLOT_NAMES} from '../data/equipment-upgrades.js';
import {VENDORS,VENDOR_LINES} from '../data/vendors.js';
import {hash4,hashStr} from '../engine/core/rng.js';
import {calendar} from './clock.js';
import {addGenerationNotice} from './generation.js';
import {PLANS,equipSubOf,planCost} from './equipPlans.js';
import {FINANCE,fmgrMonthly} from './finance.js';
import {cappedTargets} from './equipment.js';

// 用具の業者の売り込み（用具の段階を上げる提案）。年4回の来訪日（2月は「次の代づくり」の通知の枠なので避ける）。
// 保存するのは受信箱のお知らせ（kind 'vendor'・need false）だけ。自動では変えない。
export const VENDOR_VISITS=[
  {id:'spring',m:5,d:12,label:'春'},{id:'summer',m:8,d:22,label:'夏'},
  {id:'autumn',m:11,d:10,label:'秋'},{id:'winter',m:1,d:18,label:'冬'},
];
export const VENDOR_MONTHS=3,VENDOR_RESERVE=10; // 上げたあとの月額3か月分を払っても、この額が予算に残るときだけ
const visitOf=id=>VENDOR_VISITS.find(v=>v.id===id);
const rnd=(state,season,visit,field,n)=>hash4(state.meta?.seed??0,hashStr('vendorVisit'),season*8+VENDOR_VISITS.indexOf(visit),field)%n;

// 提案を決める。同じ状態・同じ年度・同じ来訪なら同じ結果。低い段階の枠から勧める。
export function pickOffer(state,season,visitId) {
  const visit=visitOf(visitId),finance=state.club.finance;if(!visit||!finance)return null;
  const plan=equipSubOf(state).next,config=FINANCE[state.schools[state.ownSchool].kind]||FINANCE.public;
  const list=[];
  for(const slot of EQUIP_SLOTS){
    const level=plan[slot]+1;if(level>3)continue;
    const total=planCost({...plan,[slot]:level});
    if(finance.budget<total*VENDOR_MONTHS+VENDOR_RESERVE)continue;
    if((total+fmgrMonthly(state))*12>config.annual+config.monthly*12)continue; // 年の収入を超える提案はしない
    if(cappedTargets(state,slot,level).length)continue;
    list.push({slot,level});
  }
  if(!list.length)return null;
  const low=Math.min(...list.map(o=>o.level)),best=list.filter(o=>o.level===low);
  const pick=best[rnd(state,season,visit,1,best.length)];
  return {slot:pick.slot,kind:'plan',level:pick.level,price:PLANS[pick.slot].price[pick.level],
    vendor:rnd(state,season,visit,2,VENDORS.length),line:rnd(state,season,visit,3,3)};
}
// 毎日呼ばれる（equipmentMonth から）。来訪日にだけ、提案があればお知らせを足す。
export function recordVendorVisit(state) {
  if(!state.inbox||!state.club?.finance)return;
  const c=calendar(state.clock.day),visit=VENDOR_VISITS.find(v=>v.m===c.month&&v.d===c.date);
  if(!visit||state.inbox.some(n=>n.kind==='vendor'&&n.params?.year===c.season&&n.params.visit===visit.id))return;
  const o=pickOffer(state,c.season,visit.id);if(!o)return;
  addGenerationNotice(state,'vendor',{year:c.season,visit:visit.id,...o},false);
}
// 旧い提案（購入・強化・修理）のお知らせも読めるままにする。
export const validVendorVisit=item=>{
  const p=item?.params;
  if(!(item?.need===false&&!!p&&Number.isSafeInteger(p.year)&&p.year>=2026&&!!visitOf(p.visit)&&EQUIP_SLOTS.includes(p.slot)&&
    Number.isSafeInteger(p.price)&&p.price>0&&Number.isInteger(p.vendor)&&p.vendor>=0&&p.vendor<VENDORS.length&&Number.isInteger(p.line)&&p.line>=0&&p.line<3))return false;
  if(p.kind==='plan')return Number.isInteger(p.level)&&p.level>=1&&p.level<=3;
  return ['buy','upgrade','repair'].includes(p.kind)&&ITEMS[p.itemId]?.slot===p.slot;
};
// 開いたときの現在の状況。段階を変えるかは運営画面でSHOが決める。
export function vendorStatus(state,p) {
  const plan=equipSubOf(state).next,budget=state.club.finance?.budget??0;
  if(p.kind!=='plan')return {old:true,open:false,price:p.price,budget,affordable:false};
  return {old:false,open:plan[p.slot]<p.level,price:p.price,budget,affordable:budget>=planCost({...plan,[p.slot]:p.level})};
}
export const vendorLine=p=>VENDOR_LINES[p.kind][p.line].replace('{item}',p.kind==='plan'?SLOT_NAMES[p.slot]:ITEMS[p.itemId].name);
