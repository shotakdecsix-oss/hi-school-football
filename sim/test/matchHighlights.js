import assert from 'node:assert/strict';
import { checkChanceWatch } from './checkChanceWatch.js';
import { sampleInput } from '../../engine/sample.js';
import { RULES } from '../../data/rules.js';
import { MatchSession, EVENT } from '../matchSession.js';
import { highlightTicks, mergeWindows, isHighlight, HL_BEFORE, HL_AFTER } from '../matchHighlights.js';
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
  const a = highlightTicks(JSON.parse(ref.log)), b = highlightTicks(JSON.parse(byAdvance(seed).log));
  assert.deepEqual(a, b);
  console.log(`seed ${seed}: 見せ場 ${a.length}・ハイライト呼び出し ${h.calls}（飛び/探し ${h.jumps}）`);
}
console.log('matchHighlights OK');
