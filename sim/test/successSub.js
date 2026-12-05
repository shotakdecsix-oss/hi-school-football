// サクセス段階2 Y3: 簡易モデル（メンバー外の週）・試合経験・サブ組の試合・評価。
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek, prepareMatch, prepareSubMatch, runMatch, squad, seasonSummary } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { evaluateSub } from '../success/rating.js';
import { subMatchSeed } from '../success/match.js';
import { SUB_EVAL, SUB_MATCH_MIN, ROLES } from '../success/consts.js';
import { HERO_ID } from '../success/player.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { seedWhere } from './seedSearch.js';
import { selectLineup } from '../success/lineup.js';
import { matchDay } from '../success/week.js';
import { squad as squadOf } from '../success/fixture.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK successSub: ${name}`); passed++; }
const ok = (s) => assert.deepEqual(checkSuccess(s), []);
const joined = (seed, role) => { const s = newSuccess(seed); const o = s.offers.find((x) => x.role === role) ?? s.offers[0]; return joinClub(s, o.id); };
// 1週目の主人公の出場状態が status になる種
const seedFor = (status, role) => seedWhere(1, (seed) => { const s = newSuccess(seed); const o = s.offers.find((x) => x.role === role); return !!o && prepareMatch(joinClub(s, o.id)).status === status; }, { max: 400, label: status });
// 本戦の仮の結果（エンジンなし）
function fake(p, min, status = p.status) {
  return { season: p.season, round: p.round, plan: p.plan, score: [1, 1], hero: { status, min, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } };
}
// サブ組の試合の仮の結果
function fakeSub(sp, { met = false, rating = 6, min = 90, fruits = [] } = {}) {
  return { season: sp.season, round: sp.round, score: [2, 1], hero: { status: 'start', min, stats: null, cues: [] },
    judge: { match: { id: sp.request.match, met }, season: { id: sp.request.season, met: false }, fruits, rating },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: sp.input, events: [] } };
}

