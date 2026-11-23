import assert from 'node:assert/strict';
import * as T from '../../render/vendor/three.min.js';
import { DIM } from '../../render/looks.js';
import { sampleFrames, appendFrames, motionClock, strideLength, TAU, legAngles, strikePose, advancePose } from '../../render/motion.js';
import { createFootwork } from '../../render/footwork.js';
import { MatchSession } from '../matchSession.js';
import { newGame } from '../state.js';
import { baseSetup, prepareFriendly } from '../friendly.js';

// ×2でも中間tickが届き、描画の間引きで消えない。分割実行で試合結果を変えない。
const state = newGame(100006), input = prepareFriendly(state, baseSetup(state)).input;
const detailed = new MatchSession(input), plain = new MatchSession(input), buffer = [];
for (let t = 2; t <= 40; t += 2) {
  const v = detailed.advance(t, {}, 16); plain.advance(t);
  assert.ok(v.trail.some(f => f.t === t - 1));
  appendFrames(buffer, [...v.trail, v.frame]);
}
assert.deepEqual(buffer.map(f => f.t), Array.from({ length: 40 }, (_, i) => i + 1));
const { digestMatch } = await import('../../engine/match.js');
assert.equal(digestMatch(detailed.match), digestMatch(plain.match));

// 同じ試合秒へ到達した時点の歩調は、描画FPS・再生倍率によらない。停止中は進まない。
function travel(rate, fps) {
  const clock = motionClock(); let phase = 0;
  for (let n = 0; n <= Math.floor(fps * 20 / rate); n++) phase += clock.step(n / fps * rate * 20).dt * 6 / strideLength(6) * TAU;
  phase += clock.step(400).dt * 6 / strideLength(6) * TAU;
  const before = phase;
  for (let n = 0; n < 100; n++) phase += clock.step(400).dt * 6 / strideLength(6) * TAU;
  assert.ok(Math.abs(phase - before) < 1e-10);
  return phase;
}
for (const [rate, fps] of [[1, 30], [2, 60], [5, 60], [10, 60], [30, 60], [60, 60], [180, 60], [600, 60]]) assert.ok(Math.abs(travel(rate, fps) - travel(1, 60)) < 1e-9);
const c = motionClock(); c.step(200); assert.equal(c.step(100).reset, true); assert.ok(c.step(100000).dt > 0);
{
  // ゴールで自動停止しても喜ぶ演出は終わる。キック等のプレー動作は停止位置を保つ。
  const goal = { type: 'celebrate', t: 0, dur: 3.6 }, dive = { type: 'dive', t: 0, dur: 1.2 };
  for (let n = 0; n < 240; n++) { advancePose(goal, 0, 1 / 60); advancePose(dive, 0, 1 / 60); }
  assert.ok(goal.t > goal.dur); assert.equal(dive.t, 0);
  advancePose(dive, 1.2, 0); assert.equal(dive.t, dive.dur);
}

// 不均等な途中コマ・重複コマでも試合時刻に比例する。
const seq = [{ t: 0 }, { t: 1 }, { t: 5 }, { t: 20 }, { t: 20 }];
for (const progress of [0, .1, .5, .9, 1]) {
  const { a, b, u } = sampleFrames(seq, progress); assert.equal(a.t + (b.t - a.t) * u, progress * 20);
}
assert.equal(sampleFrames([{ t: 5 }, { t: 5 }], 1).u, 1);
assert.equal(sampleFrames(seq, 1).a.t, 5, '終端の重複コマで速度を0にしない');

