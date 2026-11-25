// 役割別の適性: 枠の役割を変えると、候補の並び・絞り込み・適性の表示がその役割の適性で決まる
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { baseSetup, slotAptitude, slotPositions } from '../friendly.js';
import { ownPlayers, isActivePlayer } from '../players.js';
import { roleAptitude, STD_ROLES, roleOptions } from '../../data/roles.js';
import { FORMATIONS } from '../../data/formations.js';

const state = newGame(20261125), f = baseSetup(state).formation, std = STD_ROLES[f], pos = slotPositions(f);
const roster = ownPlayers(state).filter(isActivePlayer);
// 標準の役割のままなら従来の位置の適性（並びは従来と同じ）
for (let s = 0; s <= 10; s++) for (const p of roster) {
  assert.equal(slotAptitude(f, s, undefined, p), p.play.pos[pos[s]] || 0);
  if (s) assert.equal(slotAptitude(f, s, { [s]: std[s - 1] }, p), p.play.pos[pos[s]] || 0);
}
// CM の枠を AM に変えると、並びは AM の適性順（CM の適性順とは別）
const slot = std.findIndex((r, i) => r === 'CM' && roleOptions(f, i + 1).includes('AM')) + 1;
assert.ok(slot > 0, 'CM の枠がある陣形');
const order = (roles) => roster.slice().sort((a, b) => slotAptitude(f, slot, roles, b) - slotAptitude(f, slot, roles, a) || (a.id < b.id ? -1 : 1)).map(p => p.id);
const apt = (roles, p) => slotAptitude(f, slot, roles, p);
// 試験用に適性を作る: 1人は CM が高く AM が低い、もう1人は逆
const [x, y] = roster; x.play.pos.CM = 20; x.play.pos.AM = 2; y.play.pos.CM = 3; y.play.pos.AM = 19;
const cm = order(undefined), am = order({ [slot]: 'AM' });
assert.ok(cm.indexOf(x.id) < cm.indexOf(y.id), '標準（CM）は x が先');
assert.ok(am.indexOf(y.id) < am.indexOf(x.id), 'AM に変えると y が先');
assert.equal(apt({ [slot]: 'AM' }, y), 19); assert.equal(apt({ [slot]: 'AM' }, x), 2);
// 絞り込み（15以上）: AM なら y が候補に出て x は出ない
assert.ok(apt({ [slot]: 'AM' }, y) >= 15 && apt({ [slot]: 'AM' }, x) < 15);
assert.ok(apt(undefined, x) >= 15 && apt(undefined, y) < 15);
// サイド系は枠の左右で選ぶ
const sideSlot = std.findIndex(r => ['SB', 'WB', 'SMF', 'WG'].includes(r)) + 1, lat = FORMATIONS[f][sideSlot][1];
assert.equal(slotAptitude(f, sideSlot, { [sideSlot]: 'WG' }, x), roleAptitude('WG', x.play.pos, lat));
// GK・CB は固定で変化なし
assert.equal(slotAptitude(f, 0, { 0: 'CM' }, x), x.play.pos.GK || 0);
console.log('OK roleApt（役割別の適性順）');
