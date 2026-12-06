// サクセス B65 N-1: 日本代表の招集・親善の窓の週・不在週の扱い・hero.nt・保存の検査。状態を直接作り、特定のシードで起きる結果には頼らない。
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek, prepareMatch, prepareSubMatch, runMatch, advanceYear } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { pack, serialize, deserialize } from '../success/save.js';
import { NT, NT_TEAMS, NT_NATIONS, CUPS, ROUNDS, ROLES, SUB_EVAL, THRESH } from '../success/consts.js';
import { ntMin, ntEligible, callRate, formBonus, recentForm, pickCall, ntGames } from '../success/ntCall.js';
import { ntJudge, ntWeek, ntNotices, ntSummary, validNt } from '../success/nt.js';
import { outStreak } from '../success/match.js';
import { HERO_ID } from '../success/player.js';
import { matchDay } from '../success/week.js';
import { NT_MIN } from '../careers.js';
import { ENGINE_VERSION } from '../../engine/consts.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK successNt: ${name}`); passed++; }
const ok = (s) => assert.deepEqual(checkSuccess(s), []);
const W = NT.windows[0];
const joined = (seed) => joinClub(newSuccess(seed), newSuccess(seed).offers[0].id);
// 1週進める。簡易の週は簡易の結果、それ以外は仮の結果（エンジンなし）
function step(s) {
  const p = prepareMatch(s);
  if (p.simple) return advanceWeek(s, runMatch(p));
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1], hero: { status: p.status, min: 0, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } });
}
// 指定の節まで進める（代表の判定で招集される選手は、窓の週が来る前に止める）
function until(s, round) { while (s.round < round) s = step(s).state; return s; }
const call = (s, team = 'u20', first = 1, week = W) => { const t = structuredClone(s); t.hero.nt = { next: [t.season, week, team, first], n: first ? 0 : 1, out: 0, apps: 0, goals: 0, rated: 0, rsum: 0, last: null, bonus: 0, log: [] }; return t; };

