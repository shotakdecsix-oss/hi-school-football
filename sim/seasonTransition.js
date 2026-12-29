import {calendar,dayFromDate} from './clock.js';
import {createSeason,seasonCompetitions} from './competitions.js';
import {seasonEnded,seasonReview,processReports} from './seasonReview.js';
import {ownPlayers,addPlayers,assignSquads,primaryPosition} from './players.js';
import {processTrainingDay,initializePlayerTraining} from './training.js';
import {addGenerationNotice,graduateCareer} from './generation.js';
import {baseSetup,saveBaseSetup} from './friendly.js';
import {NAME_MATERIALS} from './materials.js';
import {ensureCandidates,enrollRecruits,admittedRecruits} from './recruiting.js';
import {updateStanding,intakeOf} from './standing.js';
import {payClubIncome,clubIncomeOf} from './clubIncome.js';
import {offerSponsor} from './sponsor.js';
import {profileOfState} from './seasonProfile.js';
import {hasTiers,promoteRelegate,tierName} from './leagueTiers.js';
import {recordGrowthHistory} from './growthHistory.js';
import {startAlumni,advanceAlumni} from './careers.js';
import {resetDiscipline} from './suspensions.js';
import {financeMonth} from './finance.js';
import {equipmentMonth} from './equipment.js';
import {finalizeGoal,payReward} from './yearGoals.js';
import {endConversion} from './conversion.js';
import {recordTraitAdmission} from './traits.js';
import {foldChanges,foldOldReports} from './foldReports.js';
import {touchArchive} from './cold.js';
import {recordClubTalk} from './clubTalk.js';

