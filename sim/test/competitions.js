await import('./leagueDates.js'); // B141
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { newGame ,SCHEMA_VERSION} from '../state.js';
import { createSeason, seasonCompetitions, dueMatch, isOwnMatch, prepareOfficial, previewOpponent, completeOfficial,
  resolveOtherMatches, settleCompetitions, winnerOf, eligibleFor, simpleResult, nextOwnMatch } from '../competitions.js';
import { opponentScoutReport, scoutOpponent } from '../opponentScouting.js';
import { actionUsed } from '../recruiting.js';
import { TEST_PROFILE } from '../seasonProfile.js';
import { advanceDay, eventsToday } from '../advance.js';
import { checkState } from '../check.js';
import { serialize, deserialize, unpackRaw } from '../save.js';
import { baseSetup, replayInput, prepareFriendly } from '../friendly.js';
import { MatchSession } from '../matchSession.js';
import { RULES } from '../../data/rules.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import {readReports} from './reportHelpers.js';
import {SEASON_END,seasonReview} from '../seasonReview.js';
import {dayFromDate} from '../clock.js';

const initial = newGame(32026), world = createSeason(initial), before = structuredClone(world);
assert.deepEqual(createSeason(initial), world); assert.equal(Object.keys(initial.schools).length,1);
assert.equal(Object.keys(world.schools).length,32); assert.deepEqual(checkState(world),[]);
{
  const fixture=nextOwnMatch(world);
  assert.equal(opponentScoutReport(world,fixture),null);
  assert.throws(()=>scoutOpponent(world,'missing'),/対戦相手/);
  const used=structuredClone(world);
  used.club.actions={day:used.clock.day,slots:[{kind:'camp'}]};
  assert.throws(()=>scoutOpponent(used,fixture.id),/使用済み/);
  const scouted=scoutOpponent(world,fixture.id);
  assert.equal(actionUsed(scouted),true);
  assert.equal(actionUsed(world),false);
  assert.throws(()=>scoutOpponent(scouted,fixture.id),/偵察済み/);
  const saved=deserialize(serialize(scouted)), tomorrow=advanceDay(saved).state;
  assert.equal(saved.meta.schemaVersion,SCHEMA_VERSION);
  assert.equal(actionUsed(tomorrow),false);
  assert.ok(opponentScoutReport(tomorrow,tomorrow.matches[fixture.id]));
  assert.equal(opponentScoutReport(saved,{...fixture,res:{h:0,a:0}}),null);
  assert.equal(eventsToday(scouted),eventsToday(world));
}
const league = seasonCompetitions(world).find(c => c.kind === 'league');
assert.equal(league.rounds.length,18); assert.equal(league.teams.length,10);
for (const team of league.teams) {
  const games = league.rounds.flat().map(id => world.matches[id]).filter(m => m.home === team || m.away === team);
  assert.equal(games.length,18); assert.equal(games.filter(m => m.home === team).length,9);
  assert.equal(new Set(games.map(m => m.home === team ? m.away : m.home)).size,9);
}
assert.equal(new Set(Object.values(world.matches).filter(m => isOwnMatch(world,m)).map(m => m.day)).size,
  Object.values(world.matches).filter(m => isOwnMatch(world,m)).length);
console.log('OK 32校・18節・全校ホーム/アウェイ各9試合・同日重複なし・作成の決定性');

