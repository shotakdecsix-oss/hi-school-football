// 部費の増額（B70-2・SHO 決定 2026-12-08）。年1回、年度替わり（4月）に前年度の結果で予算へ加える。万円単位。
// 公立・私立は同じ式。記録は archive.records['income:年度']（任意項目。保存の版は変えない）。遡っては払わない。
import {seasonCompetitions} from './competitions.js';
import {standingOf,cupWins} from './standing.js';
import {alumniPoints} from './legacy.js';

export const INCOME={standing:0.3,win:3,champion:20,promotion:20,alumni:2,alumniCap:40};

// year＝終わった年度。格の更新・昇降格・卒業のあとの状態で呼ぶ。
export function clubIncomeOf(state,year,promoted=false) {
  let wins=0,titles=0;
  for(const c of seasonCompetitions(state,year)){
    if(c.kind==='league'||!c.teams.includes(state.ownSchool))continue;
    wins+=cupWins(state,c);
    if(c.champion===state.ownSchool)titles++;
  }
  const standing=Math.round(standingOf(state)*INCOME.standing);
  const support=wins*INCOME.win+titles*INCOME.champion+(promoted?INCOME.promotion:0);
  const alumni=Math.min(INCOME.alumniCap,Math.round(alumniPoints(state)*INCOME.alumni));
  return {year,standing,support,wins,titles,promoted,alumni,total:standing+support+alumni};
}
// state を直接書く（呼ぶ側が複製している）。同じ年度は一度だけ。
export function payClubIncome(state,year,promoted) {
  const finance=state.club.finance,key=`income:${year}`;
  if(!finance||state.archive.records[key])return;
  const income=clubIncomeOf(state,year,promoted);
  finance.budget+=income.total;
  state.archive.records[key]=income;
}
