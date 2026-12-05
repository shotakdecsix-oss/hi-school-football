import {EQUIP_SLOTS,ITEMS,BUY_CHOICES,EQUIP_PRICE,SLOT_NAMES,itemPrice} from '../data/equipment-upgrades.js';
import {VENDORS,VENDOR_LINES} from '../data/vendors.js';
import {hash4,hashStr} from '../engine/core/rng.js';
import {calendar} from './clock.js';
import {addGenerationNotice} from './generation.js';
import {slotOf,equipActions} from './equipment.js';

// 設備の業者の売り込み。年4回の来訪日（2月は「次の代づくり」の通知の枠なので避ける）。
// 保存するのは受信箱のお知らせ（kind 'vendor'・need false）だけ。保存形式は変えない。
// 来るかどうかは「いま提案できる物があるか」で決まる（予算が足りない・買い尽くした・整備不要なら来ない）。
export const VENDOR_VISITS=[
  {id:'spring',m:5,d:12,label:'春'},{id:'summer',m:8,d:22,label:'夏'},
  {id:'autumn',m:11,d:10,label:'秋'},{id:'winter',m:1,d:18,label:'冬'},
];
export const VENDOR_RESERVE=10; // 購入・強化の提案は、買ったあとも予算がこの額以上残るときだけ
const visitOf=id=>VENDOR_VISITS.find(v=>v.id===id);
const rnd=(state,season,visit,field,n)=>hash4(state.meta?.seed??0,hashStr('vendorVisit'),season*8+VENDOR_VISITS.indexOf(visit),field)%n;

// 提案を決める。同じ状態・同じ年度・同じ来訪なら同じ結果。優先: 整備時期 > 消耗 > 新規購入 > 強化。
export function pickOffer(state,season,visitId) {
  const visit=visitOf(visitId);if(!visit||!state.club.finance)return null;
  const tiers=[[],[],[],[]];
  for(const slot of EQUIP_SLOTS){
    const g=slotOf(state,slot);
    for(const a of equipActions(state,slot)){
      if(!a.ok||(a.capped?.length))continue;
      if(a.kind==='repair'){if(g.condition==='due')tiers[0].push({slot,a});else if(g.condition==='worn')tiers[1].push({slot,a});}
      else if(a.after<VENDOR_RESERVE)continue;
      else if(a.kind==='buy')tiers[2].push({slot,a});
      else if(a.kind==='upgrade'&&g.condition==='good')tiers[3].push({slot,a});
    }
  }
  const list=tiers.find(t=>t.length);if(!list)return null;
  const pick=list[rnd(state,season,visit,1,list.length)];
  return {slot:pick.slot,kind:pick.a.kind,itemId:pick.a.itemId??slotOf(state,pick.slot).itemId,price:pick.a.price,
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
export const validVendorVisit=item=>{
  const p=item?.params;
  return item?.need===false&&!!p&&Number.isSafeInteger(p.year)&&p.year>=2026&&!!visitOf(p.visit)&&EQUIP_SLOTS.includes(p.slot)&&
    ['buy','upgrade','repair'].includes(p.kind)&&!!ITEMS[p.itemId]&&ITEMS[p.itemId].slot===p.slot&&Number.isSafeInteger(p.price)&&p.price>0&&
    Number.isInteger(p.vendor)&&p.vendor>=0&&p.vendor<VENDORS.length&&Number.isInteger(p.line)&&p.line>=0&&p.line<3;
};
// 開いたときの現在の状況（買った・予算が減った等）。購入は運営画面でSHOが決める。
export function vendorStatus(state,p) {
  const g=slotOf(state,p.slot),budget=state.club.finance?.budget??0;
  const price=p.kind==='repair'?EQUIP_PRICE.repair:itemPrice(p.itemId);
  const open=p.kind==='buy'?g.level===0&&BUY_CHOICES[p.slot].includes(p.itemId):p.kind==='upgrade'?g.level===1&&ITEMS[g.itemId].next.length>0:g.level>0&&g.condition!=='good';
  return {open,price,budget,affordable:budget>=price};
}
export const vendorLine=p=>VENDOR_LINES[p.kind][p.line].replace('{item}',ITEMS[p.itemId].name===SLOT_NAMES[p.slot]?SLOT_NAMES[p.slot]:ITEMS[p.itemId].name);
