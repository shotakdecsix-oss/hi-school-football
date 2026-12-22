import assert from 'node:assert/strict';
import { checkChanceWatch } from './checkChanceWatch.js';
import { sampleInput } from '../../engine/sample.js';
import { RULES } from '../../data/rules.js';
import { MatchSession, EVENT } from '../matchSession.js';
import { highlightTicks, planHighlights, mergeWindows, isHighlight, HL_BEFORE, HL_AFTER, HL_SLOTS } from '../matchHighlights.js';
import { CHANCE_XG } from '../matchReview.js';

// 判定の単体: 基準は決定機（CHANCE_XG）と同じ。警告・できなかった交代・基準未満のシュートは見せ場にしない
const shot = xg => [10, EVENT.SHOT, 0, 3, xg, 0, 0, 0];
assert.equal(isHighlight(shot(CHANCE_XG)), true);
assert.equal(isHighlight(shot(CHANCE_XG - .01)), false);
assert.equal(isHighlight([10, EVENT.SHOT, 0, 3, .5, 0, 0, 2]), true, '試合中のPK');
assert.equal(isHighlight([10, EVENT.CARD, 0, 3, 1]), false);
assert.equal(isHighlight([10, EVENT.CARD, 0, 3, 2]), true);
assert.equal(isHighlight([10, EVENT.SUB, 0, 3, 1, 0]), false);
assert.equal(isHighlight([10, EVENT.SUB, 0, 3, 1, 1]), true);
assert.deepEqual(mergeWindows([100, 250, 900]), [{ from: 0, to: 350 }, { from: 900 - HL_BEFORE, to: 900 + HL_AFTER }]);

// 選び方: 得点・決定機などは全部。それが無い時間帯はいちばん惜しい場面を1つ。怪我・交代は別に足す
{
  const rules = { half: 40, et: 10 }, L = 40 * 60 * 20 / HL_SLOTS, at = (slot, d, e) => [slot * L + d, ...e];
  const sh = xg => [EVENT.SHOT, 0, 3, xg, 0, 0, 0];
  const log = [
    at(0, 100, sh(.05)), at(0, 500, [11, 3, 4]),                                        // 0: シュート > コーナー
    at(1, 100, sh(.08)), at(1, 500, sh(.02)), at(1, 520, [EVENT.MISS, 0, 3]),            // 1: 枠外 > その他（xG が大きくても）
    at(2, 100, sh(.3)), at(2, 2000, sh(.02)), at(2, 2040, [EVENT.SAVE, 1, 11]),          // 2: 決定機だけ（惜しい場面は足さない）
    at(3, 100, sh(.3)), at(3, 2000, [EVENT.GOAL, 0, 3, -1, 0]), at(3, 4000, sh(.4)),     // 3: 得点も決定機も全部
    at(4, 100, [EVENT.SUB, 0, 3, 1, 1]), at(4, 2000, [11, 3, 4]),                        // 4: 交代 + コーナー
    at(5, 0, [EVENT.HALF]), at(5, 400, sh(.02)), at(5, 2000, sh(.04)), at(10, 100, [EVENT.FULL]),
  ];
  const want = [[0, 100], [1, 500], [2, 100], [3, 100], [3, 2000], [3, 4000], [4, 100], [4, 2000], [5, 2000]].map(([s, d]) => s * L + d);
  assert.deepEqual(highlightTicks(log, rules), want);
  const mid = planHighlights(log.filter(e => e[0] <= L + 600), rules, L + 600);
  assert.deepEqual([mid.ticks, mid.known], [[100], L], '終わっていない時間帯の場面はまだ決めない');
}

const mk = seed => {
  const i = sampleInput(seed, { rules: RULES.interhigh });
  for (const team of i.teams) { team.bench = team.bench.slice(0, 7); [...team.players, ...team.bench].forEach((p, n) => Object.assign(p, { name: p.id, no: n + 1 })); }
  return new MatchSession(i, { day: 0 });
};
const finish = s => { const v = s.result(); return { score: v.frame.score, log: JSON.stringify(v.events), check: v.check }; };
checkChanceWatch(() => {
  const session = mk(100001);
  return { session, advance: () => session.advance(Infinity), result: () => finish(session) };
}, (r, t, stops, trail) => r.session.advance(t, stops, trail));
function byAdvance(seed) { const s = mk(seed); s.advance(Infinity); return finish(s); }
function byHighlight(seed) {
  const s = mk(seed); let calls = 0, jumps = 0, v;
  do { v = s.highlight(Infinity, { [EVENT.HALF]: true }); calls++; if (v.hl.s === 'jump' || v.hl.s === 'seek') jumps++; } while (!v.finished && calls < 20000);
  return { ...finish(s), calls, jumps };
}
function bySpeed(seed, speed) { // ×speed の観戦（watch）で最後まで
  const s = mk(seed); let v; do { v = s.watch(speed, 2, Infinity, {}); } while (!v.finished); return finish(s);
}
for (const seed of [100001, 100002]) {
  const ref = byAdvance(seed);
  assert.deepEqual(byAdvance(seed), ref, '決定性');
  const h = byHighlight(seed);
  assert.equal(h.check, ref.check, `ハイライトでも同じ記録（seed ${seed}）`);
  assert.deepEqual([h.score, h.log], [ref.score, ref.log]);
  for (const sp of [1, 2, 5, 10]) if (seed === 100001) assert.equal(bySpeed(seed, sp).check, ref.check, `×${sp} でも同じ記録`);
  // 見せ場の判定は同じ試合で毎回同じ
  const rules = RULES.interhigh, a = highlightTicks(JSON.parse(ref.log), rules), b = highlightTicks(JSON.parse(byAdvance(seed).log), rules);
  assert.deepEqual(a, b);
  for (const e of JSON.parse(ref.log)) if (e[1] === EVENT.SHOT && e[4] >= CHANCE_XG) assert.ok(a.includes(e[0]), `決定機は全部見せる（seed ${seed} tick ${e[0]}）`);
  const shown = mergeWindows(a).length;
  assert.ok(shown >= 8, `場面が少なすぎない（${shown}）`);
  // 再生した区間が、通しで選んだ区間と同じ（先読みの呼び出し方に結果が左右されない）
  const s = mk(seed), seen = []; let v;
  do { v = s.highlight(Infinity, {}); if (v.hl.s === 'play') { const last = seen.at(-1); if (last && v.frame.t - 2 <= last.to) last.to = v.frame.t; else seen.push({ from: v.frame.t - 2, to: v.frame.t }); } } while (!v.finished);
  const want = mergeWindows(a);
  assert.equal(seen.length <= want.length && seen.length >= want.length - 1, true, `区間の数 ${seen.length}/${want.length}`);
  for (const x of seen) assert.ok(want.some(w => x.from >= w.from - 2 && x.to <= w.to), `区間の外を再生していない ${x.from}-${x.to}`);
  console.log(`seed ${seed}: 見せ場 ${a.length}・ハイライト呼び出し ${h.calls}（飛び/探し ${h.jumps}）`);
}
console.log('matchHighlights OK');
