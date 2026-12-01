import assert from 'node:assert/strict';
import { createSession, stepDay, dayAnimation, newSeasonState, openState, changeState, nextSeasonState, setupState, addPlayTime } from '../session.js';
import { syncCoach } from '../coach.js';
import { advanceDay } from '../advance.js';
import { checkState } from '../check.js';
import { createSeason } from '../competitions.js';
import { newGame } from '../state.js';
import { baseSetup, saveBaseSetup } from '../friendly.js';
import { calendar } from '../clock.js';
import { KANAGAWA_REAL } from '../seasonProfile.js';

// 画面から切り出した進行・保存が、これまでの呼び出しと同じ結果になること。
const fakeStore = () => { const log = []; return { log, async save(state, id, rev) { log.push([id, rev]); return { id, revision: (rev ?? 0) + 1 }; } }; };

{ // 保存: 有効スロットと世代番号を引き継ぐ
  const store = fakeStore(), s = createSession(store);
  assert.equal(s.active, null);
  const state = newSeasonState(7, undefined);
  await s.save(state, { id: 'manual1' });
  assert.deepEqual(s.active, { id: 'manual1', revision: 1 });
  await s.save(state);
  assert.deepEqual(store.log, [['manual1', null], ['manual1', 1]]);
  assert.equal(typeof s.saveMs, 'number');
  s.clearActive(); assert.equal(s.active, null);
  await assert.rejects(() => s.save(state));
}
{ // 新規ゲーム・開く・変更は従来の式と同じ
  const a = newSeasonState(11, undefined), b = createSeason(newGame(11, undefined), KANAGAWA_REAL);
  assert.deepEqual(a, b);
  assert.deepEqual(openState(a), syncCoach(a));
  const mark = s => { const n = structuredClone(s); n.meta.playSec += 5; return n; };
  assert.deepEqual(changeState(a, mark), syncCoach(mark(a)));
  const t = structuredClone(a); addPlayTime(t, 2.5); assert.equal(t.meta.playSec, a.meta.playSec + 2.5);
}
{ // 日進行: 40日まで従来の経路（syncCoach→advanceDay→syncCoach）と一致
  let old = newSeasonState(21, undefined), now = old, n = 0;
  for (let i = 0; i < 40; i++) {
    const before = syncCoach(old), r = advanceDay(before, { force: true });
    r.state = syncCoach(r.state); old = r.state;
    const step = stepDay(now, { force: true });
    assert.equal(step.advanced, r.advanced); assert.deepEqual(step.state, r.state); assert.equal(step.stop, r.stop);
    assert.deepEqual(step.before, before);
    const anim = dayAnimation(step.before, step.state);
    assert.equal(anim.day, before.clock.day); assert.ok(Array.isArray(anim.changes)); assert.equal(typeof anim.restCount, 'number');
    now = step.state; n++;
  }
  assert.equal(n, 40); assert.deepEqual(checkState(now), []);
  // 要対応があるとき（force なし）は進まず、理由を返す
  const blocked = structuredClone(now); blocked.inbox.push({ id: 'need1', day: blocked.clock.day, kind: 'test', params: {}, need: true, done: false });
  const refused = stepDay(blocked); assert.equal(refused.advanced, false); assert.equal(typeof refused.reason, 'string');
}
{ // 設定の保存・翌年度は元の状態を変えない。保存の結果は従来の式と同じ
  const s = newSeasonState(31, undefined), copy = structuredClone(s), setup = baseSetup(s);
  const a = setupState(s, setup), b = saveBaseSetup(s, setup);
  b.archive.records[`setup:${calendar(b.clock.day).season}`] = { day: b.clock.day };
  assert.deepEqual(a, b); assert.deepEqual(s, copy); assert.deepEqual(checkState(a), []);
  assert.throws(() => nextSeasonState(s), /年度末/); assert.deepEqual(s, copy);
}
console.log('OK session');
