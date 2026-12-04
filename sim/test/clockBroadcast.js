// B47: 中継の時計表示（通し・追加時間「45:00 +1:23」・延長は続きから）。ハーフ長はその試合の規定（data/rules.js）。
// frame.pend = その区間の規定の終わりの tick（前の区間の追加時間ぶん後ろへずれる）。
import assert from 'node:assert/strict';
import {RULES} from '../../data/rules.js';
import {matchTimeLabel, matchClockLong} from '../matchClock.js';
const T = (m, s = 0) => (m * 60 + s) * 20, HALF = 4, ET = 7, PK = 8;
for (const name of ['league', 'sensyuken', 'interhigh', 'interhighFinal']) {
  const r = RULES[name], h = r.half, et = r.et, add1 = 2, add2 = 3;
  const f1 = (t, added = add1) => ({half: 1, pend: T(h), added});
  assert.equal(matchTimeLabel(r, [], T(0)), '0:00');
  assert.equal(matchTimeLabel(r, [], T(h - 1, 59), f1(T(h - 1, 59))), `${h - 1}:59`);
  assert.equal(matchTimeLabel(r, [], T(h, 5), f1()), `${h}:00 +0:05`, '前半の追加時間');
  assert.equal(matchTimeLabel(r, [], T(h + 1, 23), f1()), `${h}:00 +1:23`);
  // 後半（前半は add1 分延びた）: h:00 から通し
  const s2 = T(h + add1), ev = [[s2, HALF]], f2 = {half: 2, pend: s2 + T(h), added: add2};
  assert.equal(matchTimeLabel(r, ev, s2 + T(0, 40), f2), `${h}:40`);
  assert.equal(matchTimeLabel(r, ev, s2 + T(h, 30), f2), `${2 * h}:00 +0:30`, '後半の追加時間');
  if (!et) continue;
  // 延長は 2h:00 の続きから
  const s3 = s2 + T(h + add2), ev2 = [...ev, [s3, ET]], f3 = {half: 3, pend: s3 + T(et), added: 0};
  assert.equal(matchTimeLabel(r, ev2, s3 + T(0, 20), f3), `${2 * h}:20`);
  assert.equal(matchTimeLabel(r, ev2, s3 + T(et - 1, 59), f3), `${2 * h + et - 1}:59`);
  const s4 = s3 + T(et), ev3 = [...ev2, [s4, HALF]], f4 = {half: 4, pend: s4 + T(et), added: 0};
  assert.equal(matchTimeLabel(r, ev3, s4 + T(1), f4), `${2 * h + et + 1}:00`, '延長後半は延長前半の終わりから続く');
  assert.equal(matchTimeLabel(r, [...ev3, [s4 + T(et), PK]], s4 + T(et + 1)), 'PK戦');
}
// 40分ハーフの具体値: 80:00 から延長、「40:00 +1:23」
const S = RULES.sensyuken;
assert.equal(matchTimeLabel(S, [], T(41, 23), {half: 1, pend: T(40), added: 2}), '40:00 +1:23');
const s3 = T(40 + 1) + T(40 + 1), e = [[T(41), HALF], [s3, ET]];
assert.equal(matchTimeLabel(S, e, s3 + T(2, 30), {half: 3, pend: s3 + T(10), added: 0}), '82:30');
assert.equal(matchTimeLabel(S, [...e, [s3 + T(10), HALF]], s3 + T(13), {half: 4, pend: s3 + T(20), added: 0}), '93:00');
assert.equal(matchClockLong(S, [], T(40, 30), {half: 1, pend: T(40), added: 2}), '前半 40:00 +0:30（40分ハーフ）');
assert.equal(matchTimeLabel(RULES.interhigh, [], T(35, 7), {half: 1, pend: T(35), added: 1}), '35:00 +0:07');
console.log('clockBroadcast OK');
