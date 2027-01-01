// B56（SHO 2026-12-06 案1）: 学校の実績・OB の活躍を、既にある記録から毎回計算して勧誘に効かせる。保存項目は足さない（版23のまま）。
// 実績点 = 過去の年度の成績（0〜100。standing.js の seasonScore と同じ尺度）の指数移動平均。
// OB 点 = 卒業生がキャリアで届いた最高の段階（careers.js の lv）の重み付き合計。J 入り・代表は大、大学・社会人は小。
// 記録が空なら加点は 0（従来と同じ）。
import {calendar} from './clock.js';
import {leagueScore,cupScore} from './standing.js';
import {profileOfState} from './seasonProfile.js';
import {invitationResultPrize} from './invitationCup.js';

export const ACH_ALPHA=.5;      // 実績点の移動平均の重み（新しい年度ほど効く）
export const ACH_MAX=7;         // 実績点が満点（100）のときの入部見込みの加点（pt）
export const OB_MAX=8;          // OB 点が十分大きいときの入部見込みの加点（pt）
export const OB_HALF=12;        // OB 点がこの値のとき、OB の加点は OB_MAX の半分
export const LEGACY_MAX=15;     // 入部見込みの加点の上限（pt）
export const POOL_MAX=6;        // 候補の質（格に足す値）の上限。上位層の出現が少し増える程度
// 卒業生1人の重み: 到達した最高の段階 lv（0 大学・社会人 … 6 世界のトップクラブ）。日本代表に入ったことがあれば加算
export const OB_LV_W=[.25,1,1.5,3,4,5,6];
export const OB_NT_W=3;
const FOOTBALL=['professionalFootball','universityFootball','communityFootball'];
const r1=x=>Math.round(x*10)/10;

// 1年度の成績（0〜100）。記録（archive.records['season:年'].competitions）と大会（state.comps）から。大会が無い・参加していなければ null
function yearScore(state,year){
  const rec=state.archive.records?.[`season:${year}`],own=state.ownSchool,tiers=profileOfState(state)?.tiers?.length||0,lg=[],cups=[];
  for(const row of rec?.competitions||[]){
    const c=state.comps?.[row.id];
    if(!c||c.code==='invitation'||!c.teams?.includes(own))continue;
    if(c.kind==='league'){const v=Array.isArray(c.table)?leagueScore(c,own,tiers):null;if(v!==null)lg.push(v);continue;}
    if(row.champion){cups.push(100);continue;}
    cups.push(cupScore(Math.max(0,(row.played||0)-1),Math.max(1,Math.ceil(Math.log2(Math.max(2,c.teams.length))))));
  }
  const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  return lg.length&&cups.length?.7*avg(lg)+.3*avg(cups):lg.length?avg(lg):cups.length?avg(cups):null;
}
// 実績点（0〜100）。年度順に指数移動平均。記録が無ければ 0
export function achievementPoints(state){
  let e=null;
  for(const s of [...(state.archive.seasons||[])].sort((a,b)=>a.year-b.year)){
    const v=yearScore(state,s.year);
    if(v!==null)e=e===null?v:e+(v-e)*ACH_ALPHA;
  }
  return e===null?0:r1(e);
}
// OB 点（0 以上）。就職・進学（サッカーを続けない）は数えない
export function alumniPoints(state){
  let sum=0;
  for(const a of Object.values(state.archive.alumni||{})){
    if(!FOOTBALL.includes(a?.grad?.role)||!Array.isArray(a.log))continue;
    const lv=Math.max(a.cur?.lv||0,...a.log.map(l=>l[1]||0)),nt=a.cur?.nt||a.log.some(l=>l[2]);
    sum+=OB_LV_W[Math.max(0,Math.min(6,lv))]+(nt?OB_NT_W:0);
  }
  return r1(sum);
}
// 入部見込みへの加点の内訳（pt）。achPts・obPts は小数1桁、bonus は合計（上限 LEGACY_MAX）
// intake = 入部する年度（4月）。新チームの目標の +2 は、判定した直後の4月には使わず、その次に入部する選手から。
export const NEWTEAM_PTS=2;
export function legacyOf(state,intake=calendar(state.clock.day).season+1){
  const goal=state.archive.records?.[`goal:${intake-2}`]?.final?.result.some(r=>r.newTeam&&r.status==='achieved')?NEWTEAM_PTS:0;
  const invitationPts=invitationResultPrize(state,intake-2);
  const ach=achievementPoints(state),ob=alumniPoints(state);
  const achPts=r1(ACH_MAX*ach/100),obPts=r1(OB_MAX*ob/(ob+OB_HALF));
  return {ach,ob,achPts,obPts,goalPts:goal,invitationPts,base:r1(Math.min(LEGACY_MAX,achPts+obPts)),bonus:r1(Math.min(LEGACY_MAX,achPts+obPts+goal+invitationPts))};
}
// 候補の質（standing.js の intakeOf('pool') の格に足す値）。加点の最大に比例
export const poolBonus=state=>r1(POOL_MAX*legacyOf(state).base/LEGACY_MAX); // 候補の質には新チームの目標の分を入れない
// 勧誘画面の1行（加点が無ければ ''）
export function legacyReason(state){
  const l=legacyOf(state);
  if(l.bonus<=0)return '';
  const why=[l.achPts>0?'過去の戦績':'',l.obPts>0?'卒業生の活躍':'',l.goalPts>0?'新チームの目標の達成':'',l.invitationPts>0?'招待杯の成績':''].filter(Boolean).join('と');
  return `${why}で入部の見込み +${l.bonus}%`;
}
