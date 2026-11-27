// 調子の遷移（B案）と面談の冷却
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { ownPlayers } from '../players.js';
import { nextForm, FORM_TRANSITION, MEETING_COOLDOWN } from '../condition.js';
import { applyMoodAction, moodActionReason } from '../playerMood.js';
import { checkState } from '../check.js';
import { serialize, deserialize } from '../save.js';

assert.equal(FORM_TRANSITION, 'b'); assert.equal(MEETING_COOLDOWN, 3);
// 範囲・左右対称・0 から ±3 まで届く（旧は 0 から ±1 止まり）
for (let f = -3; f <= 3; f++) for (let t = -3; t <= 3; t++) {
  const n = nextForm(f, t); assert.ok(n >= -3 && n <= 3 && Number.isInteger(n) && !Object.is(n, -0));
  assert.equal(nextForm(-f, -t), -n || 0, `非対称 ${f},${t}`);
}
assert.equal(nextForm(0, 3), 2); assert.equal(nextForm(2, 3), 3); assert.equal(nextForm(3, 3), 3); assert.equal(nextForm(-3, -3), -3);
// 定常分布（目標 -3〜3 一様）: 極端が稀に出て、普段から 80〜120% の範囲に広がる
const h = Array(7).fill(0); let f = 0, x = 12345; const rnd = () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296;
for (let d = 0; d < 200000; d++) { f = nextForm(f, Math.floor(rnd() * 7) - 3); h[f + 3]++; }
const pct = i => h[i] / 2000;
assert.ok(pct(0) + pct(6) > 3 && pct(0) + pct(6) < 9, `極端 ${pct(0) + pct(6)}%`);
assert.ok(h.every(v => v > 0) && pct(2) + pct(4) > 40, '段階がばらつかない');
// 面談: +2 のあと 3 日は同じ選手に使えず（理由が出る）、4日目の朝（3日後）から使える。保存・読み込みでも保持。旧データ（meetUntil なし）は使える
const s = newGame(20261128), p = ownPlayers(s)[0], day = s.clock.day;
assert.equal(moodActionReason(p, 'meeting', day), '');
p.play.cond.form = 0; applyMoodAction(p, 'meeting', day);
assert.equal(p.play.cond.form, 2); assert.equal(p.play.cond.meetUntil, day + 3);
assert.match(moodActionReason(p, 'meeting', day + 1), /2日後/); assert.match(moodActionReason(p, 'meeting', day + 2), /1日後/);
assert.equal(moodActionReason(p, 'meeting', day + 3), '');
assert.throws(() => applyMoodAction(p, 'meeting', day + 1));
assert.equal(moodActionReason(p, 'listen', day + 1).includes('励まし'), false, '他の行動に冷却が及ぶ');
assert.deepEqual(checkState(s), []);
assert.equal(deserialize(serialize(s)).persons[p.id].play.cond.meetUntil, day + 3);
console.log('OK formTransition: B案の遷移・対称・分布・面談の冷却');
