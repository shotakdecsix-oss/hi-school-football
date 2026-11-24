import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {migrate} from '../migrate.js';
import {unpackRaw,serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {createSeason,dueMatch,simpleResult,resolveOtherMatches,prepareOfficial,completeOfficial,processRetirement} from '../competitions.js';
import {practiceOpponent,PRACTICE_RECENT,syncCoach,changeFriendlyFrequency,goalOptions,chooseGoal,ownFixtures,orderedPlayers,growthMark} from '../coach.js';
import {advanceDay} from '../advance.js';
import {baseSetup,selectionScore} from '../friendly.js';
import {ownPlayers} from '../players.js';
import {readReports} from './reportHelpers.js';
import {MatchSession} from '../matchSession.js';
import {calendar,dayFromDate} from '../clock.js';
import {zoneCoverage,region} from '../zoneLayout.js';
import {tabTo6} from '../../render/zoneedit.js';
import {startNextSeason} from '../seasonTransition.js';

const old=unpackRaw(JSON.parse(await readFile(new URL('../fixtures/v7.json',import.meta.url),'utf8'))),before=structuredClone(old),up=migrate(old);
assert.equal(up.meta.schemaVersion,SCHEMA_VERSION);assert.deepEqual(up.persons,old.persons);assert.deepEqual(up.matches,old.matches);assert.deepEqual(up.club.training,{...old.club.training,restThreshold:null});assert.deepEqual(old,before);
assert.deepEqual(up.club.coach,{friendly:'monthly',goal:null});assert.deepEqual(deserialize(serialize(up)),up);
const initial=createSeason(newGame(81)),original=structuredClone(initial),planned=syncCoach(initial);
assert.deepEqual(initial,original);assert.deepEqual(syncCoach(planned),planned);assert.deepEqual(checkState(planned),[]);
const practice=ownFixtures(planned).find(m=>m.autoPractice);assert.ok(practice);assert.equal(calendar(practice.day).weekday,6);
const none=changeFriendlyFrequency(planned,'none');assert.ok(!none.matches[practice.id]);assert.ok(!none.comps[practice.comp]);assert.ok(planned.matches[practice.id]);
const conflict=structuredClone(planned),official=ownFixtures(conflict).find(m=>conflict.comps[m.comp].profile);official.day=practice.day+1;
assert.ok(!syncCoach(conflict).matches[practice.id]); // 勝ち上がり等で同じ週へ追加された場合もキャンセル。
const holiday=structuredClone(planned);
holiday.clock.day=dayFromDate(2026,12,29);
holiday.club.coach.friendly='weekly';
holiday.matches[practice.id].day=dayFromDate(2027,1,2);
assert.ok(!ownFixtures(syncCoach(holiday)).some(m=>m.autoPractice&&m.day>=holiday.clock.day));
holiday.clock.day=dayFromDate(2027,1,4);
delete holiday.matches[practice.id];
delete holiday.comps[practice.comp];
assert.ok(ownFixtures(syncCoach(holiday)).some(m=>m.autoPractice&&m.day===dayFromDate(2027,1,9)));
const person=ownPlayers(initial)[1],fresh=structuredClone(person),tired=structuredClone(person);fresh.play.cond.fatigue=0;tired.play.cond.fatigue=90;
assert.ok(selectionScore(fresh,'CB')>selectionScore(tired,'CB'));tired.play.cond.fatigue=0;tired.play.cond.form=-3;fresh.play.cond.form=3;assert.ok(selectionScore(fresh,'CB')>selectionScore(tired,'CB'));
assert.ok(orderedPlayers(ownPlayers(initial)).slice(0,12).every(p=>p.grade===3));assert.equal(orderedPlayers(ownPlayers(initial),'位置')[0].play.pos.GK,20);
for(const option of goalOptions(planned)){const chosen=chooseGoal(planned,option.level);assert.deepEqual(checkState(chosen),[]);assert.deepEqual(deserialize(serialize(chosen)),chosen);assert.equal(planned.club.coach.goal,null);}
const damaged=structuredClone(planned);damaged.club.coach.friendly='bad';assert.throws(()=>deserialize(serialize(damaged)));
assert.equal(region('1a 3c').r1,3);const coverage=zoneCoverage(Array(10).fill('1a 3c'));assert.equal(coverage.filter(n=>n>0).length,9);assert.equal(coverage[2*5+1],10);
assert.equal(zoneCoverage(Array(10).fill('1a 3c'),6).length,30);assert.throws(()=>zoneCoverage(Array(10).fill('9a'),6));
assert.ok(growthMark(1).includes('↑'));assert.ok(growthMark(3).includes('↑↑'));assert.ok(growthMark(10).includes('↑↑↑'));
console.log('OK v7→v8・月1の予約/重複防止/頻度なし/公式戦優先・目標選択・能力/適性/疲労/調子の選出・カバー四角と5×6の計算');
const old8=unpackRaw(JSON.parse(await readFile(new URL('../fixtures/v8.json',import.meta.url),'utf8'))),old8copy=structuredClone(old8),next9=migrate(old8);
assert.deepEqual(checkState(old8),[]); // IndexedDBは移行前の形式も検査してからbackupする。
assert.equal(next9.meta.schemaVersion,SCHEMA_VERSION);assert.deepEqual(next9.club.tactics[0].zones,tabTo6(old8.club.tactics[0].zones));
assert.deepEqual(next9.persons,old8.persons);assert.deepEqual(next9.matches,old8.matches);assert.deepEqual(next9.club.training,{...old8.club.training,restThreshold:null});assert.deepEqual(old8,old8copy);
assert.deepEqual(checkState(next9),[]);assert.deepEqual(deserialize(serialize(next9)),next9);
console.log('OK v8→v9は公開変換で基本戦術だけを5×6へ移行、既存能力/練習/試合は保持');

function step(s){s=syncCoach(readReports(s));const m=dueMatch(s);if(m){m.res=simpleResult(s,m);resolveOtherMatches(s);processRetirement(s);return syncCoach(s);}return syncCoach(advanceDay(s).state);}
let at=planned;while(at.clock.day<practice.day)at=step(at);
const setup=baseSetup(at),session=prepareOfficial(at,setup,practice.id),match=new MatchSession(session.input);match.advance(Infinity);
const result=match.result(),completed=syncCoach(completeOfficial(at,session,result));assert.ok(completed.matches[practice.id].res);assert.equal(completed.comps[practice.comp].status,'complete');assert.deepEqual(checkState(completed),[]);assert.deepEqual(deserialize(serialize(completed)),completed);
const monthly=changeFriendlyFrequency(completed,'monthly');assert.deepEqual(monthly.matches[practice.id],completed.matches[practice.id]);
let annual=chooseGoal(syncCoach(initial),1),guard=0;
while(annual.clock.day<364){annual=step(annual);if(++guard>500)throw new Error('年度進行が停止');}
assert.deepEqual(checkState(annual),[]);
const practices=ownFixtures(annual).filter(m=>m.autoPractice),months=new Set(practices.map(m=>`${calendar(m.day).year}/${calendar(m.day).month}`));
assert.equal(months.size,practices.length);assert.ok(practices.length>0);
const week=d=>d-(calendar(d).weekday+6)%7;
for(const m of practices)assert.ok(!ownFixtures(annual).some(o=>annual.comps[o.comp].profile&&week(o.day)===week(m.day)));
assert.deepEqual(annual,deserialize(serialize(annual)));
// 練習試合の相手: 毎回同じにならず、直近4回と被らず、強さに幅があり、同じ状態なら同じ（追F）
{
  const oppOf=(st,m)=>m.home===st.ownSchool?m.away:m.home,seq=st=>ownFixtures(st).filter(m=>m.autoPractice).sort((a,b)=>a.day-b.day).map(m=>oppOf(st,m));
  let wk=chooseGoal(changeFriendlyFrequency(syncCoach(initial),'weekly'),1),g=0;
  while(wk.clock.day<364){wk=step(wk);if(++g>500)throw new Error('週1の年度進行が停止');}
  const o=seq(wk);assert.ok(o.length>=20,'週1の練習試合が少ない '+o.length);
  assert.ok(new Set(o).size>=8,'練習相手が少ない '+new Set(o).size);
  for(let i=0;i<o.length;i++)assert.ok(!o.slice(Math.max(0,i-PRACTICE_RECENT),i).includes(o[i]),`直近${PRACTICE_RECENT}回と相手が被る ${i}`);
  const pw=[...new Set(o)].map(id=>wk.schools[id].power);assert.ok(Math.max(...pw)-Math.min(...pw)>=1.5,'強さの幅が小さい');
  assert.deepEqual(seq(annual).length>0,true);
  const others=Object.values(initial.schools).filter(p=>p.id!==initial.ownSchool&&Number.isFinite(p.power));
  assert.equal(practiceOpponent(initial,others,200),practiceOpponent(structuredClone(initial),others,200));
}
const following=startNextSeason(readReports(annual));assert.equal(following.club.coach.goal,null);assert.equal(following.archive.records['goal:2026'].year,2026);assert.deepEqual(checkState(following),[]);
console.log(`OK 自動練習試合の実エンジン結果を保存・1年度の月1/公式戦優先・目標保持（練習試合${practices.length}試合、他の年度通し結果は試験用の簡易計算）`);
