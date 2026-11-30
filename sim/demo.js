import {newGame} from './state.js';
import {createSeason,dueMatch,simpleResult,resolveOtherMatches,processRetirement} from './competitions.js';
import {advanceDay} from './advance.js';
import {pendingReports,acknowledgeReport} from './seasonReview.js';
import {calendar,dayFromDate} from './clock.js';
import {nextGroundUpgrade} from './finance.js';
// 通常セーブとは別DBでだけ使う試験ワールド。自校の過去得点も仮の簡易計算。
export async function makeDemo(kind,seed,yieldStep=async()=>{}){
  if(!['recruiting','year-end','finance'].includes(kind))throw new Error('確認用の種類が不正です');
  const target=kind==='recruiting'?dayFromDate(2026,10,1):dayFromDate(2027,3,31);
  const state=await advanceDemo(createSeason(newGame(seed)),target,yieldStep);
  if(kind==='finance')state.club.finance.savings=nextGroundUpgrade(state).price; // 別保存の確認用。
  return state;
}
export function finishDemoYear(state,yieldStep=async()=>{}){
  return advanceDemo(state,dayFromDate(calendar(state.clock.day).season+1,3,31),yieldStep);
}
async function advanceDemo(initial,target,yieldStep){
  let state=structuredClone(initial);
  while(state.clock.day<target){
    for(const e of pendingReports(state))state=acknowledgeReport(state,e.id);
    const fixture=dueMatch(state);
    if(fixture){fixture.res=simpleResult(state,fixture);resolveOtherMatches(state);processRetirement(state);}
    else{
      const result=advanceDay(state);if(!result.advanced)throw new Error(result.reason);
      state=result.state;
      if(state.clock.day%7===0)await yieldStep();
    }
  }
  for(const e of pendingReports(state))state=acknowledgeReport(state,e.id);
  return state;
}
