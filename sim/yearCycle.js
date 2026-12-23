import {calendar,dayFromDate,dateLabel} from './clock.js';
import {seasonCompetitions,isRetirementLoss} from './competitions.js';
import {winterCupDays} from './seasonProfile.js';
import {ownPlayers,isActivePlayer} from './players.js';
import {shortComp} from './coach.js';
// 一年のサイクル（暦の見せ方）。保存は持たず、日付と既存の状態から毎回作る。
export const QUARTERS=[
  {months:[4,5,6],name:'4〜6月',theme:'新年度の立ち上げ・リーグ戦と総体予選'},
  {months:[7,8,9],name:'7〜9月',theme:'夏合宿・選手権予選の準備'},
  {months:[10,11,12],name:'10〜12月',theme:'選手権予選・新人戦、新入部員の視察・勧誘'},
  {months:[1,2,3],name:'1〜3月',theme:'冬の大会、勧誘の締切と次の代づくり、年度のしめくくり'}
];
export const quarterOf=month=>QUARTERS.find(q=>q.months.includes(month));
// 日付が決まっている予定（月,日）。コードの実際の日付: 合宿 7/20・3/1（sim/clubActivities.js）、冬休み 12/29〜1/3（sim/training.js）、勧誘 10/1〜1/31（sim/recruiting.js）、年度更新 3/31（sim/seasonTransition.js）
export const YEAR_EVENTS=[
  {id:'summerCamp',m:7,d:20,label:'夏合宿の期間が始まる（〜8月末）'},
  {id:'recruitOpen',m:10,d:1,label:'視察・勧誘が始まる（〜1月末）'},
  {id:'winterBreak',m:12,d:29,label:'冬休み（練習は休み。〜1月3日）'},
  {id:'recruitClose',m:1,d:31,label:'視察・勧誘の締切'},
  {id:'result',m:2,d:5,label:'勧誘の結果発表（入部予定者）'},
  {id:'captain',m:2,d:15,label:'次期主将・背番号の検討'},
  {id:'springCamp',m:3,d:1,label:'春合宿の期間が始まる（3月中）'},
  {id:'career',m:3,d:5,label:'3年生の進路発表'},
  {id:'review',m:3,d:20,label:'年度の振り返りと来年度の目標'},
  {id:'transition',m:3,d:31,label:'卒業・年度更新（翌日から新入生が入部）'}
];
export function nextEvents(state,n=3) {
  const day=state.clock.day,c=calendar(day),list=[];
  for(const e of YEAR_EVENTS)for(const y of [c.year,c.year+1]){
    const d=dayFromDate(y,e.m,e.d);
    if(d>=day){list.push({day:d,label:e.label,id:e.id});break;}
  }
  for(const m of Object.values(state.matches)){
    const comp=state.comps[m.comp];
    if(!m.res&&comp?.profile&&(m.home===state.ownSchool||m.away===state.ownSchool)&&m.day>=day)list.push({day:m.day,label:`${shortComp(comp)}の試合`,id:'match'});
  }
  return list.sort((a,b)=>a.day-b.day).slice(0,n);
}
// B196: 日程の「予定」に出す、まだ試合になっていない先の出来事。全国選手権の組合せは県予選の終了時に作るので、
// それまでは期間だけを知らせる。3年生の引退は選手権で敗れた日（processRetirement と同じ条件）。保存は持たない。
export function seasonMilestones(state) {
  const competitions=seasonCompetitions(state),cup=competitions.find(c=>c.code==='championship');
  if(!cup||!cup.teams.includes(state.ownSchool))return [];
  if(Object.values(state.matches).some(m=>isRetirementLoss(state,m,competitions)))return [];
  if(competitions.some(c=>c.code==='national'&&c.champion===state.ownSchool))return [];
  const days=winterCupDays('national',cup.season),short=day=>`${calendar(day).month}/${calendar(day).date}`,list=[];
  const final=cup.plan.days.at(-1);
  if(ownPlayers(state).some(p=>p.grade===3&&isActivePlayer(p)))
    list.push({milestone:true,id:'retirement',day:Math.max(final,state.clock.day),badge:'引退',label:'3年生の引退',note:`選手権で敗れた日（勝ち進むと最長${short(days.at(-1))}）`});
  if(!competitions.some(c=>c.code==='national')&&state.clock.day<=days[0])
    list.push({milestone:true,id:'national',day:days[0],badge:'全国選手権',label:`全国選手権 〜${short(days.at(-1))}`,note:'選手権の県予選で優勝すると出場'});
  return list;
}
export const yearCycle=state=>{
  const c=calendar(state.clock.day),q=quarterOf(c.month);
  return {quarter:q,events:nextEvents(state).map(e=>({...e,date:dateLabel(e.day)}))};
};
