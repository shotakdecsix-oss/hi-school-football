import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { newGame ,SCHEMA_VERSION} from '../state.js';
import { calendar, isLeapYear } from '../clock.js';
import { advanceDay, nextEventDay } from '../advance.js';
import { checkState } from '../check.js';
import { pack, unpack, unpackRaw, serialize, deserialize, exportSave, readSaveFile, SaveVersionError } from '../save.js';
import { ownPlayers, primaryPosition, addOwnSquad } from '../players.js';
import { NAME_MATERIALS } from '../materials.js';
import { dayFromDate } from '../clock.js';
import { radarValues } from '../../ui/players.js';
import {readReports} from './reportHelpers.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK ${name}`); passed++; }
await test('400日の決定性・元の状態を変更しない', () => {
  const initial = newGame(123);
  const run = () => { let s = initial; for (let i = 0; i < 400; i++) s = advanceDay(readReports(s)).state; return s; };
  assert.deepEqual(run(), run()); assert.equal(initial.clock.day, 0);
  assert.equal(run().clock.day, 400); assert.deepEqual(checkState(run()), []);
});
await test('365日で翌年度・実際の曜日とうるう年（Dateはテストの照合だけ）', () => {
  assert.deepEqual(calendar(0), { year: 2026, month: 4, date: 1, weekday: 3, season: 2026 });
  assert.deepEqual(calendar(365), { year: 2027, month: 4, date: 1, weekday: 4, season: 2027 });
  const origin = Date.UTC(2026, 3, 1);
  for (let day = 0; day < 36525; day += 7) {
    const d = new Date(origin + day * 86400000), actual = calendar(day);
    assert.equal(actual.year, d.getUTCFullYear()); assert.equal(actual.month, d.getUTCMonth() + 1);
    assert.equal(actual.date, d.getUTCDate()); assert.equal(actual.weekday, d.getUTCDay());
  }
  assert.equal(isLeapYear(2100), false); assert.equal(isLeapYear(2000), true);
  const leapDay = (Date.UTC(2028, 1, 29) - origin) / 86400000;
  assert.equal(calendar(leapDay).date, 29); assert.equal(calendar(leapDay + 1).month, 3);
  assert.throws(() => calendar(-1)); assert.throws(() => calendar(NaN));
});
await test('要対応・イベント停止と毎日/7日/月次処理', () => {
  const s = newGame(1);
  s.inbox.push({ id: 'e1', day: 0, kind: 'test', params: {}, need: true, done: false });
  assert.equal(advanceDay(s).advanced, false); assert.equal(advanceDay(s, { force: true }).advanced, true);
  s.inbox[0].done = true; s.inbox.push({ id: 'e2', day: 2, need: false, done: false });
  assert.equal(nextEventDay(s), 2);
  assert.equal(advanceDay(advanceDay(s).state).stop, true);
  let daily = 0, weekly = 0, monthly = 0, state = newGame(2);
  for (let i = 0; i < 35; i++) state = advanceDay(readReports(state), { hooks: {
    daily: () => daily++, weekly: () => weekly++, monthly: () => monthly++
  } }).state;
  assert.deepEqual([daily, weekly, monthly], [35, 5, 1]);
  assert.equal(nextEventDay(state), null);
});
await test('保存形式と復元、JSONとgzipファイル読み込み', async () => {
  let state = newGame(500);
  for (let i = 0; i < 400; i++) state = advanceDay(readReports(state)).state;
  assert.deepEqual(deserialize(serialize(state)), state);
  const data = pack(state); assert.equal(data.world.meta, undefined); assert.equal(data.world.archive, undefined);
  data.world.clock.day = 0; assert.equal(state.clock.day, 400);
  const zip = await exportSave(state);
  assert.deepEqual(unpack(await readSaveFile(zip)), state);
  assert.deepEqual(unpack(await readSaveFile(new Blob([serialize(state)]))), state);
  await assert.rejects(readSaveFile(new Blob(['not json'])));
});
await test('週報の学年・調子・能力変化を保存し、当時値を持たない旧週報も復元する', async () => {
  let state = newGame(1130);
  while (!state.inbox.some(e=>e.kind==='growth')) state = advanceDay(readReports(state)).state;
  const report = state.inbox.find(e=>e.kind==='growth');
  const {changes,playerSnapshots,ratings=[],breakthroughs=[]} = report.params;
  assert.ok(changes.length);
  const ids = new Set([...changes.map(([id])=>id),...ratings.map(r=>r.id),...breakthroughs.map(b=>b.id)]);
  assert.deepEqual(Object.keys(playerSnapshots).sort(),[...ids].sort());
  for (const id of ids) {
    const p = state.persons[id];
    assert.deepEqual(playerSnapshots[id],{grade:p.grade,form:p.play.cond.form});
  }
  const original = structuredClone(report);
  for (let i = 0; i < 14; i++) state = advanceDay(readReports(state)).state;
  const loaded = unpack(await readSaveFile(await exportSave(state)));
  const saved = loaded.inbox.find(e=>e.id===report.id);
  assert.deepEqual(saved.params,original.params);
  assert.equal(loaded.meta.schemaVersion,SCHEMA_VERSION);

  const legacy = structuredClone(loaded);
  const oldReport = legacy.inbox.find(e=>e.id===report.id);
  delete oldReport.params.playerSnapshots;
  const reopened = unpack(await readSaveFile(new Blob([serialize(legacy)])));
  assert.deepEqual(reopened.inbox.find(e=>e.id===report.id),oldReport);
});
await test('旧版のセーブは使えない（読まない・書き換えない・自動で消さない）', async () => {
  const fixture = JSON.parse(await readFile(new URL('../fixtures/v1.json', import.meta.url), 'utf8')), text = JSON.stringify(fixture);
  assert.throws(() => unpack(fixture), e => e instanceof SaveVersionError && e.schema === 1 && e.message === 'この版のセーブは使えません（版 1）');
  await assert.rejects(readSaveFile(new Blob([text])), /この版のセーブは使えません（版 1）/);
  assert.equal(JSON.stringify(fixture), text);
});
await test('36人・学年別12人・A/B・位置と能力の保存形式', () => {
  const state = newGame(12345), players = ownPlayers(state);
  assert.equal(players.length, 36); assert.deepEqual(newGame(12345), state);
  assert.notDeepEqual(newGame(54321).persons, state.persons);
  assert.deepEqual([1, 2, 3].map(g => players.filter(p => p.grade === g).length), [12, 12, 12]);
  assert.deepEqual(['A', 'B'].map(s => players.filter(p => p.play.squad === s).length), [18, 18]);
  assert.equal(players.filter(p => primaryPosition(p) === 'GK').length, 3);
  assert.equal(players.filter(p => primaryPosition(p) === 'GK' && p.play.squad === 'A').length, 2);
  assert.equal(new Set(players.map(p => p.name.join('|'))).size, 36);
  assert.equal(new Set(players.map(p => p.play.no)).size, 36);
  for (const p of players) {
    assert.equal(p.play.ab.length, 32); assert.ok(p.play.ab.every(v => Number.isInteger(v) && v >= 10 && v <= 200));
    assert.equal(p.play.pos[primaryPosition(p)], 20);
    assert.ok(p.born >= dayFromDate(2011 - p.grade, 4, 2));
    assert.ok(p.born < dayFromDate(2012 - p.grade, 4, 2));
    assert.ok(new Set(p.play.ab).size > 1); // 全部同じ値ではない（弱小スタートは下限10に張りつく項目が多い）
    assert.equal(radarValues(p).length, 8);
    assert.ok(radarValues(p).every(v => v.value >= 1 && v.value <= 20));
  }
  assert.equal(radarValues(players[0])[0].label, '反応');
  assert.equal(radarValues(players[1])[0].label, '攻撃');
  const old = structuredClone(state); addOwnSquad(state, NAME_MATERIALS); assert.deepEqual(state, old);
});
await test('部員の破損（配列・適性・所属）を拒否', () => {
  const state = newGame(3), id = state.schools[state.ownSchool].roster[0];
  state.persons[id].play.ab[0] = NaN; assert.ok(checkState(state).includes('能力が不正です'));
  state.persons[id].play.ab[0] = 50; state.persons[id].play.pos.GK = 21;
  assert.ok(checkState(state).includes('位置適性が不正です'));
  state.persons[id].school = 's404'; assert.ok(checkState(state).includes('名簿と所属が一致しません'));
});
await test('未来版・壊れた形式・参照・日付を拒否', () => {
  const future = pack(newGame(3)); future.schemaVersion = future.meta.schemaVersion = 99;
  assert.throws(() => unpack(future), /新しい版/);
  assert.throws(() => unpack({}), /セーブではありません/);
  const bad = newGame(3); bad.ownSchool = 's404';
  assert.ok(checkState(bad).some(x => x.includes('自校')));
  bad.ownSchool = null; bad.club.lineup.subs = ['p404'];
  assert.ok(checkState(bad).some(x => x.includes('出場選手')));
  bad.clock.day = 1.5; assert.throws(() => unpack(pack(bad)));
  assert.throws(() => newGame(-1));
});
await import('./nationQuick.js'); // 代表の簡易進行はエンジン計算
await import('./saveV22.js');
await import('./saveV23.js');
await import('./freeShape.js');
await import('./shapeRoles.js');
await import('./shapeZones.js');
await import('./gradAbility.js');
await import('./proAbility.js');
await import('./univPro.js');
await import('./friendly.js');
await import('./tacticPresets.js');
await import('./tacticEdit.js'); // いま編集中の枠（便A）
await import('./successInstr.js');
await import('./successReplay.js');
await import('./roles.js');
await import('./roleApt.js');
await import('./lineupRepair.js');
await import('./formTransition.js');
await import('./abilityOver20.js');
await import('./formRange.js');
await import('./trainingBulk.js');
await import('./trainingSeason.js');
await import('./invitationCup.js');
await import('./invitationPrefs.js');
await import('./invitationIntegration.js');
await import('./balance.js');
await import('./personality.js');
await import('./talkLines.js');
await import('./arcLines.js');
await import('./yearGoals.js');
await import('./rivals.js');
await import('./benchPos.js');
await import('./competitions.js');
await import('./competitionColors.js');
await import('./venue.js');
await import('./matchSky.js');
await import('./standing.js');
await import('./campRank.js');
await import('./growthHistory.js');
await import('./growthReadout.js');
await import('./careers.js'); await import('./peakAbility.js'); await import('./realSchools.js'); await import('./formations.js');
await import('./training.js');
await import('./reports.js');
await import('./seasonTransition.js');
await import('./recruiting.js'); await import('./legacy.js');
await import('./dashboardTraining.js');
await import('./coach.js');
await import('./coachFeedback.js');
await import('./autoFatigueSub.js');
await import('./productionPolish.js');
await import('./playtestFollowup.js');
await import('./playerMood.js');
await import('./playtestPolish.js');
await import('./saveAndPlayerExperience.js');
await import('./growthAndScouting.js');
await import('./worldAbility.js');
await import('./substitutions.js');
await import('./engineHandoff.js');
await import('./v39Handoff.js'); await import('./lateGame.js');
await import('./v40Handoff.js');
await import('./swapRoles.js');
await import('./injuryManual.js');
await import('./uiFix3.js'); await import('./clockBroadcast.js');
await import('./compEnd.js');
await import('./springCamp.js');
await import('./campBoost.js');
await import('./campPendingRound.js');
await import('./finance.js');
await import('./clubIncome.js');
await import('./sponsor.js');
await import('./yearCycle.js');
await import('./cupPath.js');
await import('./yearEvents.js');
await import('./nationalStanding.js');
await import('./vendorVisit.js');
await import('./equipment.js');
await import('./diag.js');
await import('./traits.js');
await import('./newTraits.js');
await import('./playerLabel.js');
await import('./playerType.js');
await import('./matchMotion.js');
await import('./extremePlayback.js');
await import('./extremeFx.js');
await import('./success.js');
await import('./successSeason.js');
await import('./successSub.js');
await import('./successCamp.js');
await import('./successClubColors.js');
await import('./clubRoster.js');
await import('./jleague.js'); // J1〜J3 の実名名簿
await import('./successWeekPlan.js');
await import('./successPractice.js');
await import('./successFatigue.js');
await import('./successCamera.js');
await import('./successCup.js');
await import('./pro.js');
await import('./successTransfer.js');
await import('./successInterview.js');
await import('./successNt.js');
await import('./successNtMatch.js');
await import('./successNtCup.js');
await import('./successNtExp.js');
await import('./ntNames.js');
await import('./b23NationalMatch.js');
await import('./successNational.js');
await import('./successDebugNt.js');
await import('./successChoice.js');
await import('./successPlayFix.js');
await import('./successLine.js');
await import('./successAlumni.js');
await import('./proNews.js');
await import('./successFeel.js');
await import('./successGrowth.js');
await import('./hsFeel.js');
await import('./hsReveal.js');
await import('./intro.js');
await import('./guide.js');
await import('./vsIntro.js');
await import('./successSpark.js');
await import('./successArc.js');
await import('./successArcUi.js');
await import('./successTraitLv.js');
await import('./pwa.js');
await import('./resultCue.js');
await import('./retirementScene.js');
await import('./autumn.js'); // B219 引退後の山場
await import('./cutIn.js');
await import('./matchFx.js');
await import('./matchWorkerView.js');
await import('./managerPerks.js');
await import('./newTeamGoal.js');
await import('./graduation.js');
await import('./abilityMax.js');
await import('./alumniVisit.js');
import './cupSeed.js';
await import('./shoWords.js');
await import('./matchOutlook.js');
await import('./matchFatigue.js');
await import('./matchReview.js');
await import('./nextMatchIdeas.js');
await import('./matchHighlights.js');
await import('./watchSkip.js');
await import('./matchWorkerReady.js');
await import('./matchStartFailure.js');
await import('./tacticReadout.js');
await import('./matchCalculation.js');
await import('./matchTicker.js');
await import('./matchStory.js');
await import('./session.js');
await import('./prefParity.js');
await import('./prefFukuoka.js');
await import('./prefTop.js');
await import('./prefPower.js');
await import('./prefTokyoTottori.js');
await import('./prefNational.js');
await import('./prefRegional.js');
await import('./prefN6.js');
await import('./cold.js');
await import('./talk.js');
await import('./bigEvent.js');
await import('./arc.js');
await import('./arcHs.js');
await import('./arcView.js');
await import('./cohesionStyle.js');
await import('./cohesionPhysical.js');
await import('./talkView.js');
await import('./interrupts.js');
await import('./nations.js');
await import('./japanWc2010.js');
await import('./japanWcCards.js');
await import('./nationalMode.js');
await import('./nationalImpFoot.js');
await import('./nationalCycle.js');
await import('./hall.js');
await import('./hallLink.js');
await import('./tacticsLibrary.js');
await import('./classicTeams.js');
await import('./libraryPhasePreview.js');
await import('./proPersonalInstr.js');
await import('./depth.js');
await import('./shirtNumbers.js');
await import('./shirtStage2.js');
await import('./succession.js');
await import('./regPosition.js');
await import('./weather.js');
await import('./alumniLink.js');
await import('./honors.js');
await import('./awayScorer.js');
await import('./comboDex.js'); // B83 連携コンビの図鑑
await import('./extremeOutlook.js'); // スタメンの連携の見込み
await import('./extremeOutlookUi.js'); // T の見込みの画面の文字（E2）
await import('./topEntry.js');
await import('./pwaClosure.js');
await import('./rawSave.js');
await import('./matchStatsCompat.js');
await import('./refreshPwa.js');
console.log(`PASS ${passed} core groups + friendly/competition/training integration`);
await import('./benchSize.js');
await import('./liveLineup.js');
await import('./nationalForm.js');
await import('./nationAbility.js'); // B23 対戦国の能力値 段1
await import('./nationOpponent.js'); // B23 段2
await import('./nationalBand.js');
await import('./schoolGrade.js');
await import('./playerDetail.js'); // 代表・J 共通の選手詳細
await import('./backup.js'); // データの引っ越し（全モードの書き出し・読み込み）
await import('./pinLayout.js'); // ピッチの選手カードが重ならない
await import('./trainingScene.js'); // 練習風景アニメーションの組み立て
await import('./autoLineup.js'); // B135
await import('./syntax.js'); // ui/・sim/・data/・render/ の構文検査
await import('./barCss.js'); // バーの形は ui/bars.css だけ
await import('./roleDup.js'); // 共通の役目は家の部品だけ
await import('./standingsTable.js'); // 順位表と昇降格線
await import('./themeDark.js'); // ダーク設定の色の置き換え

await import('./kitContrast.js');

await import('./soundEffects.js');
await import('./music.js');
await import('./matchKicks.js');
await import('./matchPosts.js');
(await import('node:child_process')).execFileSync(process.execPath,[(await import('node:url')).fileURLToPath(new URL('./audioStart.js',import.meta.url))],{stdio:'inherit'});
(await import('node:child_process')).execFileSync(process.execPath,[(await import('node:url')).fileURLToPath(new URL('./matchCrowd.js',import.meta.url))],{stdio:'inherit'});
(await import('node:child_process')).execFileSync(process.execPath,[(await import('node:url')).fileURLToPath(new URL('./bgmScenes.js',import.meta.url))],{stdio:'inherit'});
