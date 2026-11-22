import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { createSeason, dueMatch, resolveOtherMatches, processRetirement } from '../competitions.js';
import { advanceDay } from '../advance.js';
import { seasonEnded } from '../seasonReview.js';
import { startNextSeason } from '../seasonTransition.js';
import { checkState } from '../check.js';
import { recordGrowthHistory, cohortCurves, RANKS } from '../growthHistory.js';
import { readReports } from './reportHelpers.js';
import { serialize, deserialize } from '../save.js';

let s = createSeason(newGame(21));
while (!seasonEnded(s)) {
  s = readReports(s); const m = dueMatch(s);
  if (m) { const self = m.home === s.ownSchool; m.res = { h: self ? 2 : 0, a: self ? 0 : 2, pk: null, et: false }; resolveOtherMatches(s); processRetirement(s); }
  else s = advanceDay(s).state;
}
const h = s.archive.growth.hist;
assert.ok(h.team.length >= 11 && h.team.length <= 13, `月次 ${h.team.length}`); // 1年で約12点
assert.equal(Object.keys(h.players).length, 36);
for (const rec of Object.values(h.players)) { assert.ok(rec.pts.length >= 10); assert.ok(rec.pts.every(p => p[2] >= 0 && p[2] <= 7 && p[3] >= 0 && p[3] <= 5)); }
assert.deepEqual(Object.keys(cohortCurves(s)).sort(), ['2024', '2025', '2026']); // 3学年＝3つの代
assert.deepEqual(checkState(s), []);
const next = startNextSeason(s);
const h2 = next.archive.growth.hist, grad = Object.entries(h2.players).filter(([id]) => next.persons[id].status === 'graduate');
assert.equal(grad.length, 12); assert.ok(grad.every(([, r]) => r.ent === 2024 && r.pts.length >= 12)); // 卒業後も足跡が残る
assert.deepEqual(deserialize(serialize(next)).archive.growth.hist, h2); assert.deepEqual(checkState(next), []);
assert.ok(RANKS.length === 8);
console.log('OK 成長の足跡（月次・代別・卒業後も保存）');
