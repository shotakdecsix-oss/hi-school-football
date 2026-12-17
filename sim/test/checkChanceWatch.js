import assert from 'node:assert/strict';

// 最初のチャンスの前後を観戦し、残りを通し計算と照合する。
export function checkChanceWatch(make, advance) {
  const reference = make();
  reference.advance();
  const expected = reference.result();
  const runner = make();
  let slow = false, restored = false;
  for (let i = 0; i < 15000; i++) {
    const v = runner.session.watch(10, 2, Infinity, {}, 0, (t, stops, trail) => advance(runner, t, stops, trail));
    assert.equal(v.watchSpeed, v.chance ? 2 : 10);
    if (v.chance) slow = true;
    else if (slow) { restored = true; break; }
    if (v.finished || v.choice) break;
  }
  assert.ok(slow && restored, '×10→×2→×10');
  runner.advance();
  assert.deepEqual(runner.result(), expected, '通し計算と観戦後の結果');
}
