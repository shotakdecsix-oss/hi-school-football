import {calendar} from './clock.js';
import {addGenerationNotice} from './generation.js';
import {YEAR_EVENTS} from './yearCycle.js';
import {ownPlayers,isActivePlayer,primaryPosition,POSITIONS} from './players.js';
import {INTAKE_ROLES,admissionResult,estimatedRank} from './recruiting.js';
import {graduateRole} from './careers.js';
import {isConversionPosition} from './conversion.js';

// 2〜3月の「次の代づくり」の通知。保存するのは通知の種類と年度だけ（中身は開いたときに、日付と既存の状態から作る）。
export const YEAR_EVENT_KINDS=['result','captain','career','review'];
export const YEAR_EVENT_TITLE={result:'勧誘の結果発表',captain:'次期主将・背番号の検討',career:'3年生の進路発表',review:'年度の振り返りと来年度の目標'};
export function recordYearEvents(state) {
  const c=calendar(state.clock.day);
  const e=YEAR_EVENTS.find(x=>YEAR_EVENT_KINDS.includes(x.id)&&x.m===c.month&&x.d===c.date);
  if(!e||state.inbox.some(n=>n.kind==='yearEvent'&&n.params?.event===e.id&&n.params.year===c.season))return;
  addGenerationNotice(state,'yearEvent',{year:c.season,event:e.id},false);
}
export const validYearEvent=item=>item.need===false&&!!item.params&&YEAR_EVENT_KINDS.includes(item.params.event)&&Number.isSafeInteger(item.params.year)&&item.params.year>=2026;

const seniors=state=>ownPlayers(state).filter(p=>p.grade===3);
const stayers=state=>ownPlayers(state).filter(p=>isActivePlayer(p)&&p.grade<=2);
// 勧誘の結果（年度更新の判定と同じ式。視察・声かけは1月末で締め切るので、2月以降は結果が固定）
// 過去の年度は、年度更新で残した記録から（state.recruit はその時点で空になる）。見立てのランクは残っていないので null
export const yearClosed=(state,year)=>state.archive.seasons.some(s=>s.year===year);
export function intakeResult(state,season=calendar(state.clock.day).season) {
  const rec=state.archive.records[`recruit:${season}`];
  if(rec)return rec.invited.map(id=>({id,joins:rec.joined.includes(id),position:primaryPosition(state.persons[id]),rank:null}));
  if(yearClosed(state,season))return [];
  const r=state.recruit,year=season+1,out=[];
  for(const id of r.pool)if(r.offers[id]==='invited')out.push({id,joins:admissionResult(state,id,year),position:primaryPosition(state.persons[id]),rank:estimatedRank(state,id)});
  return out;
}
// 来年度の人数の見込み。一般入部は年度更新と同じ並び（INTAKE_ROLES から入部者のポジションを除く）
export function nextYearOutlook(state) {
  const joined=intakeResult(state).filter(x=>x.joins),roles=INTAKE_ROLES.slice();
  for(const j of joined){const at=roles.indexOf(j.position);roles.splice(at<0?roles.length-1:at,1);}
  const counts=Object.fromEntries(POSITIONS.map(p=>[p,0]));
  for(const p of stayers(state))counts[primaryPosition(p)]++;
  for(const pos of [...joined.map(j=>j.position),...roles])counts[pos]++;
  const holes=POSITIONS.filter(p=>counts[p]<=1),surplus=POSITIONS.filter(p=>counts[p]>=(p==='GK'?3:4));
  // コンバート候補: 余りのポジションの在校生のうち、穴のポジションの適性が高い順（GKは対象外）
  const leads=[];
  for(const hole of holes.filter(isConversionPosition)){
    const c=stayers(state).filter(p=>surplus.includes(primaryPosition(p))&&Number.isInteger(p.play.pos[hole])).sort((a,b)=>b.play.pos[hole]-a.play.pos[hole]||a.id-b.id)[0];
    if(c)leads.push({id:c.id,from:primaryPosition(c),to:hole,aptitude:c.play.pos[hole]});
  }
  return {joined,counts,holes,surplus,leads};
}
export function captainOutlook(state) {
  const cap=state.club.captain,out=seniors(state);
  return {vacant:cap!==null&&state.persons[cap]?.grade===3||cap===null,current:cap,numbers:out.map(p=>p.play.no).sort((a,b)=>a-b),candidates:stayers(state).filter(p=>p.grade===2).length};
}
// 3年生の進路の見込み（卒業時の判定 graduateRole と同じ式。3月末までの練習で変わりうる）
export const careerOutlook=state=>seniors(state).map(p=>({id:p.id,role:graduateRole(p).role}));
// 年度更新後に見返すときの主将・空いた背番号・3年生の進路（年度の記録と卒業生から。部員の記録が無ければ null）
export function pastSeniors(state,year) {
  const s=state.archive.seasons.find(x=>x.year===year);
  if(!s?.squad?.length)return null;
  const rows=s.squad.filter(row=>row[3]===3&&state.persons[row[0]]);
  return {captain:s.captain??null,numbers:rows.map(row=>row[1]).sort((a,b)=>a-b),
    careers:rows.map(([id])=>({id,role:state.archive.alumni?.[id]?.grad.role??state.persons[id].life.now.role}))};
}
