import {cloneState} from './cold.js';
import {calendar} from './clock.js';
import {facilityOf} from './venue.js';
import {equipPlanMonth} from './equipPlans.js';

// 万円単位。金額と成長への効果はゲーム用の仮置き。
export const FINANCE = {
  public:{annual:120,monthly:10,savings:0}, private:{annual:180,monthly:20,savings:240},
  standingSavingsPerPoint:1, maintenance:{0:0,1:0,2:12,3:36}, growth:{0:1,1:1,2:1.03,3:1.06}
};
// 女性マネージャーの固定費（万円／月）。SHO 決定 2026-12-05: 月5万円（年60万円）。
export const FMGR_MONTHLY=5;
export const fmgrMonthly=state=>(state.club.fmgr?.n??0)*FMGR_MONTHLY; // 人数×月5万円（直線）
const GROUND_WORK={2:{price:240,count:5},3:{price:300,count:8}};
export const groundLabel=level=>level<2?'土':level===2?'専用':'人工芝';
const nextFacility=level=>level<2?2:level===2?3:null;
const growthAt=(facility,step)=>{
  const base=FINANCE.growth[facility],next=nextFacility(facility);
  return step&&next?base+(FINANCE.growth[next]-base)*step/GROUND_WORK[next].count:base;
};
export function nextGroundUpgrade(state) {
  const finance=state.club.finance,level=state.schools[state.ownSchool].facility,next=nextFacility(level);
  if(!finance||next===null)return null;
  const {price,count}=GROUND_WORK[next],step=(finance.groundStep??0)+1;
  return {price,count,step,target:next,after:finance.savings-price,growth:growthAt(level,step),
    maintenance:FINANCE.maintenance[step===count?next:level]};
}
const monthKey=c=>c.year*12+c.month;
const seasonMonths=c=>c.month>=4?16-c.month:4-c.month;
export function initFinance(state,{newGame=false}={}) {
  if(state.club.finance)return state;
  const school=state.schools[state.ownSchool],c=calendar(state.clock.day),config=FINANCE[school.kind]||FINANCE.public;
  school.facility=facilityOf(school,state.ownSchool,true);
  const standing=Number.isFinite(school.rep?.std)?Math.max(0,Math.min(100,school.rep.std)):0;
  state.club.finance={budget:Math.floor(config.annual*seasonMonths(c)/12)+config.monthly,savings:config.savings+Math.floor(standing*FINANCE.standingSavingsPerPoint),active:true,lastMonth:monthKey(c),year:c.season};
  if(newGame){const f=state.club.finance,cost=Math.floor(FINANCE.maintenance[school.facility]/12);if(f.budget+f.savings<cost)f.active=false;else{const paid=Math.min(f.budget,cost);f.budget-=paid;f.savings-=cost-paid;}}
  return state;
}
export function financeMonth(state) {
  const f=state.club.finance;if(!f)return;
  const c=calendar(state.clock.day),key=monthKey(c);if(key<=f.lastMonth)return;
  const school=state.schools[state.ownSchool],cfg=FINANCE[school.kind]||FINANCE.public;
  for(let step=f.lastMonth+1;step<=key;step++){
    const year=Math.floor((step-1)/12),month=(step-1)%12+1,season=month>=4?year:year-1;
    if(season!==f.year){f.savings+=f.budget;f.budget=cfg.annual;f.year=season;}
    f.budget+=cfg.monthly;
    const annual=FINANCE.maintenance[school.facility],index=(month+8)%12;
    const due=Math.floor(annual*(index+1)/12)-Math.floor(annual*index/12);
    const total=due+fmgrMonthly(state); // 他の固定費と同じ扱い: 払えない月は払わず効果停止
    if(f.budget+f.savings<total)f.active=false;
    else {const fromBudget=Math.min(f.budget,total);f.budget-=fromBudget;f.savings-=total-fromBudget;f.active=true;}
    equipPlanMonth(state); // 用具の月額。払えない月は用具だけ止める（f.active は変えない）
    f.lastMonth=step;
  }
}
export function groundGrowth(state) {
  const f=state.club.finance,school=state.schools[state.ownSchool];
  return f?.active?growthAt(school.facility,f.groundStep)||1:1;
}
export function upgradeGround(state) {
  if(!state.club.finance)throw new Error('運営の準備ができていません');
  const work=nextGroundUpgrade(state);
  if(!work)throw new Error('これ以上整備できません');
  if(work.after<0)throw new Error('積立金が不足しています');
  const next=cloneState(state),finance=next.club.finance;
  finance.savings=work.after;
  if(work.step===work.count){
    next.schools[next.ownSchool].facility=work.target;
    delete finance.groundStep;
  }else finance.groundStep=work.step;
  return next;
}
export function validFinance(state) {
  const f=state.club.finance,s=state.schools[state.ownSchool];
  if(!f||!s||!Number.isInteger(s.facility)||s.facility<0||s.facility>3)return false;
  const work=GROUND_WORK[nextFacility(s.facility)];
  if(f.groundStep!==undefined&&(!work||!Number.isInteger(f.groundStep)||f.groundStep<1||f.groundStep>=work.count))return false;
  let c;try{c=calendar(state.clock.day);}catch{return false;}
  const month=(f.lastMonth-1)%12+1,year=Math.floor((f.lastMonth-1)/12),season=month>=4?year:year-1;
  return ['budget','savings','lastMonth','year'].every(k=>Number.isSafeInteger(f[k])&&f[k]>=0)&&typeof f.active==='boolean'&&f.lastMonth<=monthKey(c)&&f.year===season;
}