await test('窓の週はカップ戦の週と重ならず、判定はその2週前・年内に収まる', () => {
  assert.equal(NT.windows.length, 3);
  const cupWeeks = new Set(Object.values(CUPS).flatMap((c) => c.weeks));
  for (const w of NT.windows) { assert.ok(!cupWeeks.has(w), `窓の週 ${w} がカップ戦の週と重なっている`); assert.ok(w - NT.notice >= 0 && w < ROUNDS); }
  assert.deepEqual(NT.windows.map((w) => w + 1), [8, 20, 32]);
});
await test('代表の目安: A代表は高校モードの NT_MIN と同じ値を共有・年代別は段階の目安', () => {
  assert.equal(ntMin('a'), NT_MIN);
  assert.equal(ntMin('u23'), THRESH[2] + NT.margin.u23);
  assert.equal(ntMin('u20'), THRESH[1] + NT.margin.u20);
});
await test('資格: 年齢・段階・総合力の3つがそろったときだけ（能力が足りなければ呼ばれない）', () => {
  const e = (age, level, overall) => ntEligible({ age, level, overall });
  assert.deepEqual(e(17, 3, 200), []);
  assert.deepEqual(e(18, 1, ntMin('u20')), ['u20']);
  assert.deepEqual(e(18, 1, ntMin('u20') - 1), []);
  assert.deepEqual(e(21, 1, 200), []); // J3 では U-23 の資格なし・年齢で U-20 も外れる
  assert.deepEqual(e(22, 2, ntMin('u23')), ['u23']);
  assert.deepEqual(e(22, 1, 200), []);
  assert.deepEqual(e(22, 3, NT_MIN), ['a', 'u23']);
  assert.deepEqual(e(25, 3, NT_MIN), ['a']);
  assert.deepEqual(e(25, 3, NT_MIN - 1), []);
  assert.deepEqual(e(25, 2, 200), []); // A代表は J1 のみ
  assert.deepEqual(e(19, 3, 200), ['a', 'u20']);
});
await test('招集率: 総合力の差と活躍で上下・10〜90%に収まる・活躍が無くても計算できる', () => {
  const none = recentForm([]);
  assert.equal(formBonus(none), 0);
  assert.equal(callRate('u20', ntMin('u20'), none), NT.base);
  assert.ok(callRate('u20', ntMin('u20') + 5, none) > callRate('u20', ntMin('u20'), none));
  const good = recentForm(Array.from({ length: 8 }, () => ({ min: 90, rating: 8, goals: 1, assists: 0 }))), bad = recentForm(Array.from({ length: 8 }, () => ({ min: 0, rating: null, goals: 0, assists: 0 })));
  assert.ok(callRate('u20', ntMin('u20'), good) > callRate('u20', ntMin('u20'), none));
  assert.ok(callRate('u20', ntMin('u20'), bad) < callRate('u20', ntMin('u20'), none));
  for (const o of [0, 90, 130, 400]) for (const t of Object.keys(NT_TEAMS)) for (const r of [none, good, bad]) { const c = callRate(t, o, r); assert.ok(c >= NT.rateMin && c <= NT.rateMax); }
  assert.equal(callRate('u20', 400, good), NT.rateMax);
  assert.equal(callRate('u20', 0, bad), NT.rateMin);
  assert.equal(recentForm(Array.from({ length: 20 }, () => ({ min: 90, rating: 6, goals: 0, assists: 0 }))).weeks, NT.recent); // 直近だけ見る
});
await test('抽選: 同じ入力は同じ結果・資格が無ければ当たらない・率が高いほど当たる', () => {
  const base = { season: 1, window: W, age: 19, level: 1, overall: 200, recent: recentForm([]) };
  assert.deepEqual(pickCall({ seed: 5, ...base }), pickCall({ seed: 5, ...base }));
  for (let seed = 1; seed <= 40; seed++) assert.equal(pickCall({ seed, ...base, overall: ntMin('u20') - 1 }), null);
  const hits = (overall) => { let n = 0; for (let seed = 1; seed <= 300; seed++) if (pickCall({ seed, ...base, overall })) n++; return n; };
  assert.ok(hits(ntMin('u20') + 1) < hits(200), '総合力が高いほど招集される');
  assert.ok(hits(200) > 300 * 0.8 && hits(200) < 300, '90%の上限は超えない');
});
await test('親善試合の簡易の結果: 同じ入力は同じ・初招集はベンチから・出ていなければ採点なし', () => {
  const input = (first, overall = 100) => ({ seed: 7, season: 1, window: W, team: 'u20', first, overall, position: 'FW' });
  assert.deepEqual(ntGames(input(false)), ntGames(input(false)));
  for (let seed = 1; seed <= 60; seed++) for (const first of [true, false]) {
    const games = ntGames({ ...input(first), seed });
    assert.equal(games.length, NT.games);
    assert.notEqual(games[0].opp, games[1].opp);
    for (const g of games) {
      assert.ok(NT_NATIONS.some((n) => n.name === g.opp));
      assert.ok(g.score.every(Number.isInteger) && g.goals <= g.score[0]);
      assert.equal(g.rating === null, g.min === 0);
      if (g.rating !== null) assert.ok(g.rating >= 4 && g.rating <= 10 && Number.isInteger(g.rating * 2));
      if (first) assert.ok(g.min === 0 || (g.min >= NT.extraMin[0] && g.min <= NT.extraMin[1]));
      else assert.ok(g.min === 0 || g.min >= NT.subMin[0] && g.min <= NT.startMin[1]);
      if (g.min === 0) assert.equal(g.goals, 0);
    }
  }
  const gk = ntGames({ ...input(false), position: 'GK' });
  assert.ok(gk.every((g) => g.goals === 0));
});
await test('判定は窓の2週間前の1回だけ・招集されたときだけ hero.nt ができる・怪我なら候補外', () => {
  let found = null;
  for (let seed = 1; seed <= 40 && !found; seed++) {
    const s = until(joined(seed), W - NT.notice);
    s.hero.play.ab = s.hero.play.ab.map(() => 200); // 総合力を十分に（年齢は18歳のまま）
    const t = structuredClone(s); ntJudge(t);
    if (t.hero.nt) found = { s, t };
  }
  assert.ok(found, '招集率が高ければ、いずれかのシードで招集される');
  const { s, t } = found;
  assert.equal(t.hero.nt.next[0], t.season); assert.equal(t.hero.nt.next[1], W); assert.ok(t.hero.nt.next[2] in NT_TEAMS); assert.equal(t.hero.nt.next[3], 1); // 初招集
  assert.equal(t.hero.nt.n, 0);
  // 同じ状態からは同じ結果
  const again = structuredClone(s); ntJudge(again); assert.deepEqual(again.hero.nt, t.hero.nt);
  // 窓の2週前以外の週では判定しない
  for (const r of [0, W - NT.notice - 1, W - 1, W]) { const o = structuredClone(s); o.round = r; ntJudge(o); assert.equal(o.hero.nt, undefined); }
  // 怪我で離脱中は候補外
  const hurt = structuredClone(s); hurt.hero.play.cond.injury = { kind: 'strain', until: hurt.clock.day + 30 }; ntJudge(hurt); assert.equal(hurt.hero.nt, undefined);
  // 資格に届かなければ呼ばれない
  const weak = structuredClone(s); weak.hero.play.ab = weak.hero.play.ab.map(() => 10); ntJudge(weak); assert.equal(weak.hero.nt, undefined);
});
await test('窓の週: 主人公はクラブの試合に出ず（簡易・サブ組なし）、代表の試合が記録される', () => {
  let s = call(until(joined(11), W - NT.notice));
  ok(s);
  assert.deepEqual(ntNotices(s).map((n) => n.kind), ['call']);
  s = until(s, W);
  ok(s);
  assert.deepEqual(ntWeek(s), { season: 1, week: W, team: 'u20', first: true });
  assert.deepEqual(ntNotices(s).map((n) => n.kind), ['away']);
  const p = prepareMatch(s);
  assert.equal(p.status, 'nt'); assert.ok(p.simple); assert.deepEqual(p.nt, ntWeek(s));
  assert.ok(![...p.lineups[0].starters, ...p.lineups[0].bench].some((x) => x.id === HERO_ID));
  assert.equal(prepareSubMatch(s, p, runMatch(p)), null);
  const before = s.hero.play.cond.fatigue;
  const out = advanceWeek(s, runMatch(p));
  ok(out.state);
  assert.equal(out.state.matches.at(-1).hero.status, 'nt'); assert.equal(out.state.matches.at(-1).simple, true);
  assert.equal(out.sub, null);
  const nt = out.state.hero.nt;
  assert.equal(nt.next, null); assert.equal(nt.n, 1); assert.deepEqual(nt.last, [1, W, 'u20']); assert.equal(nt.log.length, NT.games);
  assert.equal(out.nt.games.length, NT.games); assert.equal(out.nt.team, 'u20'); assert.equal(out.nt.first, true);
  assert.equal(nt.apps, out.nt.games.filter((g) => g.min > 0).length);
  assert.equal(ntSummary(out.state.hero).n, 1);
  assert.deepEqual(ntNotices(out.state).map((n) => n.kind), []); // 次の窓まで通知は無い
  const minutes = out.nt.games.reduce((n, g) => n + g.min, 0);
  if (minutes > 0) assert.ok(out.state.hero.play.cond.fatigue >= before - 40); // 代表の出場分は疲労の計算に入る（範囲の確認のみ。式は matchFatigueIncrease）
  assert.equal(outStreak(out.state), 0); // 戻ったあと、メンバー外の連続には数えない
  // 次の週は通常に戻る
  assert.equal(ntWeek(out.state), null);
  assert.notEqual(prepareMatch(out.state).status, 'nt');
});
await test('不在週の扱い: 評価の戻りを止める・初招集 +3・以後は +1・年1回まで・下がらない・上限あり', () => {
  const room = (first, bonus) => {
    let s = call(until(joined(21), W - NT.notice), 'u20', first);
    s.hero.nt.bonus = bonus; s.hero.nt.n = first ? 0 : 1;
    s = until(s, W);
    return s;
  };
  const base = (s) => ROLES[s.club.role].eval, cap = (s) => base(s) + SUB_EVAL.cap;
  const run = (s, eval0) => { const t = structuredClone(s); t.hero.eval = eval0; return advanceWeek(t, runMatch(prepareMatch(t))); };
  const s1 = room(1, 0), e1 = base(s1) - 10;
  assert.equal(run(s1, e1).state.hero.eval, e1 + NT.evalFirst); // 戻り（立場の初期値へ +2）は止まる
  const s2 = room(0, 0);
  assert.equal(run(s2, e1).state.hero.eval, e1 + NT.evalNext);
  const s3 = room(0, 1); // この季は加点済み
  assert.equal(run(s3, e1).state.hero.eval, e1);
  assert.equal(run(s1, cap(s1) - 1).state.hero.eval, cap(s1)); // 上限（立場の初期値+SUB_EVAL.cap）まで
  assert.equal(run(s1, cap(s1) + 5).state.hero.eval, cap(s1) + 5); // すでに上限を超えていれば下げない
  const r = run(s1, e1);
  assert.deepEqual(r.report.eval.parts, { nt: NT.evalFirst });
  // 比べる: 代表のない同じ週は、戻りで評価が動く
  const control = structuredClone(s1); control.hero.nt.next = null; control.hero.eval = e1;
  assert.ok(step(control).state.hero.eval > e1);
});
await test('不在週の扱い: 出場機会の不満の分母から窓の週を除く', () => {
  const t = call(until(joined(31), W - NT.notice));
  const s = until(t, W);
  const set = (x) => { const y = structuredClone(x); y.hero.play.ab = y.hero.play.ab.map(() => 1); y.hero.play.cond.concerns = { playingTime: 20, workload: 0, missedWeeks: 1 }; return y; }; // 弱い主人公（出番なしの週）で比べる
  const away = step(set(s)).state.hero.play.cond.concerns;
  const control = set(s); control.hero.nt.next = null;
  const normal = step(control).state.hero.play.cond.concerns;
  assert.equal(away.missedWeeks, 0);
  assert.equal(normal.missedWeeks, 2); // 同じ週でも代表でなければ、出番なしの週として数える
  assert.ok(away.playingTime <= normal.playingTime);
});
await test('怪我で辞退: 招集は外れ、評価も増えず、クラブの週は通常どおり', () => {
  let s = until(call(until(joined(41), W - NT.notice)), W);
  s.hero.play.cond.injury = { kind: 'strain', until: matchDay(s) + 20 };
  const p = prepareMatch(s);
  assert.equal(p.status, 'injured'); assert.equal(p.nt, undefined);
  const e0 = s.hero.eval, out = advanceWeek(s, runMatch(p));
  ok(out.state);
  assert.deepEqual(out.nt, { team: 'u20', out: true });
  const nt = out.state.hero.nt;
  assert.equal(nt.next, null); assert.equal(nt.out, 1); assert.equal(nt.n, 0); assert.equal(nt.log.length, 0); assert.equal(nt.bonus, 0);
  assert.ok(out.state.hero.eval <= e0 + 1); // 加点なし（戻りだけ）
});
await test('旧セーブ（nt なし）はそのまま読め、保存・読み込みで nt が残る・シーズンをまたぐ', () => {
  let s = until(joined(51), 3);
  assert.equal(s.hero.nt, undefined); ok(s);
  const t = until(call(until(joined(52), W - NT.notice)), W + 1);
  assert.equal(t.hero.nt.n, 1); ok(t);
  const loaded = deserialize(serialize(pack(t)));
  ok(loaded); assert.deepEqual(loaded.hero.nt, t.hero.nt);
  assert.deepEqual(JSON.parse(JSON.stringify(t.hero.nt)), t.hero.nt);
  let u = t; while (u.phase === 'season') u = step(u).state;
  ok(u);
  assert.equal(u.hero.nt.next, null);
  const y = advanceYear(u);
  ok(y.state ?? y);
  assert.equal((y.state ?? y).hero.nt.n, 1);
});
await test('保存の検査: 形の崩れた hero.nt を弾く', () => {
  const s = until(call(until(joined(61), W - NT.notice)), W);
  ok(s);
  const bad = (f) => { const t = structuredClone(s); f(t.hero.nt, t); assert.ok(checkSuccess(t).length > 0); };
  bad((nt) => { nt.next = [1, W + 1, 'u20', 1]; });
  bad((nt) => { nt.next = [2, W, 'u20', 1]; });
  bad((nt) => { nt.next = [1, W, 'x', 1]; });
  bad((nt) => { nt.next = [1, W, 'u20', 2]; });
  bad((nt, t) => { t.round = W - NT.notice - 1; });
  bad((nt) => { nt.n = -1; });
  bad((nt) => { nt.rated = 1; });
  bad((nt) => { nt.bonus = 5; });
  bad((nt) => { nt.last = [1, W, 'zz']; });
  bad((nt) => { nt.log = [{ season: 1, week: W, team: 'u20', opp: '韓国', score: [1, 0], min: 0, goals: 0, rating: 6 }]; });
  bad((nt) => { nt.log = [{ season: 1, week: W, team: 'u20', opp: '韓国', score: [1, 0], min: 45, goals: 0, rating: 6.3 }]; });
  bad((nt) => { nt.log = Array.from({ length: NT.logMax + 1 }, () => ({ season: 1, week: 7, team: 'u20', opp: 'x', score: [0, 0], min: 0, goals: 0, rating: null })); });
  bad((nt, t) => { t.hero.nt = 5; });
  assert.ok(validNt(undefined, s));
});
console.log(`successNt: ${passed} 件 OK`);
