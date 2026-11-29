import {upgradeSchoolNames} from '../schoolNames.js';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {calendar,dayFromDate} from '../clock.js';
import {createSeason,dueMatch,resolveOtherMatches,seasonCompetitions,processRetirement,prepareOfficial,completeOfficial,eligibleFor} from '../competitions.js';
import {advanceDay} from '../advance.js';
import {seasonEnded} from '../seasonReview.js';
import {readReports} from './reportHelpers.js';
import {startNextSeason,transitionReason} from '../seasonTransition.js';
import {ownPlayers,isActivePlayer} from '../players.js';
import {baseSetup,prepareFriendly,completeFriendly,replayInput,validateSetup} from '../friendly.js';
import {MatchSession} from '../matchSession.js';
import {migrate} from '../migrate.js';
import {serialize,deserialize,unpackRaw,pack} from '../save.js';
import {checkState} from '../check.js';

// 大会全体の通しは既知の得点を注入。自校エンジンの入力・再生は別途実行する。
let retirementFixture;
export function finishYear(initial,{lose=false}={}){
  let s=initial,retiredAbilities=null;
  while(!seasonEnded(s)){
    s=readReports(s);
    const m=dueMatch(s);
    if(m){
      const win=!(lose&&s.comps[m.comp].code==='championship');
      const selfHome=m.home===s.ownSchool;
      m.res={h:selfHome===win?3:0,a:selfHome===win?0:3,pk:null,et:false};
      resolveOtherMatches(s);
      if(processRetirement(s)){
        retiredAbilities=ownPlayers(s).filter(p=>!isActivePlayer(p)).map(p=>[p.id,p.play.ab.slice()]);
        retirementFixture??=structuredClone(s);
      }
    }else{
      const result=advanceDay(s);assert.equal(result.advanced,true);s=result.state;
    }
  }
  if(retiredAbilities)for(const [id,ab] of retiredAbilities)assert.deepEqual(s.persons[id].play.ab,ab);
  return readReports(s);
}
const legacy=unpackRaw(JSON.parse(await readFile(new URL('../fixtures/v4.json',import.meta.url),'utf8'))),old=structuredClone(legacy);
const migrated=migrate(legacy);assert.equal(migrated.meta.schemaVersion,SCHEMA_VERSION);const expected=structuredClone(legacy);expected.meta.schemaVersion=SCHEMA_VERSION;expected.club.training.restThreshold=null;expected.recruit.year=2026;expected.club.coach={friendly:"monthly",goal:null};expected.club.training.week=expected.club.training.week.map(e=>({...e,pm:{menu:e.menu,intensity:e.intensity}}));upgradeSchoolNames(expected);expected.club.finance=migrated.club.finance;expected.schools[expected.ownSchool].facility=0;assert.deepEqual(migrated,expected);assert.deepEqual(legacy,old);
assert.deepEqual(migrated.persons,legacy.persons);assert.deepEqual(checkState(migrated),[]);
console.log('OK v4→v5は日付・人物・練習・過去試合を保持し過去の引退/卒業を捏造しない');

let state=createSeason(newGame(100021));const initial=structuredClone(state), originalIds=ownPlayers(state).map(p=>p.id);
assert.throws(()=>startNextSeason(state),/年度末/);
// 実エンジンの試合を卒業前に保存し、複数年後にも同じ入力で再生する。
const session=prepareFriendly(state,baseSetup(state)),engine=new MatchSession(session.input);engine.advance(Infinity);
state=completeFriendly(state,session,engine.result());const past=structuredClone(state.matches[session.id]);
let end=finishYear(state,{lose:true});
assert.equal(end.clock.day,364);assert.equal(ownPlayers(end).filter(isActivePlayer).length,24);
const retired=ownPlayers(end).find(p=>p.grade===3), beforeAbility=retired.play.ab.slice();
assert.equal(retired.life.now.role,'retired-player');assert.ok(!baseSetup(end).selection.includes(retired.id));
assert.throws(()=>validateSetup(end,{...baseSetup(end),selection:[retired.id,...baseSetup(end).selection.slice(1)]}),/出場可能/);
assert.equal(processRetirement(end),false);
const corrupt=structuredClone(end);corrupt.comps[seasonCompetitions(corrupt)[0].id].status='active';assert.match(transitionReason(corrupt),/未消化/);
const blocked=structuredClone(end);blocked.inbox.push({id:'test',day:364,kind:'test',need:true,done:false});assert.match(transitionReason(blocked),/報告/);
const prior=structuredClone(end),next=startNextSeason(end);
// メモ10: 自校の卒業生のうち、卒業後すぐプロ入りした人は通知（alumni・gradpro）に入る。プロ以外は入らない
{const y=calendar(end.clock.day).season,grads=ownPlayers(end).filter(p=>p.grade===3).map(p=>p.id),items=next.inbox.filter(e=>e.kind==='alumni'&&e.params.year===y&&e.params.items.some(i=>i.note==='gradpro')).flatMap(e=>e.params.items);
 const pros=grads.filter(id=>next.archive.alumni[id].grad.role==='professionalFootball');
 assert.deepEqual(items.map(i=>i.id).sort(),pros.slice().sort(),'プロ入りの卒業生の通知が合わない');
 for(const i of items){assert.equal(i.age,18);assert.ok(next.archive.alumni[i.id].cur.lv>=1);assert.ok(next.inbox.find(e=>e.params?.items?.includes(i)).need===false);}}
