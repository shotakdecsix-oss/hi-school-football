import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {ownPlayers,primaryPosition} from '../players.js';
import {AB} from '../../engine/abil.js';
import {squadRatings} from '../playerPresentation.js';
import {manOfTheMatch,EVENT} from '../matchSession.js';
import {coachAction} from '../clubActivities.js';
import {motivationGain,applyMoodAction,reviewPlayerMood} from '../playerMood.js';
import {playerBreakthrough,todayBreakthrough,acknowledgeBreakthrough} from '../growthTracking.js';
import {advanceDay} from '../advance.js';
import {changeWeek} from '../training.js';
import {syncCoach} from '../coach.js';
import {ensureCandidates,discoverRecruit,setRecruitHidden,recruitmentAction,recruitRecommendation,scoutRank,admissionChance} from '../recruiting.js';
import {calendar,dayFromDate} from '../clock.js';
import {acknowledgeReport} from '../seasonReview.js';
import {randomInt,PURPOSE} from '../rng.js';
import {serialize,deserialize,unpack} from '../save.js';


const squad=structuredClone(ownPlayers(newGame(44))).slice(0,5);
squad.forEach((p,i)=>p.play.ab.fill(i<4?70:100));
const ratings=squadRatings(squad);
assert.deepEqual(squad.map(p=>ratings[p.id].stars),[2,2,2,2,5]);
assert.ok(Object.values(squadRatings(squad.slice(0,4))).every(r=>r.stars===3));

const teams=Array.from({length:2},(_,t)=>({players:Array.from({length:11},(_,i)=>({id:`${t}-${i}`})),bench:[]}));
const saves=Array.from({length:10},(_,i)=>[i,EVENT.SAVE,1,11]);
assert.equal(manOfTheMatch({teams},[...saves,[12,EVENT.GOAL,0,7,-1,0],[16,EVENT.GOAL,0,3,-1,0]]).player.id,'0-3');
assert.equal(manOfTheMatch({teams},saves).player.id,'1-0');

const p=squad[0],positive=structuredClone(p),reactive=structuredClone(p);
Object.assign(positive.pers,{coop:70,work:70,stab:70,amb:30});
Object.assign(reactive.pers,{coop:30,work:30,stab:30,amb:70});
assert.ok(motivationGain(positive,20)>motivationGain(reactive,20));
for(const q of [positive,reactive]){
  q.play.cond.fatigue=80;q.play.cond.concerns={playingTime:10,workload:10,missedWeeks:1};
  reviewPlayerMood(q,7,{teamPlayed:true,minutes:0});
}
assert.ok(reactive.play.cond.concerns.workload>positive.play.cond.concerns.workload);
assert.ok(reactive.play.cond.concerns.playingTime>positive.play.cond.concerns.playingTime);
assert.equal(applyMoodAction(reactive,'challenge',7,0),true);
assert.equal(reactive.play.cond.morale,90);
assert.equal(reactive.play.cond.driveUntil,14);

let baseline=changeWeek(newGame(20),Array(7).fill({menu:'basic',intensity:'normal'}));
const target=ownPlayers(baseline).find(p=>!p.play.pos.GK);
let coached=coachAction(baseline,'instruction',target.id,AB.TRP);
assert.equal(coached.persons[target.id].play.cond.instruction.until,7);
assert.deepEqual(deserialize(serialize(coached)),coached);
for(let i=0;i<7;i++){
  baseline=advanceDay(baseline,{force:true}).state;
  coached=advanceDay(coached,{force:true}).state;
  if(i===0)assert.ok(coached.club.training.progress[target.id].points[AB.TRP]>baseline.club.training.progress[target.id].points[AB.TRP]);

}
const expired=structuredClone(coached);
delete expired.persons[target.id].play.cond.instruction;
assert.deepEqual(advanceDay(coached,{force:true}).state.club.training.progress[target.id],advanceDay(expired,{force:true}).state.club.training.progress[target.id]);
assert.ok(coached.archive.growth.team.length>1);
assert.ok(coached.persons[target.id].play.ab[AB.TRP]>=baseline.persons[target.id].play.ab[AB.TRP]);

const scout=newGame(5);
scout.clock.day=dayFromDate(2026,10,1);
ensureCandidates(scout);
scout.inbox.forEach(n=>n.done=true);
const id=scout.recruit.pool[0];
assert.equal(recruitRecommendation(scout,id).label,'視察してから判断');
const hidden=setRecruitHidden(scout,id,true);
assert.throws(()=>recruitmentAction(hidden,id,'scout'),/候補/);
const seen=recruitmentAction(setRecruitHidden(hidden,id,false),id,'scout');
assert.notEqual(recruitRecommendation(seen,id).label,'視察してから判断');

