// 画面用の見通し。いまの選択（次の月の段階）で月次処理を先まで回し、最初に払えない月を返す。
import {calendar,dayFromDate} from './clock.js';
import {financeMonth} from './finance.js';
import {equipSubOf,planCost} from './equipPlans.js';

export function equipOutlook(state,limit=12) {
  if(!state.club.finance||!planCost(equipSubOf(state).next))return null;
  const copy={...state,clock:{...state.clock},club:{...state.club,finance:{...state.club.finance},equipSub:structuredClone(equipSubOf(state))}};
  const start=calendar(state.clock.day);
  for(let i=1;i<=limit;i++){
    const month=(start.month-1+i)%12+1,year=start.year+Math.floor((start.month-1+i)/12);
    copy.clock.day=dayFromDate(year,month,1);
    financeMonth(copy);
    if(copy.club.equipSub.stopped)return {months:i-1,year,month};
  }
  return null;
}
