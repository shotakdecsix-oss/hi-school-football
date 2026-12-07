// 用具の月額制（B70-1）。段階・月額・加点の定数はここだけ。保存は club.equipSub?（無ければ「全部なし」）。
// 旧い買い切りの記録 club.gear は読み込み時に段階へ読み替える（level 1→弱、2→中。標準品を使う設定は「なし」）。
import {EQUIP_SLOTS,ITEMS} from '../data/equipment-upgrades.js';

export {EQUIP_SLOTS};
export const PLAN_NAMES=['なし','弱','中','強'];
const MAIN={price:[0,2,4,8],bonus:[0,0.05,0.055,0.06]};   // 靴・練習器具（万円／月・加点）
const SMALL={price:[0,1,2,4],bonus:[0,0.02,0.025,0.03]};  // GK・リバウンド・ターゲット
export const PLANS={shoes:MAIN,gear:MAIN,gkGloves:SMALL,reboundBoard:SMALL,shotTarget:SMALL};
export const FOCUSES={tech:'技術',body:'身体'};
const BODY_MENUS=['physical','running','defense','scrimmage'];
const TECH_MENUS=['basic','pass','shoot','setplay','tactics','scrimmage'];

// 段階ごとの効く練習・対象。能力の指定がある枠は abilities と keeper を持つ。
export function planItem(slot,focus='tech') {
  if(slot==='shoes')return {menus:BODY_MENUS};
  if(slot==='gear')return {menus:focus==='body'?BODY_MENUS:TECH_MENUS};
  const {menus,abilities,keeper}=ITEMS[BASIC[slot]];
  return {menus,abilities,keeper};
}
const BASIC={gkGloves:'gk_gloves_1',reboundBoard:'rebound_board_1',shotTarget:'shot_target_1'};

const emptyPlan=()=>({...Object.fromEntries(EQUIP_SLOTS.map(slot=>[slot,0])),focus:'tech'});
function fromGear(gear) {
  const plan=emptyPlan();
  for(const slot of EQUIP_SLOTS){
    const g=gear?.[slot],item=ITEMS[g?.itemId];
    if(!item||item.slot!==slot||!item.level)continue;
    if(slot==='gear'&&g.itemId.startsWith('gear_body'))plan.focus='body';
    if(!g.std)plan[slot]=item.level;
  }
  return plan;
}
// now＝今月の段階、next＝次の月次処理から使う段階、stopped＝今月の月額が払えず効果停止。
export function equipSubOf(state) {
  const saved=state.club.equipSub;
  if(saved)return saved;
  const plan=fromGear(state.club.gear);
  return {now:plan,next:{...plan},stopped:false};
}
export const planCost=plan=>EQUIP_SLOTS.reduce((sum,slot)=>sum+PLANS[slot].price[plan[slot]],0);

function ensureSub(state) {
  state.club.equipSub=structuredClone(equipSubOf(state));
  delete state.club.gear;
  return state.club.equipSub;
}
// 段階の変更（いつでも可。反映は次の月次処理から）。focus は練習器具の重点。
export function setEquipPlan(state,slot,level,focus) {
  if(!EQUIP_SLOTS.includes(slot))throw new Error('未知の枠です');
  if(!Number.isInteger(level)||level<0||level>3)throw new Error('未知の段階です');
  if(focus!==undefined&&!FOCUSES[focus])throw new Error('未知の重点です');
  const next=structuredClone(state),sub=ensureSub(next);
  sub.next[slot]=level;
  if(slot==='gear'&&focus)sub.next.focus=focus;
  return next;
}
// 月次処理（financeMonth から。state を直接書き換える）。ほかの固定費のあとに、予算→積立金の順で払う。
export function equipPlanMonth(state) {
  const finance=state.club.finance;
  const before=equipSubOf(state);
  if(!planCost(before.next)&&!planCost(before.now)&&!state.club.equipSub)return; // 使っていない部は何も保存しない
  const sub=ensureSub(state);
  sub.now={...sub.next};
  const cost=planCost(sub.now);
  sub.stopped=finance.budget+finance.savings<cost;
  if(sub.stopped)return;
  const fromBudget=Math.min(finance.budget,cost);
  finance.budget-=fromBudget;finance.savings-=cost-fromBudget;
}
export function validEquipSub(sub) {
  if(sub===undefined)return true;
  const valid=plan=>!!plan&&Object.keys(plan).length===EQUIP_SLOTS.length+1&&!!FOCUSES[plan.focus]&&
    EQUIP_SLOTS.every(slot=>Number.isInteger(plan[slot])&&plan[slot]>=0&&plan[slot]<=3);
  return !!sub&&typeof sub.stopped==='boolean'&&valid(sub.now)&&valid(sub.next);
}
