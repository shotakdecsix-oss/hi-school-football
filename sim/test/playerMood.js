import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {AB} from '../../engine/abil.js';
import {ENGINE_VERSION} from '../../engine/consts.js';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {ownPlayers} from '../players.js';
import {coachAction} from '../clubActivities.js';
import {playerMood,moodTrainingFactor,moodMatchFactor,reviewPlayerMood} from '../playerMood.js';
import {baseSetup,prepareFriendly,completeFriendly,engineAbilities} from '../friendly.js';
import {advanceDay} from '../advance.js';
import {changeWeek} from '../training.js';
import {unpack,serialize,deserialize} from '../save.js';
import {readReports} from './reportHelpers.js';

const v12=JSON.parse(await readFile(new URL('../fixtures/v12.json',import.meta.url),'utf8')), migrated=unpack(v12);
assert.equal(migrated.meta.schemaVersion,SCHEMA_VERSION);
assert.deepEqual(migrated.persons,v12.world.persons);
assert.equal(playerMood(ownPlayers(migrated)[0],0).motivation,63);

const start=changeWeek(newGame(601),Array(7).fill({menu:'pass',intensity:'normal'}));
const p=ownPlayers(start).find(p=>!baseSetup(start).selection.includes(p.id));
assert.deepEqual(playerMood(p,0),{motivation:50,dissatisfied:0,concerns:[],driveDays:0});
assert.throws(()=>coachAction(start,'listen',p.id),/不満はありません/);
const encouraged=coachAction(start,'meeting',p.id);
assert.equal(playerMood(encouraged.persons[p.id],0).motivation,70);
assert.equal(encouraged.persons[p.id].play.cond.form,2);
assert.throws(()=>coachAction(encouraged,'challenge',p.id),/使用済み/);

const driven=coachAction(start,'challenge',p.id), boosted=driven.persons[p.id];
assert.equal(playerMood(boosted,6).driveDays,1);
assert.equal(playerMood(boosted,7).driveDays,0);
assert.ok(moodTrainingFactor(boosted,6)>moodTrainingFactor(boosted,7));
assert.throws(()=>coachAction({...driven,clock:{day:1}},'challenge',p.id),/すでに奮起/);
const beforeAdvance=serialize(driven);
assert.deepEqual(deserialize(beforeAdvance),driven);
const march=advanceDay(start).state, bonus=advanceDay(driven).state;
assert.ok(bonus.club.training.progress[p.id].points[AB.PAS]>march.club.training.progress[p.id].points[AB.PAS]);

const concerned=structuredClone(p);
concerned.play.cond.fatigue=80;
reviewPlayerMood(concerned,7,{teamPlayed:true,minutes:0});
assert.equal(concerned.play.cond.concerns.playingTime,0);
reviewPlayerMood(concerned,14,{teamPlayed:true,minutes:0});
assert.ok(concerned.play.cond.concerns.playingTime>0);
assert.ok(playerMood(concerned,14).dissatisfied>=24);
const before=concerned.play.cond.concerns.playingTime;
concerned.play.cond.fatigue=0;
reviewPlayerMood(concerned,21,{teamPlayed:true,minutes:30});
assert.ok(concerned.play.cond.concerns.playingTime<before);
assert.ok(moodMatchFactor(concerned)<1);
const withConcern=structuredClone(start);
withConcern.persons[p.id]=concerned;
const heard=coachAction(withConcern,'listen',p.id);
assert.equal(playerMood(heard.persons[p.id],0).dissatisfied,0);
assert.ok(engineAbilities(heard.persons[p.id],'CB')[AB.CON]>engineAbilities(concerned,'CB')[AB.CON]);
assert.equal(engineAbilities(heard.persons[p.id],'CB')[AB.SHT],engineAbilities(concerned,'CB')[AB.SHT]);

let played=start;
for(let d=0;d<12;d++){
  if(d===0||d===7){
    const setup=baseSetup(played,q=>q.id!==p.id&&!q.play.cond.injury), session=prepareFriendly(played,setup);
    played=completeFriendly(played,session,{
      finished:true,engine:ENGINE_VERSION,check:'abcd1234',score:[0,0],shots:[0,0],events:[[108000,5]],input:session.input
    });
  }
  played=advanceDay(readReports(played)).state;
}
assert.ok(playerMood(played.persons[p.id],12).concerns.some(c=>c.key==='playingTime'));
assert.deepEqual(deserialize(serialize(played)),played);
console.log('OK 意欲・不満の旧セーブ移行、行動枠、奮起期間、練習係数、試合能力、週次の出場機会');
