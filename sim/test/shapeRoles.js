// 配置と役割 B-4（B2′。docs/design/shape-roles.md）: 自由な配置の役割の保存（tactic.shape.roles・SCHEMA 27）・古いセーブ・試合の入力・適性・
// 試合中の役割の変更（退場後の10人配置）・入れ替え。状態を直接作る（退場は seedWhere で探す。特定のシードに頼らない）。
import assert from 'node:assert/strict';
import { newGame, SCHEMA_VERSION } from '../state.js';
import { pack, unpack, serialize, deserialize } from '../save.js';
import { checkState } from '../check.js';
import { baseSetup, saveBaseSetup, prepareFriendly, validateSetup, validMatchInput, currentRoles, slotAptitude, aptitudeAtRole, abilityAtRole, stdRoleAt, roleChoicesAt, slotPositions, matchRecord, replayInput } from '../friendly.js';
import { MatchSession, EVENT } from '../matchSession.js';
import { sentOffSlots } from '../matchClock.js';
import { tenZonesTab } from '../../engine/zones.js';
import { shapeZones, nearestFormation, formationShape } from '../../data/shape.js';
import { shapeSlots, roleAptitude, ROLE_CLS } from '../../data/roles.js';
import { NAB } from '../../engine/abil.js';
import { seedWhere } from './seedSearch.js';

assert.equal(SCHEMA_VERSION,30);
const state = newGame(4242), setup0 = baseSetup(state);
// 2-3-2-2-1 風の配置（tools/shapeset.js と同じ）
const shape = [[0.03, 0], [0.18, -0.3], [0.18, 0.3], [0.34, -0.6], [0.34, 0], [0.34, 0.6], [0.48, -0.35], [0.48, 0.35], [0.62, -0.6], [0.62, 0.6], [0.77, 0]];
const near = nearestFormation(shape).name, S = shapeSlots(shape);
const side = S.findIndex((x, s) => s > 0 && x.kind === 'side'), cen = S.findIndex((x, s) => s > 0 && x.kind === 'center'), cb = S.findIndex((x, s) => s > 0 && x.kind === 'fixed');
const roles = { [side]: 'WG', [cen]: 'AM' };

// 1. 標準と選べる役割はエンジンと同じ関数（shapeSlots）。GK・CB は選べない
for (let s = 1; s <= 10; s++) { assert.equal(stdRoleAt(near, s, shape), S[s].std); assert.deepEqual(roleChoicesAt(near, s, shape), S[s].opts); }
assert.deepEqual(roleChoicesAt(near, cb, shape), ['CB']);
assert.deepEqual(roleChoicesAt(near, 0, shape), []);
assert.equal(stdRoleAt('4-4-2', 5), 'SMF', '陣形は従来の STD_ROLES');

// 2. 保存: tactic.shape.roles（変えた番号だけ）。tactic.roles は空。保存→読み込みで戻る
const setup = { ...setup0, formation: near, shape, roles, zones: undefined };
validateSetup(state, setup);
const saved = saveBaseSetup(state, setup);
assert.deepEqual(saved.club.tactics[0].shape, { atk: near, def: near, pos: shape, roles });
assert.deepEqual(saved.club.tactics[0].roles, {});
assert.deepEqual(checkState(saved), []);
const restored = deserialize(serialize(saved));
assert.deepEqual(restored, saved);
assert.deepEqual(baseSetup(restored).roles, roles, '読み込んだ基本戦術に役割が戻る');
// 標準と同じ役割は保存しない・役割なしは shape.roles を持たない
assert.equal(saveBaseSetup(state, { ...setup, roles: { [side]: S[side].std } }).club.tactics[0].shape.roles, undefined);
assert.equal(saveBaseSetup(state, { ...setup, roles: undefined }).club.tactics[0].shape.roles, undefined);
// 選べない役割・CB の変更・範囲外は拒む
for (const bad of [{ [cen]: 'SB' }, { [cb]: 'DM' }, { 11: 'CF' }, { [side]: 'XX' }]) assert.throws(() => validateSetup(state, { ...setup, roles: bad }), /役割/);
// 壊れた保存（選べない役割）は役割だけ捨てる（配置は残る）
{ const b = structuredClone(saved); b.club.tactics[0].shape.roles = { [cen]: 'SB' }; const u = baseSetup(b); assert.deepEqual(u.shape, shape); assert.equal(u.roles, undefined); }

