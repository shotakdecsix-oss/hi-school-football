import {calendar} from './clock.js';
import {facilityOf} from './venue.js';

// 万円単位。金額と成長への効果はゲーム用の仮置き。
export const FINANCE = {
  public:{annual:120,monthly:10,savings:0}, private:{annual:180,monthly:20,savings:240},
  standingSavingsPerPoint:1, price:{2:1200,3:2400}, maintenance:{0:0,1:0,2:12,3:36}, growth:{0:1,1:1,2:1.03,3:1.06}
};
export const groundLabel=level=>level<2?'土':level===2?'専用':'人工芝';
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
    if(f.budget+f.savings<due)f.active=false;
    else {const fromBudget=Math.min(f.budget,due);f.budget-=fromBudget;f.savings-=due-fromBudget;f.active=true;}
    f.lastMonth=step;
  }
}
export function groundGrowth(state) {
  const f=state.club.finance,school=state.schools[state.ownSchool];
  return f?.active?FINANCE.growth[school.facility]||1:1;
}
export function upgradeGround(state) {
  const n=structuredClone(state),f=n.club.finance,school=n.schools[n.ownSchool];
  if(!f)throw new Error('運営の準備ができていません');
  const next=school.facility<2?2:school.facility===2?3:null;
  if(next===null)throw new Error('これ以上整備できません');
  const price=FINANCE.price[next];if(f.savings<price)throw new Error('積立金が不足しています');
  f.savings-=price;school.facility=next;return n;
}
export function validFinance(state) {
  const f=state.club.finance,s=state.schools[state.ownSchool];
  if(!f||!s||!Number.isInteger(s.facility)||s.facility<0||s.facility>3)return false;
  let c;try{c=calendar(state.clock.day);}catch{return false;}
  const month=(f.lastMonth-1)%12+1,year=Math.floor((f.lastMonth-1)/12),season=month>=4?year:year-1;
  return ['budget','savings','lastMonth','year'].every(k=>Number.isSafeInteger(f[k])&&f[k]>=0)&&typeof f.active==='boolean'&&f.lastMonth<=monthKey(c)&&f.year===season;
}
