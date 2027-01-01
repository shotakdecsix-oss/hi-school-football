import {copyState} from './cold.js';
import {regionalShort} from './prefs.js';
import {REGIONAL_CUPS} from '../data/prefs/index.js';
import {calendar,dayFromDate} from './clock.js';
import {ownPlayers,roleScore,isActivePlayer,primaryPosition,POSITIONS} from './players.js';
import {baseSetup} from './friendly.js';
import {validExtras,judgeTarget,fillExtras} from './yearGoals.js';
import {seasonCompetitions,isOwnMatch,powerOf,winnerOf,roundLabel,ensureWinterCompetitions} from './competitions.js';
import {trainingFatigueFactor,abilityFatigueFactor,isWinterBreak} from './training.js';
import {RULES} from '../data/rules.js';
import {isCampDay} from './clubActivities.js';
import {recordBirthdays} from './birthdays.js';
import {highSchoolRank} from './playerPresentation.js';
import {randomInt,PURPOSE} from './rng.js';
import {schoolTactics} from './schoolTactics.js';

export const coachDefaults=()=>({friendly:'monthly',goal:null});
export const shortComp=c=>({league:'県L',interhigh:'総体',championship:'選手権',rookie:'新人戦',friendly:'練習試合',national:'全国選手権',interhighNational:'インハイ',regional:REGIONAL_CUPS[c?.region]?.short,winterKanto:regionalShort(c)||'冬の関東予選'}[c?.code]||c?.name||'試合');
export function orderedPlayers(players,order='学年') {
  const pos=p=>POSITIONS.indexOf(primaryPosition(p));
  return players.slice().sort((a,b)=>(order==='位置'?pos(a)-pos(b)||b.grade-a.grade:b.grade-a.grade||pos(a)-pos(b))||a.play.no-b.play.no);
}
export const growthMark=delta=>delta>=10?'飛躍的に成長 ↑↑↑':delta>=3?'かなり成長 ↑↑':delta>0?'少し成長 ↑':'練習を積み重ねています';
export function firstTeamCondition(state) {
  const ids=baseSetup(state).selection.slice(0,11),players=ids.map(id=>state.persons[id]);
  return {fatigue:Math.round(players.reduce((s,p)=>s+p.play.cond.fatigue,0)/11),tired:players.filter(p=>p.play.cond.fatigue>=50).length,
    form:players.reduce((s,p)=>s+p.play.cond.form,0)/11};
}
export function ownStrength(state) {return baseSetup(state).selection.slice(1,11).reduce((s,id)=>s+roleScore(state.persons[id])/10,0)/10;}
export function comparison(state,opponent) {
  const own=Math.round(ownStrength(state)),other=Math.round(powerOf(state,opponent));
  return {own,other,label:own===other?'力は近い':own>other?'自校が優勢の目安':'相手が優勢の目安'};
}
export const ownFixtures=state=>Object.values(state.matches).filter(m=>isOwnMatch(state,m));
export function schoolDisplayName(state,id) {
  const school=state.schools[id];
  if(!school)return '未定';
  const power=powerOf(state,id);
  return `${school.name}（${highSchoolRank(Number.isFinite(power)?power*10:0)}）`;
}
export const nextOfficial=state=>ownFixtures(state).filter(m=>!m.res&&state.comps[m.comp]?.profile).sort((a,b)=>a.day-b.day)[0]||null;
export function competitionProgress(state,comp) {
  if(!comp.teams.includes(state.ownSchool))return '出場なし';
  if(comp.kind==='league') {
    const index=comp.table.findIndex(row=>row[0]===state.ownSchool);
    if(index<0||!(comp.table[index][1]>0))return '未開幕';
    // 招待杯は順位決定戦の前まで、順位表が A組4校→B組4校の並び（invitationCup.js）
    if(comp.code==='invitation'&&comp.status!=='complete')return `${index<4?'A':'B'}組 ${index%4+1}位`;
    return `${index+1}位`;
  }
  if(comp.champion===state.ownSchool)return '優勝';
  const own=ownFixtures(state).filter(m=>m.comp===comp.id);
  if(!own.some(m=>m.res))return comp.rounds.some(round=>round.some(id=>state.matches[id]?.res))?'初戦待ち':'未開幕';
  const latest=own.sort((a,b)=>b.round-a.round)[0];
  if(!latest)return '対戦未定';
  const stage=roundLabel(comp,latest.round);
  return `${stage}${latest.res&&winnerOf(latest)!==state.ownSchool?'敗退':'進出'}`;
}
const monday=day=>day-(calendar(day).weekday+6)%7;
const alloc=(s,k)=>`${k}${(s.meta.nextId[k]++).toString(36)}`;

