// サクセスの手応えの表示（ui/successFeel.js の weekFeel）。表示用の計算が状態を変えないこと・進みが出ること。エンジンは回さない。
import assert from 'node:assert/strict';
import { newSuccess, joinClub, setCampFocus, setTraining, advanceCamp } from '../success/state.js';
import { weekFeel, remain } from '../../ui/successFeel.js';
import { AB } from '../../engine/abil.js';

let s = newSuccess(3); s = joinClub(s, s.offers[0].id); s = setCampFocus(s, 'tech'); s = setTraining(s, { scene: 'cut_in' });
const out = advanceCamp(s), keep = JSON.stringify([s.hero, out.state.hero]);
const feel = weekFeel(s.hero, out.state.hero, out.week.gains, out.state.clock.day, s.seed, 'cut_in');
assert.equal(JSON.stringify([s.hero, out.state.hero]), keep);
assert.ok(feel.rows.length > 0 && feel.rows.every((r) => r.moved > 0 && r.to >= 0 && r.to < 1 && r.from <= r.to));
assert.deepEqual(feel.traits, [{ id: 'cut_in', from: 0, to: 0 }]); // 10刻み。練習した特性は進まなくても出す
// 整数の段をまたいだら step
const before = structuredClone(s.hero), after = structuredClone(out.state.hero);
before.play.ab[AB.DRI] = 119; before.bank[AB.DRI] = 900000; after.bank[AB.DRI] = 100000;
const up = weekFeel(before, after, [[AB.DRI, 119, 120]], out.state.clock.day).rows.find((r) => r.k === AB.DRI);
assert.deepEqual([up.step, up.from, up.to, up.value], [true, 0, 0.1, 120]);
assert.deepEqual([remain(0), remain(0.8), remain(0.999999)], [100, 20, 1]);
console.log('OK successFeel: 週の手応えの計算（状態を変えない・段の判定）');