function figure(scale = 1, heading = 0) {
  const root = new T.Group(), body = new T.Group(); root.add(body); body.scale.set(scale, scale, scale);
  const mk = (parent, x, y, z) => { const p = new T.Group(); p.position.set(x, y, z); parent.add(p); return p; };
  const pelvis = mk(body, 0, DIM.hip, 0);
  const p = { root, body, pelvis, x: 0, z: 0, h: heading, ph: 0, touch: 0 };
  for (const [side, sign] of [['L', -1], ['R', 1]]) {
    p['leg' + side] = mk(pelvis, 0, 0, sign * DIM.hipZ);
    p['knee' + side] = mk(p['leg' + side], 0, -DIM.thigh, 0);
    p['foot' + side] = mk(p['knee' + side], 0, -DIM.shank, 0);
  }
  root.rotation.y = -heading;
  return p;
}
function prepare(p) { p.root.position.set(p.x, 0, p.z); p.body.position.set(0, 0, 0); }
let maxPlantError = 0;
for (const heading of [0, .7, Math.PI, -Math.PI / 2]) for (const scale of [.9, 1, 1.15]) {
  const p = figure(scale, heading), feet = createFootwork(), positions = [];
  // 支持期間の同じ足を、体が移動しても同じ世界座標へ置けること。
  for (let n = 0; n < 10; n++) {
    const d = n * .015;
    p.x = d * Math.cos(heading); p.z = d * Math.sin(heading); p.ph = d / strideLength(3) * TAU;
    prepare(p); feet.update(p, { vx: 3 * Math.cos(heading), vz: 3 * Math.sin(heading), speed: 3, time: n / 200 });
    const f = p.footDebug[0]; assert.equal(f.planted, true);
    maxPlantError = Math.max(maxPlantError, f.error);
    positions.push([f.x, f.y, f.z]);
  }
  for (const xyz of positions) assert.ok(Math.hypot(...xyz.map((v, k) => v - positions[0][k])) < .001);
}
assert.ok(maxPlantError < .001, `接地誤差 ${maxPlantError}`);
{
  const p = figure(), feet = createFootwork();
  for (let n = 0; n < 100; n++) {
    p.x = n * .01; prepare(p); feet.update(p, { vx: .2, vz: 0, speed: .2, time: n * .05 });
    assert.ok(p.footDebug.every(f => !f.limited), '停止判定の小さな移動でも脚を伸ばし過ぎない');
  }
}

// 接触の瞬間は靴のつま先がボールの手前の表面へ届く（左右・向き・体格）。
let maxContactError = 0;
for (const right of [false, true]) for (const heading of [0, .8, Math.PI]) for (const scale of [.9, 1.1]) {
  const p = figure(scale, heading), feet = createFootwork(), radius = .198;
  const dx = Math.cos(heading), dz = Math.sin(heading), lateral = right ? .13 : -.13;
  const bx = dx * .45 - dz * lateral, bz = dz * .45 + dx * lateral;
  p.strike = { time: 1, bx, bz, bh: 0, right, dx, dz };
  prepare(p); feet.update(p, { vx: 0, vz: 0, speed: 0, time: 1, radius });
  const foot = right ? p.footR : p.footL, toe = new T.Vector3(.15, -.045, 0);
  foot.localToWorld(toe);
  const d = Math.hypot(bx, bz), expected = [bx - bx / d * (radius + .01), radius, bz - bz / d * (radius + .01)];
  const error = Math.hypot(toe.x - expected[0], toe.y - expected[1], toe.z - expected[2]);
  maxContactError = Math.max(error, maxContactError); assert.ok(error < .005, `接触誤差 ${error}`);
  const before = p.footDebug.map(f => [f.x, f.y, f.z]); prepare(p); feet.update(p, { vx: 0, vz: 0, speed: 0, time: 1, radius });
  for (const [i, f] of p.footDebug.entries()) assert.ok(Math.hypot(f.x - before[i][0], f.y - before[i][1], f.z - before[i][2]) < 1e-10); // 同時刻の再描画で動かない
}
assert.equal(strikePose({ time: 1 }, 1).weight, 1);
assert.equal(strikePose({ time: 1 }, 2), null);
// 走りながらの接触でも、軸足を長く固定して届かなくしない。
for (const speed of [3, 6, 8]) {
  const p = figure(), feet = createFootwork(), positions = [];
  p.strike = { time: 1, bx: .45, bz: .13, bh: 0, right: true, dx: 1, dz: 0 };
  const window = Math.min(.05, .27 / speed);
  for (let n = 0; n <= 10; n++) {
    const time = 1 - window + window * 2 * n / 10;
    p.x = (time - 1) * speed; p.ph = time * speed / strideLength(speed) * TAU;
    prepare(p); feet.update(p, { vx: speed, vz: 0, speed, time });
    const f = p.footDebug[0]; assert.ok(f.planted && !f.limited);
    positions.push([f.x, f.y, f.z]);
  }
  for (const xyz of positions) assert.ok(Math.hypot(...xyz.map((v, k) => v - positions[0][k])) < .001);
}
for (const target of [[100, -1, 2], [0, 0, 0], [.3, -.6, -.2]]) {
  const a = legAngles(...target, DIM.thigh, DIM.shank);
  assert.ok([a.hip, a.side, a.knee].every(Number.isFinite));
}
console.log(`OK 描画時刻・間引き補間・接地（最大${maxPlantError.toFixed(6)}m）・キック接触（最大${maxContactError.toFixed(6)}m）`);