const evaluation=structuredClone(seen),candidate=evaluation.persons[id];
const peers=ownPlayers(evaluation).filter(p=>p.grade<=2&&primaryPosition(p)===primaryPosition(candidate));
assert.equal(peers.length,2);
peers.forEach(p=>p.play.ab.fill(10));
Object.assign(candidate.pers,{local:50,coop:30,amb:40});
for(const [ability,rank] of [[50,'E'],[38,'F'],[28,'G']]){
  candidate.play.ab.fill(ability);
  evaluation.recruit.obs[id]=100;
  assert.equal(scoutRank(evaluation,id),rank);
  for(const observation of [100,75]){
    evaluation.recruit.obs[id]=observation;
    const {label,reason}=recruitRecommendation(evaluation,id);
    assert.equal(label,'おすすめ');
    assert.match(reason,/発展途上/);
    assert.doesNotMatch(reason,/入部の見込み/);
  }
}

evaluation.recruit.obs[id]=100;
Object.assign(candidate.pers,{local:40,coop:20,amb:40}); // 入部見込み50%
peers.forEach(p=>p.play.ab.fill(50));
candidate.play.ab.fill(60);
assert.equal(recruitRecommendation(evaluation,id).label,'戦力として期待');
candidate.play.ab.fill(54);
assert.equal(recruitRecommendation(evaluation,id).label,'おすすめ');
peers[1].grade=3;
assert.deepEqual(recruitRecommendation(evaluation,id),{
  label:'補強向き',
  reason:`${primaryPosition(candidate)}の人数補強を検討できます。現時点の力は発展途上と見ています。`
});
const recommendation=recruitRecommendation(evaluation,id),highChance=admissionChance(evaluation,id);
Object.assign(candidate.pers,{local:0,coop:0,amb:30});
assert.ok(admissionChance(evaluation,id)<highChance);
assert.deepEqual(recruitRecommendation(evaluation,id),recommendation);
const savedRecommendation=recruitRecommendation(seen,id),beforeRecommendation=JSON.stringify(seen);
assert.deepEqual(recruitRecommendation(seen,id),savedRecommendation);
assert.equal(JSON.stringify(seen),beforeRecommendation);
assert.deepEqual(recruitRecommendation(deserialize(serialize(seen)),id),savedRecommendation);
candidate.play.ab.fill(28);
assert.equal(recruitRecommendation(evaluation,id).label,'見送りも検討');

for(const success of [true,false]){
  const next=structuredClone(scout);
  while((randomInt(next.meta.seed,PURPOSE.discoverRecruit,next.ownSchool,next.clock.day,0,99)<35)!==success)next.meta.seed++;
  const result=discoverRecruit(next);
  assert.equal(result.recruit.pool.length,success?13:12);
  assert.equal(result.club.actions.slots[0].kind,'discover');
  assert.deepEqual(deserialize(serialize(result)),result);
}
const birthday=newGame(3),person=ownPlayers(birthday)[0],date=calendar(0);
person.born=dayFromDate(2010,date.month,date.date);
const announced=syncCoach(birthday),event=announced.inbox.find(e=>e.kind==='birthday');
assert.ok(event?.params.players.includes(person.id));
assert.equal(syncCoach(acknowledgeReport(announced,event.id)).inbox.find(e=>e.id===event.id).done,true);
for(const [trigger,points] of [['training',65000],['spontaneous',0]]){
  const game=newGame(1),person=ownPlayers(game)[1];
  while(randomInt(game.meta.seed,PURPOSE.playerBreakthrough,person.id,7,0,9999)>=5)game.meta.seed++;
  const hit=playerBreakthrough(game,person,{points:[points],weekMinutes:0},7);
  assert.equal(hit.trigger,trigger);
  assert.ok(hit.gains.size>=4);
  assert.equal(playerBreakthrough(game,person,{points:[points],weekMinutes:0},7),null);
}
let weekly=newGame(111);
const prospect=ownPlayers(weekly)[0],monday=5;
while(randomInt(weekly.meta.seed,PURPOSE.playerBreakthrough,prospect.id,monday,0,9999)>=5)weekly.meta.seed++;
for(let day=0;day<monday;day++)weekly=advanceDay(weekly,{force:true}).state;
const news=todayBreakthrough(weekly);
assert.ok(news?.params.breakthroughs.some(b=>b.id===prospect.id));
assert.equal(news.need,true);
const closed=deserialize(serialize(acknowledgeBreakthrough(weekly,news.id)));
assert.equal(todayBreakthrough(closed),undefined);
assert.equal(closed.inbox.find(e=>e.id===news.id).done,false);
console.log('OK v15移行、標準偏差★、MOM、性格と奮起、7日間の指導、チーム曲線、誕生日、勧誘、飛躍');