// その週に公式戦がある（トーナメントで勝ち進めば入る日も含む）か
function weekBusy(s) {
  const officials=ownFixtures(s).filter(m=>s.comps[m.comp]?.profile);
  const potential=seasonCompetitions(s).filter(c=>c.kind==='cup'&&c.status!=='complete'&&c.teams.includes(s.ownSchool)&&!officials.some(m=>m.comp===c.id&&m.res&&winnerOf(m)!==s.ownSchool)).flatMap(c=>c.plan.days);
  return day=>officials.some(o=>monday(o.day)===monday(day))||potential.some(d=>monday(d)===monday(day));
}
// 画面の進行/再開/試合完了時に呼ぶ純粋な同期処理。通常の大会モデルは変更しない。
export function syncCoach(initial) {
  const s=copyState(initial),year=calendar(s.clock.day).season;
  ensureWinterCompetitions(s);
  recordBirthdays(s);
  s.club.coach??=coachDefaults();
  const settings=s.club.coach;
  if(settings.goal&&settings.goal.year!==year){s.archive.records[`goal:${settings.goal.year}`]=settings.goal;settings.goal=null;}
  fillExtras(s); // 物語の目標: 出ている候補を全部追う（足りない枠だけ足す。B101）
  const fixtures=ownFixtures(s),busyWeek=weekBusy(s);
  for(const m of fixtures.filter(m=>m.autoPractice)) {
    if(m.res){s.comps[m.comp].status='complete';continue;}
    const olderFriendly=fixtures.some(o=>o.id!==m.id&&s.comps[o.comp]?.code==='friendly'&&o.day<m.day&&calendar(o.day).year===calendar(m.day).year&&calendar(o.day).month===calendar(m.day).month);
    if(m.day>=s.clock.day&&(isWinterBreak(m.day)||isCampDay(s,m.day)||settings.friendly==='none'||settings.friendly==='monthly'&&olderFriendly||busyWeek(m.day))) {
      delete s.comps[m.comp];delete s.matches[m.id];
    }
  }
  if(settings.friendly==='none'||!seasonCompetitions(s).length)return s;
  const week=monday(s.clock.day),day=week+5,date=calendar(day);
  if(day<s.clock.day||day>=dayFromDate(year+1,3,31)||date.season!==year||isWinterBreak(day)||isCampDay(s,day))return s;
  if(busyWeek(day)||ownFixtures(s).some(m=>monday(m.day)===week))return s;
  if(settings.friendly==='monthly'&&ownFixtures(s).some(m=>s.comps[m.comp]?.code==='friendly'&&calendar(m.day).year===date.year&&calendar(m.day).month===date.month))return s;
  const others=Object.values(s.schools).filter(p=>p.id!==s.ownSchool&&!p.nationalGuest&&Number.isFinite(p.power)&&p.power>0);
  if(!others.length)return s;
  const away=practiceOpponent(s,others,day),comp=alloc(s,'c'),id=alloc(s,'m');
  s.comps[comp]={id:comp,code:'friendly',name:'練習試合',kind:'league',season:year,level:0,teams:[s.ownSchool,away],rounds:[[id]],table:[],status:'active'};
  s.matches[id]={id,comp,round:1,day,home:s.ownSchool,away,venue:'練習場',res:null,own:null,rules:{...RULES.league},autoPractice:true};
  return s;
}
// 練習試合の相手（自動）: 自校との強さの差が PRACTICE_BAND 以内の学校から、強さの順に均等に PRACTICE_POOL 校を候補にし、
// 直近 PRACTICE_RECENT 回の練習相手を除いて、日付と保存の種で決める（同じ状態なら同じ相手）。
// 以前は「強さが最も近い1校」で固定され、毎回同じ相手になっていた（追F）。候補は 14校・±2 → 20校・±3（追G）。保存形式は変えない（直近の相手は既存の試合記録から数える）。
export const PRACTICE_POOL=20,PRACTICE_BAND=3,PRACTICE_RECENT=4;
export function practiceOpponent(s,others,day){
  const own=ownStrength(s),byPower=[...others].sort((a,b)=>a.power-b.power||a.id.localeCompare(b.id));
  let band=byPower.filter(p=>Math.abs(p.power-own)<=PRACTICE_BAND);
  if(band.length<PRACTICE_RECENT+2)band=[...others].sort((a,b)=>Math.abs(a.power-own)-Math.abs(b.power-own)||a.id.localeCompare(b.id)).slice(0,PRACTICE_POOL).sort((a,b)=>a.power-b.power||a.id.localeCompare(b.id));
  const near=band.length<=PRACTICE_POOL?band:Array.from({length:PRACTICE_POOL},(_,i)=>band[Math.round(i*(band.length-1)/(PRACTICE_POOL-1))]);
  const recent=new Set(ownFixtures(s).filter(m=>s.comps[m.comp]?.code==='friendly').sort((a,b)=>b.day-a.day||b.id.localeCompare(a.id)).slice(0,PRACTICE_RECENT).map(m=>m.home===s.ownSchool?m.away:m.home));
  const pool=near.filter(p=>!recent.has(p.id)),list=(pool.length?pool:near).sort((a,b)=>a.id.localeCompare(b.id));
  return list[randomInt(s.meta.seed,PURPOSE.opponent,day,7001,0,list.length-1)].id;
}
// ---- 手動の練習試合（学校の一覧から相手を選ぶ） ----
// 一覧: 自校以外の学校。強さ（段位）・陣形・スタイルを添える（選手の能力は出さない）。並びは強さが近い順。
export function practiceCandidates(state) {
  const own=ownStrength(state);
  return Object.values(state.schools).filter(p=>p.id!==state.ownSchool&&!p.nationalGuest&&Number.isFinite(p.power)&&p.power>0)
    .sort((a,b)=>Math.abs(a.power-own)-Math.abs(b.power-own)||a.id.localeCompare(b.id))
    .map(p=>{const t=schoolTactics(state,p.id);return {id:p.id,name:p.name,rank:highSchoolRank(p.power*10),power:p.power,formation:t.formation,style:t.style,styleName:t.styleName,notes:t.notes};});
}
// 組める日: 今日以降で、公式戦・合宿・年末年始の休養にかからず、その週に他の試合がない土曜日（8週先まで）
export function nextPracticeDay(state) {
  const s=state,year=calendar(s.clock.day).season,busy=weekBusy(s),fixtures=ownFixtures(s);
  for(let w=monday(s.clock.day);w<=monday(s.clock.day)+7*8;w+=7){
    const day=w+5,date=calendar(day);
    if(day<s.clock.day||day>=dayFromDate(year+1,3,31)||date.season!==year||isWinterBreak(day)||isCampDay(s,day)||busy(day)||fixtures.some(m=>monday(m.day)===w))continue;
    return day;
  }
  return null;
}
export function bookPractice(state,schoolId) {
  if(!practiceCandidates(state).some(c=>c.id===schoolId))throw new Error('練習試合の相手に選べない学校です');
  const day=nextPracticeDay(state);
  if(day===null)throw new Error('この先8週間に練習試合を組める土曜日がありません（公式戦・合宿・休養日の週を除く）');
  const s=copyState(state),comp=alloc(s,'c'),id=alloc(s,'m');
  s.comps[comp]={id:comp,code:'friendly',name:'練習試合',kind:'league',season:calendar(day).season,level:0,teams:[s.ownSchool,schoolId],rounds:[[id]],table:[],status:'active'};
  s.matches[id]={id,comp,round:1,day,home:s.ownSchool,away:schoolId,venue:'練習場',res:null,own:null,rules:{...RULES.league}};
  return s;
}
// 手動で組んだ（まだ行っていない）練習試合だけ取り消せる。自動の予約は頻度の設定で調整する。
export function manualPractices(state) { return ownFixtures(state).filter(m=>!m.res&&!m.autoPractice&&state.comps[m.comp]?.code==='friendly').sort((a,b)=>a.day-b.day); }
export function cancelPractice(state,matchId) {
  const m=state.matches[matchId];
  if(!m||m.res||m.autoPractice||state.comps[m.comp]?.code!=='friendly')throw new Error('取り消せる練習試合ではありません');
  const s=copyState(state);delete s.comps[m.comp];delete s.matches[matchId];return s;
}
export function changeFriendlyFrequency(state,frequency) {
  if(!['monthly','weekly','none'].includes(frequency))throw new Error('練習試合の頻度が不正です');
  const next=copyState(state);next.club.coach.friendly=frequency;return syncCoach(next);
}
export function goalOptions(state) {
  const power=ownStrength(state),comps=seasonCompetitions(state).filter(c=>c.teams.includes(state.ownSchool));
  return ['着実','標準','挑戦'].map((label,i)=>({label,level:i,year:calendar(state.clock.day).season,
    targets:comps.map(c=>{
      if(c.kind==='league'){
        const expected=1+c.teams.filter(id=>id!==state.ownSchool&&powerOf(state,id)>power).length;
        return {comp:c.id,kind:'rank',value:Math.max(1,Math.min(c.teams.length,expected+2-i*2))};
      }
      const stronger=c.teams.filter(id=>id!==state.ownSchool&&powerOf(state,id)>power).length;
      return {comp:c.id,kind:'wins',value:Math.min(c.plan.days.length,Math.max(1,Math.floor(Math.log2(c.teams.length/(stronger+1)))+i))};
    })}));
}
// 到達型（学校が出す結果の目標）。トーナメントのある大会だけ候補に出す。
export function reachOptions(state) {
  const cups=seasonCompetitions(state).filter(c=>c.kind==='cup'&&c.teams.includes(state.ownSchool)&&c.plan.days.length>=4);
  return cups.flatMap((c,ci)=>[8,4].filter(n=>c.plan.days.length>=Math.log2(n)+2).map(n=>({label:`${shortComp(c)}でベスト${n}`,level:10+ci*2+(n===8?0:1),year:calendar(state.clock.day).season,targets:[{comp:c.id,kind:'reach',value:n}]})));
}
export function chooseGoal(state,level) {
  const goal=[...goalOptions(state),...reachOptions(state)].find(o=>o.level===level);if(!goal)throw new Error('目標を選んでください');
  const next=copyState(state),old=next.club.coach.goal;
  if(old&&old.year===goal.year)for(const k of ['extras','revision','notified'])if(old[k]!==undefined)goal[k]=old[k]; // 結果の目標を選び直しても、追加目標は残す
  if(old&&old.year===goal.year)goal.targets=[...goal.targets,...old.targets.filter(t=>t.newTeam)]; // 新チームの目標は残す
  next.club.coach.goal=goal;return next;
}
export function goalProgress(state,target) { return judgeTarget(state,target).text; }
export function validateCoach(state) {
  const c=state.club.coach,g=c?.goal;
  return !!c&&['monthly','weekly','none'].includes(c.friendly)&&(g===null||!!g&&Number.isInteger(g.year)&&g.year===calendar(state.clock.day).season&&(Number.isInteger(g.level)&&g.level>=0||g.level===null&&Array.isArray(g.targets)&&g.targets.every(t=>t.newTeam===true))&&
    Array.isArray(g.targets)&&g.targets.every(t=>state.comps[t.comp]?.season===g.year&&['rank','wins','reach'].includes(t.kind)&&Number.isInteger(t.value)&&t.value>0)&&validExtras(g));
}

export function teamFatigueImpact(state) {
  const players=ownPlayers(state).filter(isActivePlayer),n=players.length;
  const mean=fn=>n?players.reduce((s,p)=>s+fn(p.play.cond.fatigue),0)/n:0;
  return {count:n,fatigue:Math.round(mean(f=>f)),abilityLoss:Math.round(mean(f=>(1-abilityFatigueFactor(f))*100)),trainingLoss:Math.round(mean(f=>(1-trainingFatigueFactor(f))*100))};
}
