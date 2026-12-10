// B79-A1 続きもの（sim/arc.js）の試験。純関数だけ（保存・画面にはつないでいない）。
import assert from 'node:assert/strict';
import { ARC, ARC_TYPES, arcAnswer, arcCanStart, arcChance, arcChoices, arcDue, arcInterrupt, arcResolve,
  arcSlotFree, arcStart, choiceFit, transferableTraits } from '../arc.js';

let passed = 0;
const test = (name, fn) => { fn(); console.log(`OK arc: ${name}`); passed++; };

const play = (seed, type, picks, personality = 'competitive') => {
  let run = arcStart({ type, a: 'p1', b: type === 'mentor' || type === 'rival' ? 'p2' : 'manager', at: 100 }), at = 100;
  for (const choice of picks) { at = run.next; run = arcAnswer({ seed, run, choice, personality, at }); }
  return run;
};

test('種類は4つ・各3話・各話2〜3択・道は2つ', () => {
  assert.deepEqual(Object.keys(ARC_TYPES).sort(), ['manager', 'mentor', 'rival', 'wall']);
  for (const type of Object.keys(ARC_TYPES)) {
    assert.equal(ARC_TYPES[type].choices.length, ARC.episodes);
    for (let ep = 1; ep <= 3; ep++) {
      const c = arcChoices(type, ep), paths = new Set(c.map(k => ARC_TYPES[type].choices[ep - 1][k]));
      assert.ok(c.length >= 2 && c.length <= 3); assert.deepEqual([...paths].sort(), ['bold', 'careful']);
    }
  }
});

test('始まりの条件（先輩と後輩・壁・監督・ライバル）', () => {
  const senior = { position: 'CM', grade: 3, traits: ['one_touch', 'playmaker'] };
  assert.ok(arcCanStart('mentor', { senior, junior: { position: 'CM', grade: 1, traits: [] } }));
  assert.ok(!arcCanStart('mentor', { senior, junior: { position: 'FW', grade: 1, traits: [] } }), '別ポジション');
  assert.ok(!arcCanStart('mentor', { senior, junior: { position: 'CM', grade: 3, traits: [] } }), '同学年');
  assert.ok(!arcCanStart('mentor', { senior, junior: { position: 'CM', grade: 1, traits: ['hold_ball'] } }), '排他のみ');
  assert.ok(!arcCanStart('mentor', { senior: { ...senior, traits: ['playmaker', 'big_stage_weak'] },
    junior: { position: 'CM', grade: 2, traits: [] } }), '新特性・負の特性は渡さない');
  assert.ok(arcCanStart('wall', { lastTalk: { topic: 'playingTime', choice: 'challenge' } }));
  assert.ok(!arcCanStart('wall', { lastTalk: { topic: 'playingTime', choice: 'listen' } }));
  assert.ok(arcCanStart('manager', { lastTalk: { topic: 'praise', choice: 'challenge' } }));
  assert.ok(arcCanStart('rival', { lastTalk: { topic: 'rival', choice: 'bond' } }));
  assert.ok(!arcCanStart('rival', {}));
  assert.throws(() => arcCanStart('ace', {}), RangeError);
});

test('同時の本数・同じ組は1回まで・監督は何本でも相手', () => {
  const run = { type: 'mentor', a: 'p1', b: 'p2' };
  assert.ok(arcSlotFree({ type: 'mentor', a: 'p3', b: 'p4', runs: [run] }));
  assert.ok(!arcSlotFree({ type: 'mentor', a: 'p3', b: 'p4', runs: [run, { type: 'wall', a: 'p5', b: 'coach' }] }), '高校は2本まで');
  assert.ok(!arcSlotFree({ type: 'wall', a: 'p2', b: 'coach', runs: [run] }), '進行中の人');
  assert.ok(arcSlotFree({ type: 'wall', a: 'p6', b: 'coach', runs: [{ type: 'wall', a: 'p5', b: 'coach' }] }));
  assert.ok(!arcSlotFree({ type: 'mentor', a: 'p1', b: 'p2', done: [run] }), '同じ組の同じ種類');
  assert.ok(!arcSlotFree({ type: 'rival', a: 'hero', b: 'm2', runs: [{ type: 'manager', a: 'hero', b: 'manager' }] }), 'サクセスは1本');
});

test('再読込で同じ（同じ入力→同じ間隔・判定）・元を変えない', () => {
  const picks = ['encourage', 'assign', 'challenge'];
  assert.deepEqual(play(7, 'mentor', picks), play(7, 'mentor', picks));
  const run = arcStart({ type: 'mentor', a: 'p1', b: 'p2', at: 0 }), copy = structuredClone(run);
  arcAnswer({ seed: 1, run, choice: 'watch', personality: 'steady', at: 0 });
  assert.deepEqual(run, copy);
  const end = play(7, 'mentor', picks);
  const r = () => arcResolve({ seed: 7, run: end, senior: ['one_touch', 'cut_in'], junior: [] });
  assert.deepEqual(r(), r());
});