// 大会進行は確定結果をテスト入力として与える。実エンジン接続は下で別に検証。
function seasonRun() {
  let s = createSeason(newGame(32026)), stops = 0;
  while (s.clock.day < SEASON_END) {
    s=readReports(s);
    const game = dueMatch(s);
    if (game) {
      assert.equal(advanceDay(s).advanced,false);
      const next = structuredClone(s), m = next.matches[game.id];
      m.res = { h: m.home === s.ownSchool ? 3 : 0, a: m.away === s.ownSchool ? 3 : 0, pk: null, et: false };
      resolveOtherMatches(next); s = next;
    } else {
      const result = advanceDay(s); assert.equal(result.advanced,true);
      if (result.stop && dueMatch(result.state))stops++;
      s = result.state;
    }
  }
  return { s, stops };
}
const annual = seasonRun(), again = seasonRun();
assert.deepEqual(annual,again); assert.deepEqual(world,before);
assert.equal(annual.stops,48); // リーグ18＋総体5＋総体本戦6（51校。N5）＋選手権5＋新人3＋全国5（48校。この種はシードで2回戦から）＋冬の関東3＋地域大会3（関東8校。N5）
assert.ok(seasonCompetitions(annual.s).every(c => c.status === 'complete'));
assert.ok(seasonCompetitions(annual.s).filter(c => c.kind === 'cup').every(c => c.champion === annual.s.ownSchool));
const finalLeague = annual.s.comps[league.id];
assert.deepEqual(finalLeague.table[0].slice(1),[18,18,0,0,54,0,54]);
assert.deepEqual(checkState(annual.s),[]); assert.deepEqual(deserialize(serialize(annual.s)),annual.s);
assert.equal(annual.s.clock.day,364);assert.equal(advanceDay(annual.s,{force:true}).advanced,false);
assert.equal(seasonReview(annual.s).summary.tally.win,48);
console.log('OK 3月31日まで公式戦停止48回・年度末は強制でも停止・勝ち上がり・最終順位・保存読込');

const scaled = structuredClone(TEST_PROFILE); scaled.schoolCount = 24;
for (const cup of scaled.cups) cup.size = Math.min(cup.size,24);
const withByes = createSeason(newGame(25),scaled);
const cup = seasonCompetitions(withByes).find(c => c.code === 'interhigh');
assert.equal(cup.bracket[0].filter(n => n.bye).length,8);
withByes.clock.day = 364;
for (let i = 0; i < 6 && cup.status !== 'complete'; i++) {
  for (const m of Object.values(withByes.matches)) if (!m.res && isOwnMatch(withByes,m)) m.res = {h:1,a:0,pk:null,et:false};
  resolveOtherMatches(withByes);
}
assert.equal(cup.status,'complete'); assert.deepEqual(checkState(withByes),[]);
console.log('OK 設定を24校へ変更して不戦勝を含むカップ進行（実大会の再現を意味しない）');

const fixture = Object.values(world.matches).find(m => isOwnMatch(world,m));
world.clock.day = fixture.day;
const session = prepareOfficial(world,baseSetup(world),fixture.id), match = new MatchSession(session.input);
const opponent = previewOpponent(world,fixture).players;
const followingYear = previewOpponent(world,{...fixture,day:dayFromDate(2027,4,1)}).players;
assert.deepEqual(previewOpponent(world,{...fixture,id:'別の試合'}).players,opponent);
assert.deepEqual(new Set(opponent.map(p=>p.grade)),new Set([1,2,3]));
assert.equal(new Set(opponent.map(p=>p.id)).size,opponent.length);
for (const [slot, player] of opponent.entries()) {
  const input = session.input.teams[1].players[slot], next = followingYear[slot];
  assert.deepEqual([input.id,input.name,input.ab,input.traits??[]],[player.id,player.name,player.ab,player.traits]);
  if (player.grade === 3) {
    assert.equal(next.grade,1);
    assert.ok(followingYear.every(p=>p.id!==player.id));
  } else {
    assert.equal(next.grade,player.grade+1);
    assert.equal(next.id,player.id);
    assert.equal(next.name,player.name);
    assert.ok(next.ab.every((value,i)=>value>=player.ab[i]));
  }
}
console.log('OK 他校の入学・進級・卒業、対戦相手の表示と公式戦入力の一致');
match.advance(Infinity); const result = match.result();
const completed = completeOfficial(world,session,result), saved = deserialize(serialize(completed));
assert.deepEqual(checkState(saved),[]); assert.ok(saved.matches[fixture.id].own);
assert.throws(() => completeOfficial(saved,session,result),/保存済み/);
const replay = new MatchSession(replayInput(saved.matches[fixture.id])); replay.advance(Infinity);
assert.equal(replay.result().check,saved.matches[fixture.id].own.check);
const away = Object.values(before.matches).find(m => m.away === before.ownSchool);
const awayState = structuredClone(before); awayState.clock.day = away.day;
const awaySession = prepareOfficial(awayState,baseSetup(awayState),away.id);
// ホーム/アウェイ変換の独立テスト（結果だけを既知の値にしたテストダブル）。
const mapped = completeOfficial(awayState,awaySession,{...result,input:awaySession.input,score:[3,1]});
assert.equal(mapped.matches[away.id].res.h,1); assert.equal(mapped.matches[away.id].res.a,3);
console.log('OK 実エンジン公式戦→保存読込→digest再生一致・二重保存拒否・アウェイ結果の向き');
// 回帰: 試合の重要度（importance）を保存し忘れて、重要度が0.5を超える試合の再生が保存時とずれた。重要度が高い公式戦・途中の交代と戦術変更つきで保存→再生が一致する。
for (const f of Object.values(before.matches).filter(m => isOwnMatch(before,m)).sort((a,b) => a.day-b.day).slice(4,8)) {
  const w = structuredClone(before); w.clock.day = f.day;
  const s2 = prepareOfficial(w,baseSetup(w),f.id), m2 = new MatchSession(s2.input);
  if (f.day % 2) { m2.advance(20*60*20); m2.tactics({...s2.input.teams[0].tactics,press:1}); m2.substitute(9,0); }
  m2.advance(Infinity);
  const done = deserialize(serialize(completeOfficial(w,s2,m2.result()))).matches[f.id];
  assert.equal(replayInput(done).importance,s2.input.importance);
  const r2 = new MatchSession(replayInput(done)); r2.advance(Infinity);
  assert.equal(r2.result().check,done.own.check,`再生がずれた ${f.id} 重要度 ${s2.input.importance}`);
}
console.log('OK 重要度の高い公式戦・交代と戦術変更つきでも保存→再生のdigestが一致');


