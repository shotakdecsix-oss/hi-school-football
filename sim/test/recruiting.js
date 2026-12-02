import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {makeDemo,finishDemoYear} from '../demo.js';
import {recruitmentAction,scoutingNotes,choosesOwnSchool,actionUsed,openRecruiting} from '../recruiting.js';
import {advanceDay} from '../advance.js';
import {readReports} from './reportHelpers.js';
import {finishYear} from './seasonTransition.js';
import {startNextSeason} from '../seasonTransition.js';
import {ownPlayers} from '../players.js';
import {serialize,deserialize,unpackRaw} from '../save.js';
import {checkState} from '../check.js';
import {dueMatch,simpleResult,resolveOtherMatches,processRetirement} from '../competitions.js';

const initial=newGame(100030);assert.equal(initial.recruit.pool.length,0);
assert.throws(()=>recruitmentAction(initial,'p1','scout'),/10月/);
let demo=await makeDemo('recruiting',100030);
assert.equal(demo.clock.day,183);assert.equal(demo.recruit.pool.length,12);assert.deepEqual(checkState(demo),[]);
assert.deepEqual(await makeDemo('recruiting',100030),demo);
const [accept,reject]=demo.recruit.pool;
Object.assign(demo.persons[accept].pers,{local:70,coop:70,amb:30});
Object.assign(demo.persons[reject].pers,{local:30,coop:30,amb:70});
assert.equal(choosesOwnSchool(demo.persons[accept]),true);assert.equal(choosesOwnSchool(demo.persons[reject]),false);
const untouched=structuredClone(demo);
assert.throws(()=>recruitmentAction(demo,accept,'invite'),/一度視察/);
demo=recruitmentAction(demo,accept,'scout');assert.equal(demo.recruit.obs[accept],25);assert.equal(actionUsed(demo),true);
assert.equal(untouched.recruit.obs[accept],0);assert.ok(scoutingNotes(demo,accept).some(note=>note.includes('持ち味')));
assert.throws(()=>recruitmentAction(demo,reject,'scout'),/使用済み/);
demo=advanceDay(demo).state;assert.equal(actionUsed(demo),false);
demo=recruitmentAction(demo,accept,'invite');assert.equal(demo.recruit.offers[accept],'invited');
assert.deepEqual(deserialize(serialize(demo)),demo);assert.equal(actionUsed(deserialize(serialize(demo))),true);
// その後の日は既存大会の試験用結果を処理しながら進め、別の候補にも声をかける。
const nextFree=state=>{
  let next=structuredClone(state),m;
  while((m=dueMatch(next))){m.res=simpleResult(next,m);resolveOtherMatches(next);processRetirement(next);}
  return advanceDay(readReports(next)).state;
};
demo=recruitmentAction(nextFree(demo),reject,'scout');demo=recruitmentAction(nextFree(demo),reject,'invite');
const voice=structuredClone(demo);
const quickEnd=await finishDemoYear(voice);assert.equal(quickEnd.clock.day,364);assert.deepEqual(quickEnd.recruit.offers,voice.recruit.offers);assert.deepEqual(demo,voice);
const quickAdmission=startNextSeason(quickEnd);assert.ok(quickAdmission.schools[quickAdmission.ownSchool].roster.includes(accept));assert.ok(!quickAdmission.schools[quickAdmission.ownSchool].roster.includes(reject));
const end=finishYear(demo),enrolled=startNextSeason(end),again=startNextSeason(deserialize(serialize(end)));
assert.deepEqual(again,enrolled);assert.equal(ownPlayers(enrolled).length,36);
assert.equal(ownPlayers(enrolled).filter(p=>p.grade===1).length,12);
assert.ok(enrolled.schools[enrolled.ownSchool].roster.includes(accept));assert.ok(!enrolled.schools[enrolled.ownSchool].roster.includes(reject));
assert.deepEqual(enrolled.persons[accept].play.ab,voice.persons[accept].play.ab);assert.equal(enrolled.persons[accept].grade,1);
assert.equal(enrolled.persons[reject].life.now.kind,'other-school');
assert.deepEqual(enrolled.archive.records['recruit:2026'].joined,[accept]);assert.deepEqual(enrolled.archive.records['recruit:2026'].declined,[reject]);
assert.equal(enrolled.recruit.pool.length,0);assert.equal(enrolled.recruit.year,2027);assert.deepEqual(checkState(enrolled),[]);
assert.deepEqual(deserialize(serialize(enrolled)),enrolled);
console.log('OK 10月解禁・候補12人・1日1行動・視察後の声かけ・確約なし・本人の選択・翌春12人へ反映・同じ人物/能力を保持');

const broken=structuredClone(untouched);broken.recruit.obs[accept]=200;assert.ok(checkState(broken).includes('視察・勧誘の記録が不正です'));
const yearEndDemo=await makeDemo('year-end',100030);assert.equal(yearEndDemo.clock.day,364);assert.deepEqual(checkState(yearEndDemo),[]);
assert.equal(startNextSeason(yearEndDemo).clock.day,365);
console.log('OK v5移行は既存人物を保持・壊れた視察値を拒否・年度末の即時確認用データを生成');