export function transitionReason(state) {
  if(!seasonEnded(state))return '年度末の3月31日だけ更新できます';
  if(state.inbox.some(e=>e.need&&!e.done))return '先に届いている報告を確認してください';
  const comps=seasonCompetitions(state);
  if(comps.some(c=>c.status!=='complete')||Object.values(state.matches).some(m=>!m.res&&state.comps[m.comp]?.season===calendar(state.clock.day).season))return '今季の未消化試合・未完了大会があります';
  if(state.archive.seasons.some(s=>s.year===calendar(state.clock.day).season))return 'この年度は更新済みです';
  return '';
}
export function startNextSeason(state) {
  const reason=transitionReason(state);if(reason)throw new Error(reason);
  const next=structuredClone(state),year=calendar(state.clock.day).season;
  ensureCandidates(next);
  const admitted=admittedRecruits(state,year+1); // 2/5 の発表と同じ材料で、何も書き換える前に決める
  // 3月31日の練習も一度だけ終える。旧年度の人員・学年で処理する。
  next.clock.day=dayFromDate(year+1,4,1);
  processTrainingDay(next,state.clock.day);
  financeMonth(next);
  equipmentMonth(next);
  processReports(next,state.clock.day);
  if(next.club.coach?.goal){finalizeGoal(next,year);payReward(next,year);next.club.coach.goal=null;} // 年度目標の最終判定（3月31日の練習のあと・卒業前）。年度キーで一度だけ
  const review=seasonReview(next,year),squad=ownPlayers(next).map(p=>[p.id,p.play.no,primaryPosition(p),p.grade]);
  next.archive.seasons.push({year,results:review.competitions.map(c=>({comp:c.id,...(c.rank?{rank:c.rank}:{round:c.played})})),squad,captain:next.club.captain??null,awards:[],notes:[]});
  next.archive.numbers[year]=Object.fromEntries(squad.map(row=>[row[1],row[0]])); // 年度の背番号（番号→人物）
  next.archive.records[`season:${year}`]={...structuredClone(review),playSec:next.meta.playSec};
  next.archive.records[`season:${year}`].summary.changes=foldChanges(review.summary.changes); // 年の成長は選手・能力ごとの差だけ残す
  foldOldReports(next,year); // 去年度より前の週報・月報を年の集計へ
  touchArchive(next);
  advanceAlumni(next,year); // すでに卒業した人を1年進める（昇格・移籍・代表・引退）
  recordGrowthHistory(next,next.clock.day-1); // 卒業前の最後の足跡（3月31日の日付。卒業生の最終値を残す）
  const graduates=ownPlayers(next).filter(p=>p.grade===3).map(p=>p.id);
  for(const id of graduates){
    const p=next.persons[id];p.status='graduate';p.school=null;p.grade=null;
    endConversion(next,p);
    p.life.now={kind:'graduate',org:null,role:startAlumni(next,p,year)}; // 進路は全国の同学年での順位で決め、卒業後を追跡する（sim/careers.js）
    p.life.log.push([year,'graduation',{day:state.clock.day,school:state.ownSchool}]);
    delete next.club.training.progress[id];delete next.club.training.baseline[id];
  }
  next.schools[next.ownSchool].roster=next.schools[next.ownSchool].roster.filter(id=>!graduates.includes(id));
  if(graduates.includes(next.club.captain))next.club.captain=null; // 卒業で主将は空席（新年度の前に監督が任命）
  for(const p of ownPlayers(next)){
    p.grade++;p.play.season={apps:0,min:0,g:0,a:0};
    p.life.log.push([year+1,'promotion',{day:next.clock.day,grade:p.grade}]);
    next.club.training.baseline[p.id]=p.play.ab.slice();
  }
  updateStanding(next,year); // 学校の格を、今年度の成績へ寄せる
  const recruited=enrollRecruits(next,year+1,admitted),intake=intakeOf(next,'general');
  const general=addPlayers(next,NAME_MATERIALS,next.ownSchool,Array(recruited.roles.length).fill(1),year+1,recruited.roles,0,intake.thr,intake.shift);
  for(const id of general)recordTraitAdmission(next.persons[id],next.clock.day,next.meta.seed);
  const entrants=[...recruited.joined,...general];
  next.schools[next.ownSchool].roster.push(...general);
  for(const id of entrants)initializePlayerTraining(next,next.persons[id]);
  assignSquads(next);
  next.club.actions={day:next.clock.day,slots:[]};
  // 週予定・パターン・端数・未決済の練習ポイントは保持。過去の試合入力も変更しない。
  const profile=profileOfState(next);
  let leagueNotice=null;
  if(hasTiers(profile)){ // 県リーグの昇降格（自校の組は実際の順位表、他の組は簡易結果）
    const lg=seasonCompetitions(next,year).find(c=>c.code==='league'&&c.tier!==undefined),me=next.schools[next.ownSchool];
    if(lg&&lg.status==='complete'){
      const before=tierName(profile,lg.tier,lg.block),rank=lg.table.findIndex(r=>r[0]===next.ownSchool)+1;
      const moves=promoteRelegate(next,profile,year,lg),rec={from:before,rank,to:tierName(profile,me.tier,me.block),move:me.tier<lg.tier?'up':me.tier>lg.tier?'down':'stay'};
      next.archive.records[`league:${year}`]=rec;
      // 上位リーグの入れ替え（K1の昇格校・降格校）も知らせる
      leagueNotice={year,...rec,k1Up:moves.filter(m=>m[2]===0).map(m=>m[0]),k1Down:moves.filter(m=>m[1]===0).map(m=>m[0])};
    }
  }
  payClubIncome(next,year,leagueNotice?.move==='up'); // 部費の増額（評判・後援会・OB。4月の予算へ）
  const cupWinCount=clubIncomeOf(next,year).wins; // スポンサーの条件に使う（大会を作り直す前に数える）
  resetDiscipline(next); // 警告の累積・出場停止は年度でリセット
  let prepared=createSeason(next,profile);
  prepared=saveBaseSetup(prepared,baseSetup(prepared));
  if(leagueNotice)addGenerationNotice(prepared,'league',leagueNotice,false);
  // 自校の卒業生のプロ入り（高校卒で直接プロへ）。選手名と入団先は報告の表示で startAlumni の記録から決まる
  const proEntries=graduates.filter(id=>prepared.archive.alumni?.[id]?.grad.role==='professionalFootball').map(id=>({id,note:'gradpro',from:0,to:prepared.archive.alumni[id].cur.lv,age:18}));
  if(proEntries.length)addGenerationNotice(prepared,'alumni',{year,items:proEntries},false);
  addGenerationNotice(prepared,'generation',{year:year+1,graduates,entrants,recruited:recruited.joined});
  offerSponsor(prepared,year+1,cupWinCount); // スポンサーの打診（1年契約）
  recordClubTalk(prepared);
  return prepared;
}