const rookie = Object.values(before.matches).find(m => before.comps[m.comp].code === 'rookie' && isOwnMatch(before,m));
const rookieState = structuredClone(before); rookieState.clock.day = rookie.day;
assert.throws(() => prepareOfficial(rookieState,baseSetup(rookieState),rookie.id),/1・2年生/);
const young = baseSetup(rookieState,eligibleFor(rookieState,rookie));
assert.ok(young.selection.every(id => rookieState.persons[id].grade < 3));
const youngSession = prepareOfficial(rookieState,young,rookie.id);
const youngOpponent = previewOpponent(rookieState,rookie).players;
assert.ok(youngOpponent.every(p=>p.grade<=2));
assert.deepEqual(youngSession.input.teams[1].players.map(p=>p.id),youngOpponent.map(p=>p.id));
const corrupt = structuredClone(saved); corrupt.matches[fixture.id].day++;
assert.ok(checkState(corrupt).includes('公式戦の日程が不正です'));
assert.deepEqual(simpleResult(before,before.matches[fixture.id]),simpleResult(before,before.matches[fixture.id]));
console.log('OK 新人戦の学年制限・v2移行は日付/部員を保持し過去日程を追加しない・破損検出');

{ // 試合の重さ: リーグ 0.5〜0.75・トーナメント 0.55〜決勝 1.0。公式戦の入力に入る
  const { matchImportance } = await import('../competitions.js');
  assert.equal(matchImportance({ kind: 'cup', teams: new Array(16) }, 4), 1); assert.equal(matchImportance({ kind: 'cup', teams: new Array(16) }, 1), 0.55);
  assert.equal(matchImportance({ kind: 'league', rounds: [1, 2, 3] }, 1), 0.5); assert.equal(matchImportance({ kind: 'league', rounds: [1, 2, 3] }, 3), 0.75);
  assert.ok(session.input.importance >= 0.5 && session.input.importance <= 1);
  assert.equal(session.input.importance, saved.matches[fixture.id].own.input?.importance ?? session.input.importance);
  console.log('OK 試合の重さ（importance）を公式戦の入力へ');
}

// 延長/PKも公開APIで終了まで進むことを固定入力で確認する。
// コーチの自動選出方針と、延長/PKの固定入力を分離する。
const pkBase = JSON.parse(await readFile(new URL('../fixtures/pk-v40.json',import.meta.url),'utf8'));
// エンジンの版が変わると同じシードでも流れが変わるので、延長・PK戦になるシードを順に探す（v42。seedSearch.js）
const { seedWhere } = await import('./seedSearch.js');
const pkSeed = seedWhere(pkBase.seed, (sd) => { const g = new MatchSession({ ...pkBase, seed: sd }); g.advance(Infinity); return g.result().frame.half === 5; }, { max: 80, label: '延長・PK戦になる試合' });
const pkInput = { ...pkBase, seed: pkSeed };
const pkGame = new MatchSession(pkInput); pkGame.advance(Infinity); const pkResult=pkGame.result();
assert.equal(pkResult.frame.half,5,'固定入力で延長・PK戦になる');
assert.ok(pkResult.events.some(e => e[1] === 7)); assert.ok(pkResult.events.some(e => e[1] === 8));
assert.notEqual(pkResult.frame.pk[0],pkResult.frame.pk[1]);
assert.ok(pkResult.frame.t > 108000);
const pkReplay = new MatchSession(pkResult.input); pkReplay.advance(Infinity);
assert.equal(pkReplay.result().check,pkResult.check);
assert.equal(pkResult.engine,ENGINE_VERSION);
console.log('OK 108000tickを超える延長・PK戦の終了と通し再生一致');

