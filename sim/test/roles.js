// 役割の選択 S5a: setup.roles の検証・保存・試合入力・旧セーブの読込・役割を入れた試合が最後まで動く
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { prepareFriendly, baseSetup, saveBaseSetup, validateSetup, validMatchInput } from '../friendly.js';
import { MatchSession } from '../matchSession.js';
import { STD_ROLES, roleOptions } from '../../data/roles.js';

const state = newGame(20261125), setup = baseSetup(state), f = setup.formation;
const std = STD_ROLES[f];
assert.equal(setup.roles, undefined, '役割なしの旧セーブは標準');
const sideSlot = std.findIndex(r => ['SB', 'WB', 'SMF', 'WG'].includes(r)) + 1;
const cbSlot = std.indexOf('CB') + 1;
const wg = roleOptions(f, sideSlot).find(r => r === 'WG' && r !== std[sideSlot - 1]) || roleOptions(f, sideSlot).find(r => r !== std[sideSlot - 1]);
// 検証: 固定枠(CB)・選べない役割・未知の役割・不正な形は拒否
for (const bad of [{ [cbSlot]: 'CM' }, { [sideSlot]: 'GK' }, { [sideSlot]: 'XX' }, { 11: 'CM' }, [], 'WG'])
  assert.throws(() => validateSetup(state, { ...setup, roles: bad }), /役割/, JSON.stringify(bad));
// 標準の役割だけなら保存しない（空）
const same = saveBaseSetup(state, { ...setup, roles: { [sideSlot]: std[sideSlot - 1] } });
assert.deepEqual(same.club.tactics[0].roles, {});
// 保存→読み込み。ベースは保存どおり、当日だけ変えた役割は保存に入らない
const withRole = saveBaseSetup(state, { ...setup, roles: { [sideSlot]: wg } });
assert.deepEqual(withRole.club.tactics[0].roles, { [sideSlot]: wg });
const loaded = baseSetup(withRole);
assert.deepEqual(loaded.roles, { [sideSlot]: wg });
const day = { ...loaded, roles: undefined };                    // 当日の変更（標準へ戻した）
const inputDay = prepareFriendly(withRole, day).input;
assert.equal(inputDay.teams[0].roles, undefined, '当日の変更は試合入力にだけ');
assert.deepEqual(baseSetup(withRole).roles, { [sideSlot]: wg }, 'ベースは変わらない');
// 試合入力: 自校だけ roles。相手は標準
const input = prepareFriendly(withRole, loaded).input;
assert.deepEqual(input.teams[0].roles, { [sideSlot]: wg });
assert.equal(input.teams[1].roles, undefined);
assert.ok(validMatchInput(input));
assert.ok(!validMatchInput({ ...input, teams: [{ ...input.teams[0], roles: { [cbSlot]: 'CM' } }, input.teams[1]] }), '不正な roles の記録は読み込まない');
// 陣形が合わない保存済みの役割は捨てる（旧セーブ・取りこぼし）
const odd = structuredClone(withRole); odd.club.tactics[0].shape = { atk: '5-4-1', def: '5-4-1' }; odd.club.tactics[0].roles = { 2: 'CM' };
assert.equal(baseSetup(odd).roles, undefined);
// 役割を入れた試合が最後まで動き、再生も同じ
const a = new MatchSession(input); a.advance(Infinity);
const b = new MatchSession(structuredClone(input)); b.advance(Infinity);
assert.ok(a.view().finished);
assert.deepEqual(a.view().events, b.view().events, '同じ入力は同じ試合');
console.log('OK roles（役割の選択 S5a）');
