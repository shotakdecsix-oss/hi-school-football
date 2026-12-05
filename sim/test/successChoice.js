// サクセス: 決定的場面の選択（B29-S）。観戦で選んだ試合＝本物の試合（保存→読み込みの再生で同じ）／選ばなければ従来と同じ／採点・評価の増減と上限
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { prepareMatch, createMatchRunner, runMatch, choiceMax } from '../success/match.js';
import { rating, evaluate, evaluateSub, choiceOutcome, choiceRating, choiceEval } from '../success/rating.js';
import { CHOICE } from '../success/consts.js';
import { checkSuccess } from '../success/check.js';
import { pack, serialize, deserialize } from '../success/save.js';
import { validMatchInput } from '../friendly.js';
import { MatchSession } from '../matchSession.js';
import { digestMatch } from '../../engine/match.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { choiceOptions } from '../../ui/successChoice.js';
import { seedWhere } from './seedSearch.js';

async function test(name, fn) { await fn(); console.log(`OK successChoice: ${name}`); }
const joined = (seed) => { const s = newSuccess(seed); return joinClub(s, s.offers[0].id); };
const ORDER = ['pass', 'dribble', 'shot'];
// 観戦と同じ進め方: 止まるたびに pick(場面, 回数) で選び、最後まで進める
function watch(prepared, pick) {
  const runner = createMatchRunner(prepared, { choice: true }), holds = [];
  for (;;) {
    const v = runner.advance();
    if (v.choice) { holds.push(v.choice); const c = pick(v.choice, holds.length - 1); if (c) runner.choose(c); continue; }
    if (v.finished) return { runner, holds, result: runner.result() };
  }
}
// 候補のある種類を順に選ぶ（おまかせ以外）
const rotate = (h, n) => { for (let j = 0; j < 3; j++) { const c = ORDER[(n + j) % 3]; if (h.cands[c]) return c; } return 'auto'; };
const choicesOf = (input) => input.changes.filter((c) => c.type === 'choice');
// 先発で、観戦すると1回以上止まる試合（シードの違いに頼らない）
let found = null;
const starter = () => found ??= (() => {
  const seed = seedWhere(7, (sd) => { const s = joined(sd), p = prepareMatch(s); return p.status === 'start' && watch(p, () => 'auto').holds.length > 0; }, { max: 60, label: '決定的場面' });
  const s = joined(seed); return { s, p: prepareMatch(s) };
})();