await test('簡易モデル: メンバー外の週は本戦をエンジンで回さず、他クラブと同じ式で結果が出る（再生記録は更新しない）', () => {
  const seed = seedFor('out', 'young'), s = joined(seed, 'young'), p = prepareMatch(s);
  assert.equal(p.status, 'out');
  assert.ok(p.simple && p.simple.score.length === 2);
  const r = runMatch(p), again = runMatch(prepareMatch(s));
  assert.deepEqual(r, again);
  assert.deepEqual([r.simple, r.score, r.hero.min, r.judge, r.replay], [true, p.simple.score, 0, null, null]);
  assert.equal(Object.keys(r.minutes).length, 11);
  const out = advanceWeek(s, r); // サブ組の試合は result だけのときは行わない
  assert.equal(out.state.matches[0].simple, true);
  assert.equal(out.state.lastMatch, null);
  assert.equal(out.sub, null);
  assert.deepEqual(out.own.score, p.fixture.isHome ? r.score : [r.score[1], r.score[0]]);
  ok(out.state);
  // 先発11人は90分ぶんの疲労がかかり、控えは出番なしの回復（簡易モデルでも本戦と同じ式）
  const fatigue = (id) => squad(out.state).find((x) => x.id === id).play.cond.fatigue, starters = new Set(p.lineups[0].starters.map((x) => x.id));
  const avg = (f) => squad(out.state).filter((x) => f(x.id)).reduce((n, x) => n + x.play.cond.fatigue, 0) / squad(out.state).filter((x) => f(x.id)).length;
  assert.ok(avg((id) => starters.has(id)) > avg((id) => !starters.has(id)));
  void fatigue;
  // 別の結果を渡すと弾く
  assert.throws(() => advanceWeek(s, { ...r, score: [r.score[0] + 1, r.score[1]] }), /試合結果ではありません/);
});
await test('試合経験: 出場時間に比例して成長の点が増える（式は練習のまま）', () => {
  const seed = seedFor('start', 'main'), s = joined(seed, 'main'), p = prepareMatch(s);
  // 先発（本戦90分）の週は成長の点が出る。出番のない若手と、サブ組の90分戦を足した若手を比べる
  assert.ok(advanceWeek(s, fake(p, 90)).state.hero.bank.reduce((a, b) => a + b, 0) > 0);
  const sim = seedFor('out', 'young'), y = joined(sim, 'young'), yp = prepareMatch(y), m0 = runMatch(yp);
  const none = advanceWeek(y, m0).state.hero.bank.reduce((a, b) => a + b, 0);
  const sp = prepareSubMatch(y, yp, m0);
  const full = advanceWeek(y, m0, fakeSub(sp, { min: 90 })).state.hero.bank.reduce((a, b) => a + b, 0);
  assert.ok(none > 0 && full > none, `${none} → ${full}`); // 試合経験のぶん増える
  // 練習1日の約0.5倍: 週の4日の練習に対して +10〜15% 程度
  assert.ok(full / none > 1.05 && full / none < 1.25, `${full / none}`);
  console.log(`  試合経験 90分: 成長の点 ×${(full / none).toFixed(3)}`);
});
await test('評価: サブ組の試合は 要求+5・採点7.0以上+2・下がらない・立場の初期値+10が上限', () => {
  const base = 35;
  assert.deepEqual(evaluateSub(35, base, { requestOk: true, rating: 7.5 }), { before: 35, after: 42, parts: { request: 5, great: 2 } });
  assert.equal(evaluateSub(35, base, { requestOk: true, rating: 6.5 }).after, 40);
  assert.equal(evaluateSub(35, base, { requestOk: false, rating: 7 }).after, 37);
  assert.equal(evaluateSub(35, base, { requestOk: false, rating: 5 }).after, 35); // 下がらない
  assert.equal(evaluateSub(30, base, { requestOk: false, rating: null }).after, 30);
  assert.equal(evaluateSub(41, base, { requestOk: true, rating: 8 }).after, base + SUB_EVAL.cap); // 上限
  assert.equal(evaluateSub(50, base, { requestOk: true, rating: 8 }).after, 50); // 上限を超えていれば動かない（下げない）
  assert.equal(ROLES.young.eval, base);
});
await test('サブ組の試合を組む: 先発から外れた選手に主人公を先発で・別クラブのサブ組と・本戦が30分以上なら組まない', () => {
  const seed = seedFor('out', 'young'), s = joined(seed, 'young'), p = prepareMatch(s), m = runMatch(p), sp = prepareSubMatch(s, p, m);
  assert.ok(sp && sp.sub);
  const mainIds = new Set(p.lineups[0].starters.map((x) => x.id));
  assert.ok(sp.lineups[0].starters.every((x) => !mainIds.has(x.id)));
  assert.equal(sp.lineups[0].starters.some((x) => x.id === HERO_ID), true);
  assert.deepEqual(sp.input.teams[0].players.map((x) => x.id), sp.lineups[0].starters.map((x) => x.id));
  assert.notEqual(sp.opponent, p.opponent);
  assert.notEqual(sp.opponent, s.club.name);
  assert.equal(sp.input.seed, subMatchSeed(s));
  assert.deepEqual(prepareSubMatch(s, p, m), sp); // 決定的
  assert.equal(sp.input.rules.injury, true);
  assert.equal(prepareSubMatch(s, p, { ...m, hero: { ...m.hero, min: SUB_MATCH_MIN } }), null);
  assert.ok(prepareSubMatch(s, p, { ...m, hero: { ...m.hero, min: SUB_MATCH_MIN - 1 } }));
  // 先発の週は、短く退いたときだけ
  const t = joined(seedFor('start', 'main'), 'main'), tp = prepareMatch(t);
  assert.equal(prepareSubMatch(t, tp, fake(tp, 90)), null);
});
await test('サブ組の試合の反映: 評価・記録・疲労・検査（試合は仮の結果）', () => {
  const seed = seedFor('out', 'young'), s = joined(seed, 'young'), p = prepareMatch(s), m = runMatch(p), sp = prepareSubMatch(s, p, m);
  const without = advanceWeek(s, m), withSub = advanceWeek(s, m, fakeSub(sp, { met: true, rating: 7.5 }));
  ok(withSub.state);
  assert.equal(withSub.state.subMatches.length, 1);
  assert.equal(withSub.state.matches.length, 1); // matches とは別
  assert.equal(withSub.state.hero.eval - without.state.hero.eval, SUB_EVAL.request + SUB_EVAL.great);
  assert.equal(withSub.sub.opponent, sp.opponent);
  const tired = (st) => squad(st).filter((x) => !p.lineups[0].starters.some((q) => q.id === x.id)).reduce((n, x) => n + x.play.cond.fatigue, 0);
  assert.ok(tired(withSub.state) > tired(without.state)); // サブ組の選手にも出場ぶんの疲労
  assert.ok(withSub.state.hero.play.cond.fatigue > without.state.hero.play.cond.fatigue);
  // 別の週・別の試合の結果は弾く
  assert.throws(() => advanceWeek(s, m, { ...fakeSub(sp), round: 1 }), /サブ組の試合結果ではありません/);
  assert.throws(() => advanceWeek(s, m, { ...fakeSub(sp), replay: { ...fakeSub(sp).replay, input: { ...sp.input, seed: sp.input.seed + 1 } } }), /サブ組の試合結果ではありません/);
  const t = joined(seedFor('start', 'main'), 'main'), tp = prepareMatch(t);
  assert.throws(() => advanceWeek(t, fake(tp, 90), fakeSub(sp)), /サブ組の試合結果ではありません/);
  // 検査: 本戦が30分以上の節のサブ組の記録・上限・下がる評価は弾く
  const bad = structuredClone(withSub.state);
  bad.subMatches[0].report.eval.after = bad.subMatches[0].report.eval.before - 1;
  assert.notDeepEqual(checkSuccess(bad), []);
  const bad2 = structuredClone(withSub.state); bad2.matches[0].hero.min = 60;
  assert.notDeepEqual(checkSuccess(bad2), []);
  assert.deepEqual(seasonSummary(withSub.state).status.out, 1);
});
await test('1週で簡易モデルと実エンジンの本数: メンバー外の週はエンジン0本＋サブ組1本（実エンジンで通す）', () => {
  const seed = seedFor('out', 'young'), s = joined(seed, 'young');
  const t0 = Date.now(), out = advanceWeek(s), ms = Date.now() - t0;
  assert.ok(out.sub && out.state.subMatches.length === 1);
  assert.equal(out.state.lastMatch, null); // 本戦は簡易モデル。サブ組の記録は再生記録を持たない
  assert.ok(out.sub.score.every(Number.isInteger) && out.sub.hero.min > 0);
  ok(out.state);
  console.log(`  サブ組1本＋簡易の1週 ${ms}ms`);
});
// 負傷者が重なって、サブ組の先発（GK1＋外野手10）を組めないとき: 例外にせず試合なし・進行は止まらない（Y5 の不具合）。
// 状態を直接作る（特定のシードで負傷が起きることに頼らない）。残り14人のうち、GK 2人は健康・外野手は健康 keep 人だけにする。
function hurtRest(s, p, keep) {
  const t = structuredClone(s), used = new Set(p.lineups[0].starters.map((x) => x.id));
  let left = keep;
  for (const x of squadOf(t)) {
    if (used.has(x.id) || x.id === HERO_ID || x.play.mainPosition === 'GK') continue;
    if (left > 0) left--; else x.play.cond.injury = { kind: 'strain', until: 9999 };
  }
  return t;
}
await test('サブ組の試合: 負傷で外野手が10人に足りない（GK が2人いて健康な人数は11以上）でも例外にせず、試合なしで週が進む', () => {
  const seed = seedFor('out', 'young'), s = joined(seed, 'young'), p = prepareMatch(s), m = runMatch(p);
  const day = matchDay(s);
  // 外野手の健康が 9 人（主人公を含む）。GK は残り全員が健康
  const t9 = hurtRest(s, p, 8), rest9 = squadOf(t9).filter((x) => !p.lineups[0].starters.some((y) => y.id === x.id));
  const healthy = rest9.filter((x) => x.play.cond.injury === null || x.play.cond.injury === undefined);
  const gks = healthy.filter((x) => x.play.mainPosition === 'GK').length;
  // 前提: 旧条件（健康 ≥11 かつ GK あり）なら通ってしまう形で、selectLineup は落ちる（不具合の再現）
  if (gks >= 2) {
    assert.ok(healthy.length >= 11);
    assert.throws(() => selectLineup(rest9, t9.manager.style, { day, forceStart: HERO_ID }));
  }
  assert.equal(prepareSubMatch(t9, p, m), null);
  const out = advanceWeek(t9, m, undefined); // 試合なしで進む
  assert.equal(out.state.round, t9.round + 1);
  ok(out.state);
  // 外野手の健康が 10 人なら組める
  const t10 = hurtRest(s, p, 9), sp = prepareSubMatch(t10, p, m);
  assert.ok(sp && sp.lineups[0].starters.length === 11);
  // GK が全員負傷なら試合なし
  const noGk = structuredClone(s);
  for (const x of squadOf(noGk)) if (x.play.mainPosition === 'GK' && x.id !== HERO_ID && !p.lineups[0].starters.some((y) => y.id === x.id)) x.play.cond.injury = { kind: 'strain', until: 9999 };
  assert.ok(prepareSubMatch(noGk, p, m) === null || squadOf(noGk).some((x) => x.play.mainPosition === 'GK' && !p.lineups[0].starters.some((y) => y.id === x.id) && !x.play.cond.injury));
});
console.log(`successSub: ${passed} 件通過`);
