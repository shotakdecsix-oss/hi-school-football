import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {ownPlayers} from '../players.js';
import {dayFromDate} from '../clock.js';
import {advanceDay} from '../advance.js';
import {readReports} from './reportHelpers.js';
import {squadRatings,highSchoolRank} from '../playerPresentation.js';
import {trainingFatigueFactor,menuForDay} from '../training.js';
import {recordInjuries,matchAvailable,recoverInjuries,INJURIES} from '../injuries.js';
import {coachAction} from '../clubActivities.js';
import {ensureCandidates,recruitmentAction,scoutingRanges,admissionChance} from '../recruiting.js';
import {unpack,serialize,deserialize} from '../save.js';
import {createSeason,seasonCompetitions,settleCompetitions,processRetirement,eligibleFor} from '../competitions.js';
import {manOfTheMatch} from '../matchSession.js';
import {baseSetup,prepareFriendly} from '../friendly.js';
import {graduateCareer,careerLabel} from '../generation.js';
import {randomInt,PURPOSE} from '../rng.js';

const legacy=JSON.parse(await readFile(new URL('../fixtures/v11.json',import.meta.url),'utf8'));
const restored=unpack(legacy);
assert.equal(restored.meta.schemaVersion,SCHEMA_VERSION);
assert.deepEqual(restored.persons,legacy.world.persons);
assert.deepEqual(restored.club.training,legacy.world.club.training);
assert.ok(Math.abs((1-trainingFatigueFactor(50))*100-22.73)<.02);

let rated=advanceDay(newGame(340)).state;
const id=ownPlayers(rated)[0].id;
const prior=squadRatings(ownPlayers(rated))[id];
rated.persons[id].play.ab.fill(150);
for(let i=1;i<5;i++)rated=advanceDay(readReports(rated)).state;
const rating=rated.inbox.find(r=>r.kind==='growth').params.ratings.find(r=>r.id===id);
assert.equal(highSchoolRank(150),'S');
assert.deepEqual(rating.from,[prior.stars,prior.rank]);
assert.deepEqual(rating.to,[5,'S']);
assert.notEqual(careerLabel({...rated.persons[id],life:{now:graduateCareer(rated.persons[id])}}),'未定');

const teams=[0,1].map(k=>({players:Array.from({length:11},(_,i)=>({id:`p${k}-${i}`})),bench:[{id:`r${k}`}]}));
const mom=manOfTheMatch({teams},[[10,10,1,3,0,1],[12,1,1,14,13,0],[16,1,1,14,-1,0],[22,6,0,0]]);
assert.equal(mom.player.id,'r1');
assert.equal(mom.goals,2);
assert.equal(mom.slot,3);

let scout=newGame(346);
scout.clock.day=dayFromDate(2026,10,1);
ensureCandidates(scout);scout=readReports(scout);
const candidate=scout.recruit.pool[1];
Object.assign(scout.persons[candidate].pers,{local:45,coop:55,amb:50});
scout=recruitmentAction(scout,candidate,'scout');
const first=admissionChance(scout,candidate),wide=scoutingRanges(scout,candidate);
scout.clock.day++;
scout=recruitmentAction(scout,candidate,'scout');
assert.ok(admissionChance(scout,candidate)>first);
assert.ok(scoutingRanges(scout,candidate).every((r,i)=>r.low>=wide[i].low&&r.high<=wide[i].high));

let camp=newGame(20);
camp.clock.day=dayFromDate(2026,7,20);camp.club.training.lastDay=camp.clock.day-1;
const coachTarget=ownPlayers(camp)[0].id;
camp=coachAction(camp,'meeting',coachTarget);
assert.equal(camp.persons[coachTarget].play.cond.form,2);
assert.throws(()=>coachAction(camp,'camp'),/使用済み/);
camp=advanceDay(readReports(camp)).state;
camp=coachAction(camp,'camp');
assert.equal(menuForDay(camp,camp.clock.day).menu,'camp');
for(let i=0;i<3;i++)camp=advanceDay(readReports(camp)).state;
const result=camp.inbox.find(e=>e.kind==='camp');
assert.ok(result.params.attended>0&&result.params.players.length>0);
assert.deepEqual(deserialize(serialize(camp)),camp);

const hurt=newGame(2),p=ownPlayers(hurt)[0];
p.play.cond.fatigue=100;p.pers.inj=70;
while(randomInt(hurt.meta.seed,PURPOSE.injury,p.id,4,0,9999)>=100)hurt.meta.seed++;
recordInjuries(hurt,0,[[p.id,1]],true);
const injury=p.play.cond.injury;
assert.ok(injury&&INJURIES[injury.kind]);
assert.equal(matchAvailable(p,injury.until-1),false);
hurt.clock.day=injury.until;recoverInjuries(hurt);
assert.equal(matchAvailable(p,injury.until),true);
assert.ok(hurt.inbox.some(e=>e.kind==='injury'&&e.params.recovered));

const world=createSeason(newGame(44));
function finish(comp,preferOwn=true) {
  while(comp.status!=='complete'){
    for(const matchId of comp.rounds.at(-1)){
      const m=world.matches[matchId],a=preferOwn?m.away===world.ownSchool:m.home===world.ownSchool;
      m.res={h:a?0:1,a:a?1:0,pk:null,et:false};
    }
    settleCompetitions(world);
  }
}
finish(seasonCompetitions(world).find(c=>c.code==='championship'));
finish(seasonCompetitions(world).find(c=>c.code==='rookie'));
const national=seasonCompetitions(world).find(c=>c.code==='national'),kanto=seasonCompetitions(world).find(c=>c.code==='winterKanto');
assert.ok(national.teams.includes(world.ownSchool)&&kanto.teams.includes(world.ownSchool));
assert.equal(national.plan.days[0],dayFromDate(2027,1,4));
assert.equal(eligibleFor(world,world.matches[kanto.rounds[0][0]])(ownPlayers(world).find(p=>p.grade===3)),false);
assert.equal(processRetirement(world),false);
finish(national,false);
assert.equal(processRetirement(world),true);
assert.ok(ownPlayers(world).filter(p=>p.grade===3).every(p=>p.life.now.role==='retired-player'));
assert.deepEqual(deserialize(serialize(world)),world);
const smallSquad=structuredClone(world), upcoming=smallSquad.matches[kanto.rounds[0][0]];
smallSquad.clock.day=upcoming.day;
for(const player of ownPlayers(smallSquad).filter(p=>p.grade===1))
  player.play.cond.injury={kind:'bruise',until:upcoming.day+4};
const available=baseSetup(smallSquad,eligibleFor(smallSquad,upcoming));
assert.equal(available.selection.length,12);
assert.equal(prepareFriendly(smallSquad,available).input.teams[0].bench.length,1);
console.log('OK v11移行・疲労係数・評価変動・卒業進路・MOM・視察・合宿・傷害と回復・冬大会と全国敗退での引退');