test('間隔（高校は14〜28日・サクセスは4〜8週）と届く日', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const hs = arcAnswer({ seed, run: arcStart({ type: 'wall', a: 'p1', b: 'coach', at: 50 }), choice: 'listen', personality: 'careful', at: 50 });
    assert.ok(hs.next - 50 >= 14 && hs.next - 50 <= 28); assert.ok(!arcDue(hs, hs.next - 1) && arcDue(hs, hs.next));
    const su = arcAnswer({ seed, run: arcStart({ type: 'manager', a: 'hero', b: 'manager', at: 10 }), choice: 'listen', personality: 'careful', at: 10 });
    assert.ok(su.next - 10 >= 4 && su.next - 10 <= 8);
  }
  const done = play(3, 'wall', ['challenge', 'challenge', 'watch']);
  assert.equal(done.ep, 4); assert.ok(!arcDue(done, 9999));
});

test('分岐（最後に選んだ道）と不正な応じ方', () => {
  const a = play(1, 'rival', ['challenge']), b = play(1, 'rival', ['bond']);
  assert.equal(a.path, 'bold'); assert.equal(b.path, 'careful');
  assert.equal(play(1, 'rival', ['challenge', 'bond']).path, 'careful');
  assert.throws(() => arcAnswer({ seed: 1, run: arcStart({ type: 'mentor', a: 'p1', b: 'p2', at: 0 }), choice: 'cheer', personality: 'jolly', at: 0 }), RangeError);
  assert.throws(() => arcResolve({ seed: 1, run: a }), RangeError, '途中では判定しない');
});

test('中断の理由', () => {
  const run = arcStart({ type: 'mentor', a: 'p1', b: 'p2', at: 0 });
  assert.equal(arcInterrupt(run, {}), null);
  assert.equal(arcInterrupt(run, { bGone: true }), 'left');
  assert.equal(arcInterrupt(run, { longInjury: true }), 'injury');
  assert.equal(arcInterrupt(run, { expired: true }), 'expired');
});

test('成功率の範囲と性格の相性', () => {
  assert.equal(choiceFit('competitive', 'challenge'), 1); assert.equal(choiceFit('competitive', 'cheer'), -1);
  assert.equal(choiceFit('leader', 'bond'), 1); assert.equal(choiceFit('steady', 'watch'), 0);
  for (let fit = -3; fit <= 3; fit++) {
    const c = arcChance({ fit });
    assert.ok(c >= ARC.minChance && c <= ARC.maxChance);
  }
  assert.ok(arcChance(play(1, 'wall', ['challenge', 'challenge', 'challenge'])) > arcChance(play(1, 'wall', ['listen', 'encourage', 'watch'])));
  let wins = 0; const n = 2000;
  for (let seed = 1; seed <= n; seed++) if (arcResolve({ seed, run: play(seed, 'manager', ['listen', 'listen', 'bond'], 'steady'), senior: [], junior: [] }).ok) wins++;
  const expect = arcChance(play(1, 'manager', ['listen', 'listen', 'bond'], 'steady')) / 1000;
  assert.ok(Math.abs(wins / n - expect) < .04, `実測 ${wins / n} 期待 ${expect}`);
});

test('判定の中身（先輩の特性・練習の条件・サクセスのゲージ）', () => {
  const senior = ['one_touch', 'cut_in', 'playmaker'], junior = ['long_shot'];
  assert.deepEqual(transferableTraits(senior, junior).sort(), ['cut_in', 'one_touch']);
  assert.deepEqual(transferableTraits(senior, ['a', 'b', 'c', 'd']), [], '上限');
  let got = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const run = play(seed, 'mentor', ['encourage', 'assign', 'challenge']);
    const r = arcResolve({ seed, run, senior, junior });
    if (r.ok) { got++; assert.ok(['cut_in', 'one_touch'].includes(r.trait)); }
    else assert.equal(r.trait, undefined);
    if (r.ok) assert.equal(arcResolve({ seed, run, senior, junior, practiced: false }).trait, null);
  }
  assert.ok(got > 0);
  for (let seed = 1; seed <= 50; seed++) {
    const r = arcResolve({ seed, run: play(seed, 'wall', ['challenge', 'challenge', 'challenge']), junior: ['hold_ball'], pool: ['one_touch', 'clutch', 'finisher'] });
    if (r.ok) assert.equal(r.trait, 'clutch', '排他・新特性は除く');
    const s = arcResolve({ seed, run: play(seed, 'rival', ['challenge', 'challenge', 'challenge']) });
    if (s.ok) assert.equal(s.gauge, ARC.successGauge);
  }
});

console.log(`arc tests passed: ${passed}`);
