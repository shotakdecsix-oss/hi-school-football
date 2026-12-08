// 高校の手応えの表示（sim/trainingFeel.js）。表示用の計算が状態を変えないこと・段の判定。エンジンは回さない。
import assert from 'node:assert/strict';
import { newSeasonState, openState, stepDay, dayAnimation } from '../session.js';
import { dayFeel, weekSteps, weekArrows } from '../trainingFeel.js';
import { DayFeel, WeekSteps } from '../../ui/feel.js';

let s = openState(newSeasonState(5)), days = 0, weeks = 0;
for (let i = 0; i < 14; i++) {
  const out = stepDay(s, { force: true });
  assert.ok(out.advanced);
  const keep = JSON.stringify([out.before, out.state]);
  const rows = dayAnimation(out.before, out.state).feel;
  assert.equal(JSON.stringify([out.before, out.state]), keep);
  assert.deepEqual(rows, dayFeel(out.before, out.state));
  assert.ok(rows.length <= 3 && rows.every((r) => r.from >= 0 && r.from <= r.to && r.to <= 1));
  if (rows.length === 3) days++;
  if (rows.length) assert.ok(DayFeel({ state: out.state, rows }));
  const report = out.state.inbox.find((e) => e.kind === 'growth' && e.day === out.state.clock.day);
  if (report) { assert.ok(WeekSteps({ state: out.state, report }) !== undefined); weeks++; }
  s = out.state;
}
assert.ok(days >= 5, `手応えが出た日 ${days}`);
assert.ok(weeks >= 1);

const steps = weekSteps([['a', 0, 99, 100], ['a', 1, 101, 102], ['b', 0, 109, 110], ['b', 2, 119, 120], ['c', 0, 100, 101]],
  [{ id: 'c', from: [2, 'E'], to: [3, 'D'] }, { id: 'a', from: [3, 'D'], to: [2, 'D'] }]);
assert.deepEqual(steps.map((r) => r.id), ['c', 'b', 'a']);
assert.deepEqual([steps[0].rank, steps[0].stars, steps[2].steps], [['E', 'D'], [2, 3], [[0, 9, 10]]]);
// 週報の↑: 直近4週（28日未満）の伸びの合計で分ける。今週伸びていない能力には付けない。
const g = (day, changes) => ({ kind: 'growth', day, params: { changes } });
const now = g(35, [['a', 0, 103, 104], ['a', 1, 101, 102], ['a', 2, 103, 104], ['a', 3, 100, 100], ['a', 4, 100, 101]]);
const inbox = [g(7, [['a', 4, 90, 100]]), g(14, [['a', 0, 100, 101], ['a', 3, 90, 100]]), g(21, [['a', 0, 101, 102], ['a', 2, 100, 103]]),
  g(28, [['a', 0, 102, 103], ['a', 1, 100, 101]]), now, g(42, [['a', 4, 101, 110]])];
const keepInbox = JSON.stringify(inbox), arrows = weekArrows(inbox, now);
assert.deepEqual([0, 1, 2, 3, 4].map((k) => arrows('a', k)), ['↑↑↑', '↑↑', '↑↑↑', '', '↑']);
assert.equal(JSON.stringify(inbox), keepInbox);
console.log('OK hsFeel: 高校の手応えの計算（状態を変えない・段の判定）');