// 3. 古いセーブ（版26）は役割なし＝従来どおり。移行で書き換えるものは無い
{
  const d = pack(state); d.schemaVersion = d.meta.schemaVersion = 26;
  if (d.world.club.training.ratingModel === SCHEMA_VERSION) d.world.club.training.ratingModel = 26;
  const m = unpack(JSON.parse(JSON.stringify(d)));
  assert.equal(m.meta.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(m, state, '版26から移行した状態は、同じ内容の現行版の状態と一致');
  assert.equal(m.club.tactics.every(t => t.shape.roles === undefined), true);
  // 版26の配置付きセーブ（役割なし）も読める
  const d2 = pack(saveBaseSetup(state, { ...setup, roles: undefined })); d2.schemaVersion = d2.meta.schemaVersion = 26;
  if (d2.world.club.training.ratingModel === SCHEMA_VERSION) d2.world.club.training.ratingModel = 26;
  const m2 = unpack(JSON.parse(JSON.stringify(d2)));
  assert.deepEqual(baseSetup(m2).shape, shape); assert.equal(baseSetup(m2).roles, undefined); assert.deepEqual(checkState(m2), []);
}

// 4. 適性: 標準の役割は位置名の適性、変えた役割は roleAptitude（横は配置の位置）
const pl = restored.persons[setup.selection[side]], pos = slotPositions(near, shape);
assert.equal(slotAptitude(near, side, undefined, pl, shape), pl.play.pos[pos[side]] || 0);
assert.equal(slotAptitude(near, side, roles, pl, shape), roleAptitude('WG', pl.play.pos, shape[side][1]));
assert.equal(aptitudeAtRole(pl.play.pos, near, cen, 'AM', shape), roleAptitude('AM', pl.play.pos, shape[cen][1]));

// 5. 試合の入力: teams[0].roles に配置の番号で入る。エンジンのクラスは役割から、持ち場は置いた点
const session = prepareFriendly(restored, baseSetup(restored)), home = session.input.teams[0];
assert.deepEqual(home.shape, shape); assert.deepEqual(home.roles, roles); assert.equal(home.zones10, undefined);
assert.ok(validMatchInput(session.input));
assert.equal(currentRoles(session.input, 0)[side], 'WG'); assert.equal(currentRoles(session.input, 0)[cb], 'CB');
const g = new MatchSession(session.input);
const { ROLE } = await import('../../data/formations.js');
assert.equal(g.match.role[side], ROLE[ROLE_CLS.WG]); assert.equal(g.match.fd[side], shape[side][0]);

// 6. 入れ替え（自由な配置でも役割つきの能力）
{
  const p = home.players[cen], std = stdRoleAt(near, cen, shape);
  assert.deepEqual(abilityAtRole(p, near, cen, std, shape), p.bySlot[cen]);
  assert.equal(abilityAtRole(p, near, cen, 'CF', shape).length, NAB);
}

// 7. 退場後の10人配置で役割を変える（自由な配置）。changes に roles・abs が残り、記録の再生で同じ
{
  const input0 = () => structuredClone(session.input);
  const redOf = seed => { const i = input0(); i.seed = seed; const gg = new MatchSession(i), w = gg.advance(Infinity, { ownRed: true });
    const s = sentOffSlots(w.events, w.frame.t); return w.stopped === EVENT.CARD && s.length === 1 && s[0] >= 1 && w.frame.half !== 5; };
  const seed = seedWhere(100, redOf, { max: 400, label: '自由な配置の自校の外野手の退場' });
  const start = () => { const i = input0(); i.seed = seed; const gg = new MatchSession(i); const w = gg.advance(Infinity, { ownRed: true }); return [gg, sentOffSlots(w.events, w.frame.t)[0]]; };
  let [g3, gone] = start(); const z = tenZonesTab(near, shapeZones(shape), gone) || shapeZones(shape), cur = currentRoles(g3.input, 0);
  const slot = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find(s => s !== gone && roleChoicesAt(near, s, shape).length > 1), role = roleChoicesAt(near, slot, shape).find(r => r !== cur[slot]);
  g3.zones(z, gone, { [slot]: role });
  const ch = g3.input.changes.at(-1);
  assert.equal(ch.roles[slot], role); assert.equal(ch.abs[slot].length, NAB);
  assert.equal(currentRoles(g3.input, 0)[slot], role);
  assert.equal(g3.match.role[slot], ROLE[ROLE_CLS[role]], 'クラスが役割から');
  assert.throws(() => start()[0].zones(z, gone, { [cb === gone ? 2 : cb]: 'CF' }), /選べません|不正/, '選べない役割は拒否');
  g3.advance(Infinity); const res = g3.result(), rec = { own: matchRecord(res) };
  assert.ok(validMatchInput(replayInput(rec)));
  const rp = new MatchSession(replayInput(rec)); rp.advance(Infinity); assert.equal(rp.result().check, res.check, '役割つきの配置変更も記録の再生で同じ');
}
// 8. 陣形の位置そのままの配置は、陣形の標準の役割（3-5-2 の WB など）
assert.equal(stdRoleAt('3-5-2', 4, formationShape('3-5-2')), 'WB');
console.log('OK 配置と役割 B-4（保存 SCHEMA 27・古いセーブ・入力・適性・退場後の役割・再生）');
