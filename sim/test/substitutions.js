import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { prepareFriendly, baseSetup } from '../friendly.js';
import { substitutionReadout, staminaReadout } from '../matchReadout.js';
import { EV, F_STA } from '../../engine/consts.js';
import { fatigue } from '../../engine/stamina.js';

const state = newGame(842), input = prepareFriendly(state, baseSetup(state)).input;
const min = n => n * 1200;
input.changes = [
  { t: min(19) + 1, k: 0, type: 'sub', slot: 5, bench: 1 },
  { t: min(34) + 1, k: 0, type: 'sub', slot: 2, bench: 2 },
  { t: min(36) + 1, k: 0, type: 'sub', slot: 8, bench: 3 },
];
const events = [[min(12), EV.CARD, 0, 5, 1], [min(20), EV.SUB, 0, 5, 1, 1],
  [min(21), EV.GOAL, 0, 5, 9, 0], [min(22), EV.CARD, 0, 5, 1], [min(30), EV.CARD, 0, 4, 2],
  [min(35), EV.SUB, 0, 2, 2, 0], [min(40), EV.GOAL, 0, 3, 9, 0]];
const frame = { t: min(36), sta: new Float32Array(22).fill(.5) }; frame.sta[5] = .85;
const before = structuredClone({ input, frame, events });
const data = substitutionReadout(input, frame, events);
assert.equal(data.current[5].id, input.teams[0].bench[1].id);
assert.equal(data.current[5].minutes, 16); assert.equal(data.current[5].goals, 1); assert.equal(data.current[9].assists, 1);
assert.equal(data.current[5].card, 1); assert.equal(data.current[4].card, 2); assert.equal(data.current[4].minutes, 30);
assert.equal(data.current[3].goals, 0, 'まだ起きていないイベントを見せない');
assert.equal(data.bench[1].fitness.percent, 85); assert.ok(data.bench[1].used);
assert.ok(data.bench[2].used); assert.ok(data.bench[3].used); assert.ok(!data.bench[4].used);
assert.equal(data.bench[4].fitness.percent, 100); assert.ok(data.current[8].pending);
const other=substitutionReadout(input,frame,[[min(10),EV.CARD,1,14,1]],1);
assert.equal(other.current[3].card,1);assert.equal(other.current[3].id,input.teams[1].players[3].id);
assert.equal(other.current[3].fitness.percent,50,'相手チームの11人分のoffsetを使う');
assert.deepEqual(data.changes.map(c => c.status), ['done', 'failed', 'pending']);
assert.deepEqual({ input, frame, events }, before, '表示集計は試合状態・入力・イベントを変えない');

// 負傷による自動交代（e[6]=1）は入力の changes に無いが、履歴に下がった選手つきで出る
const injured = substitutionReadout(input, frame, [...events, [min(33), EV.SUB, 0, 7, 4, 1, 1]]).changes.filter(c => c.injury);
assert.deepEqual(injured.map(c => [c.slot, c.bench, c.status, c.outgoing?.id]), [[7, 4, 'done', input.teams[0].players[7].id]]);

const afterSub = substitutionReadout(input, { ...frame, t: min(21) }, events);
assert.equal(afterSub.current[5].card, 0, '下がった選手の警告を交代選手へ移さない');
assert.equal(staminaReadout(undefined), null); assert.equal(staminaReadout(NaN), null);
assert.equal(staminaReadout(0).percent, 0); assert.equal(staminaReadout(2).percent, 100);
assert.equal(staminaReadout(.125).percent + staminaReadout(.125).spent, 100, '残量と消耗の丸めを揃える');
for (const s of [0, .1, .32, .5, .75, 1]) {
  // 表示式が実エンジンの最高速度・加速の補正と一致することを照合。
  const m = { F: new Float64Array(F_STA + 22), vmax0: [10], acc0: [3], vmax: [0], acc: [0] };
  m.F[F_STA] = s; fatigue(m, 0);
  const readout = staminaReadout(s);
  assert.equal(readout.speed, Math.round(m.vmax[0] / m.vmax0[0] * 100));
  assert.equal(readout.acceleration, Math.round(m.acc[0] / m.acc0[0] * 100));
}
console.log('OK 交代画面: 人物別の体力・出場時間・カード/得点・予約/不成立・元データ不変・消耗補正と実エンジンの一致');
await import('./subNow.js'); // B181 中断の最中の交代（sim/test/run.js は別PRが触っているのでここから呼ぶ）