assert.deepEqual(end,prior);assert.deepEqual(startNextSeason(end),next);assert.throws(()=>startNextSeason(next),/年度末/);
assert.equal(next.clock.day,365);assert.equal(calendar(next.clock.day).season,2027);assert.equal(ownPlayers(next).length,36);
assert.deepEqual([1,2,3].map(g=>ownPlayers(next).filter(p=>p.grade===g).length),[12,12,12]);
assert.equal(Object.values(next.persons).filter(p=>p.status==='graduate').length,12);
assert.equal(new Set(ownPlayers(next).map(p=>p.play.no)).size,36);
assert.deepEqual(next.persons[retired.id].play.ab,beforeAbility);assert.equal(next.persons[retired.id].school,null);
assert.equal(next.archive.seasons[0].squad.length,36);assert.equal(next.archive.records['season:2026'].year,2026);
assert.equal(seasonCompetitions(next).length,4);assert.equal(Object.keys(next.schools).length,Object.keys(end.schools).length);
assert.ok(seasonCompetitions(next).every(c=>c.season===2027&&c.plan.days.every(day=>day>=365)));
assert.ok(next.inbox.some(e=>e.kind==='generation'&&e.need&&!e.done));assert.equal(advanceDay(next).advanced,false);
assert.deepEqual(deserialize(serialize(next)),next);assert.deepEqual(checkState(next),[]);
const badRecord=structuredClone(next);badRecord.archive.records['season:2026'].year=2027;assert.ok(checkState(badRecord).includes('年度記録が不正です'));
const badGraduate=structuredClone(next);badGraduate.persons[retired.id].grade=4;assert.ok(checkState(badGraduate).includes('部員情報が不正です'));
console.log('OK 3年生引退・出場除外・成長停止・卒業12/進級24/入部12・年度記録・二重更新拒否・報告待ち・学校ID維持');

state=next;
for(const year of [2027,2028]){
  const complete=finishYear(readReports(state));
  assert.equal(complete.clock.day,dayFromDate(year+1,3,31));
  state=startNextSeason(complete);assert.deepEqual(checkState(state),[]);
  assert.deepEqual(deserialize(serialize(state)),state);
}
assert.equal(calendar(state.clock.day).season,2029);assert.equal(ownPlayers(state).length,36);
assert.ok(originalIds.every(id=>state.persons[id].status==='graduate'));
assert.equal(state.archive.seasons.length,3);assert.equal(new Set(Object.keys(state.persons)).size,108);
assert.deepEqual(state.matches[past.id],past);
const replay=new MatchSession(replayInput(state.matches[past.id]));replay.advance(Infinity);assert.equal(replay.result().check,past.own.check);
assert.equal(seasonCompetitions(state).length,4);assert.equal(Object.keys(state.comps).length,23);
console.log('OK 3回の年度更新・うるう年・全初期世代の卒業・過去の実エンジン試合の再生一致・今季と過年度の分離');

// 翌年度最初の公式戦も本物のエンジンへ接続する。
let playable=readReports(next);
while(!dueMatch(playable))playable=advanceDay(readReports(playable)).state;
const fixture=dueMatch(playable),eligible=eligibleFor(playable,fixture);
const setup=baseSetup(playable,eligible),freshman=ownPlayers(playable).find(p=>p.grade===1&&eligible(p));
if(!setup.selection.includes(freshman.id))setup.selection[setup.selection.length-1]=freshman.id;
const official=prepareOfficial(playable,setup,dueMatch(playable).id),match=new MatchSession(official.input);
match.advance(Infinity);const finished=completeOfficial(playable,official,match.result());assert.deepEqual(checkState(finished),[]);
assert.equal(finished.comps[finished.matches[official.id].comp].season,2027);
console.log('OK 新入生を含む翌年度チームで公式戦を完了し保存できる');

// 年度目標: 年度更新で最終判定・報酬が一度だけ確定し、目標なしの更新と予算の差が報酬額に一致する
{const {chooseGoal,goalOptions,syncCoach}=await import('../coach.js');
 let g0=syncCoach(createSeason(newGame(7)));const plain=finishYear(structuredClone(g0));
 g0=chooseGoal(g0,goalOptions(g0)[1].level);g0.club.coach.goal.extras=[{id:'goals',kind:'goals',target:{perMatch:0},baseline:0,startDay:0,deadlineDay:99999999}];
 const endG=finishYear(g0),a=startNextSeason(endG),b=startNextSeason(plain),rec=a.archive.records['goal:2026'];
 assert.ok(rec.final&&rec.final.extras[0].status==='achieved'&&rec.final.paid);assert.equal(a.club.coach.goal,null);
 assert.equal(rec.final.reward.amount,Math.min(rec.final.reward.cap,rec.final.reward.items.reduce((n,i)=>n+i.amount,0)));
 assert.ok(rec.final.reward.items.some(i=>i.what==='物語の目標'));
 assert.equal(a.club.finance.budget-b.club.finance.budget,rec.final.reward.amount);
 assert.ok(!('goal:2026' in b.archive.records));
 assert.deepEqual(deserialize(serialize(a)),a);assert.deepEqual(checkState(a),[]);}
console.log('OK 年度目標: 年度更新で最終判定・報酬が一度だけ確定');

// UI確認用。通常のテストではファイルを作らない。
if(process.argv.includes('--fixture')){
  const index=process.argv.indexOf('--fixture'),target=process.argv[index+1];
  if(!target)throw new Error('出力先を指定してください');
  await writeFile(target,JSON.stringify(pack(end)));
  await writeFile(target.replace(/\.json$/,'-retirement.json'),JSON.stringify(pack(retirementFixture)));
  console.log('OK 年度末/引退のUI試験セーブを出力');
}
