// 層3 L3-2（docs/design/zones-layer3.md）: 自由な配置の局面の立ち位置（表 zones）の保存（SCHEMA 28）・古いセーブ・試合の入力・
// 「役割らしく」（shapeRoleZones）・配置を動かしたら動かした選手の行だけ位置から自動。状態を直接作る。特定のシードの出来事に頼らない。
import assert from 'node:assert/strict';
import { newGame, SCHEMA_VERSION } from '../state.js';
import { pack, unpack, serialize, deserialize } from '../save.js';
import { checkState } from '../check.js';
import { baseSetup, saveBaseSetup, prepareFriendly, validateSetup, validMatchInput, roleLikeZones, movedShapeZones, autoShapeZones } from '../friendly.js';
import { MatchSession } from '../matchSession.js';
import { shapeZones, nearestFormation } from '../../data/shape.js';
import { shapeSlots } from '../../data/roles.js';

assert.equal(SCHEMA_VERSION, 28);
const state = newGame(4242), setup0 = baseSetup(state);
const shape = [[0.03, 0], [0.18, -0.3], [0.18, 0.3], [0.34, -0.6], [0.34, 0], [0.34, 0.6], [0.48, -0.35], [0.48, 0.35], [0.62, -0.6], [0.62, 0.6], [0.77, 0]];
const near = nearestFormation(shape).name, S = shapeSlots(shape), auto = shapeZones(shape);
const side = S.findIndex((x, s) => s > 0 && x.kind === 'side' && x.opts.includes('WG') && x.std !== 'WG');
assert.ok(side > 0, 'WG を選べるサイドの選手');
const roles = { [side]: 'WG' };
const rowsOf = (z, s) => ['att', 'def'].flatMap(k => z[k].map(q => q[s - 1]));

// 1. 役割らしく: 選んだ選手の行だけ、位置から自動の行を役割の差だけずらす。何度押しても同じ。他の行は変えない
const one = roleLikeZones(shape, undefined, roles, [side]);
assert.ok(one, 'WG は表に出る差');
assert.notDeepEqual(rowsOf(one, side), rowsOf(auto, side));
for (let s = 1; s <= 10; s++) if (s !== side) assert.deepEqual(rowsOf(one, s), rowsOf(auto, s));
assert.deepEqual(roleLikeZones(shape, one, roles, [side]), one, '何度押しても同じ');
const hand = structuredClone(one); hand.att[0][0] = '0a'; // 手で直した別の選手の行
assert.equal(roleLikeZones(shape, hand, roles, [side]).att[0][0], '0a', '他の選手の手直しを消さない');
assert.deepEqual(roleLikeZones(shape, undefined, roles), one, '全員を役割らしく（標準の選手は位置から自動）');
assert.equal(roleLikeZones(shape, undefined, undefined), undefined, '全員標準なら表は持たない');
assert.equal(autoShapeZones(shape, one, [side]), undefined, '1人を位置から自動に戻すと自動と同じ表＝持たない');

// 2. 配置を動かしたとき: 動かした選手の行だけ位置から自動。表が無ければ無いまま
const moved = shape.map(p => p.slice()); moved[side] = [0.48, moved[side][1]];
const mz = movedShapeZones(hand, shape, moved), auto2 = shapeZones(moved);
assert.deepEqual(rowsOf(mz, side), rowsOf(auto2, side));
assert.equal(mz.att[0][0], '0a', '動かしていない選手の手直しは残る');
assert.equal(movedShapeZones(undefined, shape, moved), undefined);
assert.deepEqual(movedShapeZones(hand, shape, shape), hand, '動かしていなければそのまま');

// 3. 保存: 配置のときも tactic.zones（番号は配置の順番）。保存→読み込みで同じ
const setup = { ...setup0, formation: near, shape, roles, zones: hand };
validateSetup(state, setup);
const saved = saveBaseSetup(state, setup), tactic = saved.club.tactics[0];
assert.deepEqual(tactic.zones, hand); assert.deepEqual(tactic.shape.pos, shape);
assert.deepEqual(checkState(saved), []);
const restored = deserialize(serialize(saved));
assert.deepEqual(restored, saved);
assert.deepEqual(baseSetup(restored).zones, hand, '読み込んだ配置に表が戻る');
assert.equal(saveBaseSetup(state, { ...setup, zones: undefined }).club.tactics[0].zones, undefined, '自動なら持たない');

// 4. 試合の入力: teams[0].zones に表。退場時の表は入れない。エンジンが受け付ける
const session = prepareFriendly(restored, baseSetup(restored)), home = session.input.teams[0];
assert.deepEqual(home.zones, hand); assert.deepEqual(home.shape, shape); assert.equal(home.zones10, undefined);
assert.ok(validMatchInput(session.input));
new MatchSession(session.input).advance(600); // エンジンが配置＋表の入力で動く

// 5. 古いセーブ（版27・配置あり・表なし）は読める。移行で書き換えるものは無い
{
  const st = saveBaseSetup(state, { ...setup, zones: undefined });
  const d = pack(st); d.schemaVersion = d.meta.schemaVersion = 27;
  if (d.world.club.training.ratingModel === SCHEMA_VERSION) d.world.club.training.ratingModel = 27;
  const m = unpack(JSON.parse(JSON.stringify(d)));
  assert.equal(m.meta.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(m, st, '版27から移行した状態は、同じ内容の現行版の状態と一致');
  assert.equal(baseSetup(m).zones, undefined); assert.deepEqual(baseSetup(m).shape, shape); assert.deepEqual(checkState(m), []);
}
console.log('OK 層3 L3-2（配置の表の保存 SCHEMA 28・古いセーブ・入力・役割らしく・動かした選手だけ自動）');