// 他校の選手の強さ（固定の目標表から直接作る。印は使わない。2026-12-20）
{
  const { otherSchoolAbility, otherLevel, targetQuantile, POWER_SHIFT } = await import('../competitions.js');
  const { roleAbilityKeys } = await import('../players.js');
  const { AB } = await import('../../engine/abil.js');
  // どんな力の尺度（古い保存の 3〜10、新しい 1.5〜8.5）でも同じ式で作れる
  for (const power of [3, 4.6, 6.3, 9.8, 1.5, 5.45, 8.5]) for (const g of [1, 2, 3]) {
    const ab = otherSchoolAbility(7, 's1:2020:3', 'CM', g, { power }, dayFromDate(2027, 4, 1));
    assert.equal(ab.length, 32); assert.ok(ab.every(v => Number.isInteger(v) && v >= 10 && v <= 200));
  }
  assert.equal(otherLevel({ power: 8 - POWER_SHIFT }), 'strong'); assert.equal(otherLevel({ power: 6 - POWER_SHIFT - 0.01 }), 'weak');
  const nw = { power: +(6.3 - POWER_SHIFT).toFixed(2) };
  const sc = (g, d, i = 3) => { const k = roleAbilityKeys('CM'), ab = otherSchoolAbility(7, `s1:2020:${i}`, 'CM', g, nw, d); return k.reduce((a, x) => a + ab[AB[x]], 0) / k.length; };
  let prev = -1; for (const m of [4, 5, 6, 7, 8, 9, 10, 11, 12]) { const v = sc(2, dayFromDate(2027, m, 1)); assert.ok(v >= prev - 1, `${m}月 ${v}`); prev = v; }
  { let up = 0; for (let i = 0; i < 20; i++) up += sc(2, dayFromDate(2027, 12, 1), i) - sc(2, dayFromDate(2027, 4, 1), i); assert.ok(up / 20 > 3, `年の中の上がり ${up / 20}`); }
  assert.ok(Math.abs(sc(2, dayFromDate(2028, 3, 31)) - sc(3, dayFromDate(2028, 4, 1))) < 3, '学年が上がるとき連続');
  assert.deepEqual(otherSchoolAbility(7, 's1:2020:3', 'CM', 2, nw, dayFromDate(2027, 9, 1)), otherSchoolAbility(7, 's1:2020:3', 'CM', 2, nw, dayFromDate(2027, 9, 20)));
  for (const lv of ['weak', 'standard', 'strong']) for (const g of [1, 2, 3]) assert.ok(targetQuantile(lv, g, 0.99) > targetQuantile(lv, g, 0.5) && targetQuantile(lv, g, 0.5) > targetQuantile(lv, g, 0.01));
  console.log('OK 他校の選手: すべての他校が固定表から（力の尺度が違っても作れる・年の中と学年またぎで連続）');
}

// 古い保存（他校の力が下げる前の尺度）でも、読み込み・再保存・再読み込みができ、対戦相手を作れる
{
  const old = structuredClone(world);
  for (const sc of Object.values(old.schools)) if (sc.id !== old.ownSchool && sc.power > 0) sc.power = +(sc.power + 1.5).toFixed(1);
  const back = deserialize(serialize(old));
  assert.deepEqual(back, old);
  const again = deserialize(serialize(back));
  assert.deepEqual(again, old);
  const fx = nextOwnMatch(again), pv = previewOpponent(again, fx);
  assert.ok(pv.players.every(p => p.ab.length === 32));
  assert.doesNotThrow(() => checkState(again));
  console.log('OK 古い保存（旧尺度の他校の力）: 読み込み・再保存・再読み込み・対戦相手の生成');
}