await test('選んだ試合は「最初の入力 + changes」で同じ試合。保存→読み込みの再生でも同じ', () => {
  const { s, p } = starter(), { holds, result } = watch(p, rotate);
  assert.ok(holds.length >= 1 && holds.length <= CHOICE.max);
  const picks = choicesOf(result.replay.input);
  assert.equal(picks.length, holds.length);
  assert.ok(picks.every((c) => c.k === 0 && c.choice !== 'auto'));
  assert.equal(result.judge.choices.length, holds.length);
  assert.ok(result.judge.choices.every((c) => [1, 0, -1].includes(c.out)));
  // worker と同じ: 選択を最初の入力に足して最後まで計算
  const again = runMatch({ ...p, input: { ...p.input, changes: [...p.input.changes, ...picks] } });
  assert.equal(again.replay.check, result.replay.check);
  assert.deepEqual(again.score, result.score);
  assert.deepEqual(again.judge, result.judge);
  // 保存→読み込み→再生
  assert.ok(validMatchInput(result.replay.input, ENGINE_VERSION));
  const next = advanceWeek(s, result).state;
  assert.deepEqual(checkSuccess(next), []);
  const loaded = deserialize(serialize(pack(next)));
  assert.equal(choicesOf(loaded.lastMatch.input).length, holds.length);
  const replay = new MatchSession(loaded.lastMatch.input, { day: p.day });
  replay.advance(Infinity);
  assert.equal(digestMatch(replay.match), loaded.lastMatch.check);
});
await test('おまかせ・スキップ（止めない）は従来と同じ結果。途中でおまかせに切り替えても、選択を足した計算と同じ', () => {
  const { p } = starter(), base = runMatch(p);
  const auto = watch(p, () => 'auto').result;
  assert.equal(auto.replay.check, base.replay.check);
  assert.deepEqual(auto.judge.choices, []); assert.equal(auto.judge.rating, base.judge.rating);
  // 選ばずに進めても（エンジンが 'auto' を記録）同じ
  assert.equal(watch(p, () => null).result.replay.check, base.replay.check);
  // 1回目だけ選び、以後はおまかせ（ハイライト・スキップへの切り替え）
  const runner = createMatchRunner(p, { choice: true });
  let v;
  do v = runner.advance(); while (!v.choice && !v.finished);
  assert.ok(v.choice);
  runner.choose(rotate(v.choice, 0)); runner.setChoiceOn(false);
  v = runner.advance(); assert.ok(v.finished && !v.choice);
  const live = runner.result(), picks = choicesOf(live.replay.input);
  assert.equal(picks.length, 1);
  assert.equal(runMatch({ ...p, input: { ...p.input, changes: [...p.input.changes, ...picks] } }).replay.check, live.replay.check);
});
await test('採点の増減は1回 ±0.25・1試合 ±1.0 まで。評価は差 ×1・±3 まで（サブ組・カップ戦は下がらない）', () => {
  const good = (n) => Array.from({ length: n }, (_, i) => ({ t: i, choice: 'shot', out: 1 })), bad = (n) => good(n).map((c) => ({ ...c, out: -1 }));
  assert.equal(choiceRating(good(1)), 0.25); assert.equal(choiceRating(good(6)), 1); assert.equal(choiceRating(bad(9)), -1);
  assert.equal(choiceRating([...good(2), ...bad(1)]), 0.25); assert.equal(choiceRating([]), 0);
  assert.equal(choiceEval(good(5)), 3); assert.equal(choiceEval(bad(5)), -3);
  // 採点（rating）に入る: 何も無い FW の 90分（5.8 → 6.0）に +1.0（6.8 → 7.0）・−1.0（4.8 → 5.0）
  const facts = (choices) => ({ stats: {}, spell: { slot: 9, from: 0, to: Infinity }, min: 90, score: [0, 0], conceded: [], events: [], goals: [], on: () => true, choices });
  assert.equal(rating(facts([]), 'FW', false), 6);
  assert.equal(rating(facts(good(8)), 'FW', false), 7);
  assert.equal(rating(facts(bad(8)), 'FW', false), 5);
  const e = evaluate(50, 50, { requestOk: false, seasonOk: false, rating: 5.5, fruits: 0, choices: bad(2) });
  assert.equal(e.parts.choice, -2);
  assert.equal(evaluate(50, 50, { requestOk: false, seasonOk: false, rating: 5.5, fruits: 0 }).parts.choice, undefined);
  const sub = evaluateSub(50, 50, { requestOk: false, rating: 5.5, choices: bad(3) });
  assert.equal(sub.after, 50); assert.equal(sub.parts.choice, -3);
  assert.equal(evaluateSub(50, 50, { requestOk: false, rating: 5.5, choices: good(2) }).after, 52);
});
await test('良し悪しの判定と、出場時間による上限', () => {
  const d = (o) => ({ goals: 0, ast: 0, shots: 0, sot: 0, pas: 0, pasOk: 0, disp: 0, fouled: 0, ...o });
  assert.equal(choiceOutcome(d({ shots: 1, sot: 1 })), 1);
  assert.equal(choiceOutcome(d({ shots: 1 })), -1);
  assert.equal(choiceOutcome(d({ pas: 1, pasOk: 1 })), 1);
  assert.equal(choiceOutcome(d({ pas: 1 })), -1);
  assert.equal(choiceOutcome(d({ pas: 1, pasOk: 1, disp: 1 })), -1);
  assert.equal(choiceOutcome(d({ fouled: 1 })), 1);
  assert.equal(choiceOutcome(d({})), 0);
  const MIN = 1200;
  assert.equal(choiceMax(0), 3); assert.equal(choiceMax(45 * MIN), 2); assert.equal(choiceMax(60 * MIN), 1); assert.equal(choiceMax(85 * MIN), 0);
});
await test('保存の検査: changes の choice を受け、不正な値は拒否。画面の候補は null の種類を出さない', () => {
  const { p } = starter(), input = structuredClone(p.input);
  input.changes.push({ t: 100, k: 0, type: 'choice', slot: 9, choice: 'pass' });
  assert.ok(validMatchInput(input, ENGINE_VERSION));
  for (const bad of [{ slot: 0 }, { slot: 11 }, { choice: 'cross' }]) {
    const x = structuredClone(input); Object.assign(x.changes.at(-1), bad);
    assert.equal(validMatchInput(x, ENGINE_VERSION), false);
  }
  const hold = { t: 1, k: 0, slot: 9, i: 9, x: 30, y: 2, dist: 22.6, n: 1, max: 3, auto: 'pass', cands: { shot: { xg: 0.12 }, pass: null, dribble: { x: 36, y: 1, dist: 6 } } };
  const o = choiceOptions(hold, 1, []);
  assert.deepEqual(o.map((x) => x.choice), ['shot', 'dribble', 'auto']);
  assert.match(o[0].detail, /12%/); assert.match(o[1].detail, /23m → 17m/);
});
