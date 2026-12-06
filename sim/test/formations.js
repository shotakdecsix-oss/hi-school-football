import assert from 'node:assert/strict';
import { newGame, SCHEMA_VERSION } from '../state.js';
import { createSeason } from '../competitions.js';
import { ownPlayers } from '../players.js';
import { FORMATIONS } from '../../data/formations.js';
import { ZONES } from '../../data/zones.js';
import { slotPositions, baseSetup, prepareFriendly, automaticLineup, saveBaseSetup } from '../friendly.js';
import { createMatch, stepMatch } from '../../engine/match.js';
import { buildZones, zonesMinus } from '../../engine/zones.js';
import { checkState } from '../check.js';
import { famOf, initialFormationFamiliarity } from '../cohesion.js';
import { deserialize, serialize } from '../save.js';
// 陣形は11種類（既存4＋4-4-1-1・4-1-4-1・4-3-1-2・3-4-3・3-4-2-1・5-3-2・5-4-1）。配置・位置・自動選出・保存・試合入力・退場時の領域が全部通る
const NEW = ['4-4-1-1', '4-1-4-1', '4-3-1-2', '3-4-3', '3-4-2-1', '5-3-2', '5-4-1'];
assert.equal(Object.keys(FORMATIONS).length, 11); for (const f of NEW) assert.ok(FORMATIONS[f] && ZONES[f], f);
const s = createSeason(newGame(4, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' }));
for (const f of Object.keys(FORMATIONS)) {
  const form = FORMATIONS[f], pos = slotPositions(f);
  assert.equal(form.length, 11); assert.equal(pos.length, 11); assert.equal(pos[0], 'GK');
  const back = Number(f[0]); // 後ろの人数が陣形名と合う
  assert.equal(pos.filter(p => ['CB', 'LB', 'RB'].includes(p)).length, back, `${f} 最終ライン`);
  assert.ok(pos.filter(p => p === 'FW').length >= 1, `${f} FW`);
  const sel = automaticLineup(s, f); assert.equal(new Set(sel).size, sel.length); assert.equal(sel.length, 18);
  const setup = { ...baseSetup(s), formation: f, selection: sel, zones: undefined };
  const saved = saveBaseSetup(s, setup); assert.equal(saved.club.tactics[0].shape.def, f); assert.deepEqual(checkState(saved), []);
  const sess = prepareFriendly(s, setup), m = createMatch(sess.input); for (let i = 0; i < 40; i++) stepMatch(m); // 試合入力が通り、エンジンが動く
  const Z = buildZones(f); for (let r = 1; r < 11; r++) assert.ok(zonesMinus(Z, 1 << r), `${f} 退場 ${r}`);
}
console.log('OK 陣形11種（配置・位置・自動選出・保存・試合入力・退場時の領域）');

{
  const fresh = saveBaseSetup(s, { ...baseSetup(s), formation: '4-2-3-1' });
  assert.deepEqual(fresh.club.cohesion.fam, {});
  const setup = baseSetup(fresh);
  const [a, b, c, d] = setup.selection;
  const saved = structuredClone(fresh);
  saved.club.cohesion.fam = {
    '4-2-3-1': { [a]: .7252, [b]: .6 },
    '4-1-4-1': { [b]: .9 },
    '3-4-3': { [a]: 1, [d]: 1 },
  };
  assert.equal(saved.meta.schemaVersion, SCHEMA_VERSION);
  const restored = deserialize(serialize(saved));
  assert.deepEqual(restored.club.cohesion, saved.club.cohesion);
  const change = (state, formation) => saveBaseSetup(state, { ...baseSetup(state), formation });
  const expected = { [a]: .5563, [b]: .6 };
  assert.deepEqual(initialFormationFamiliarity(restored, '4-3-3'), expected);
  const switched = change(restored, '4-3-3');
  assert.deepEqual(switched, change(restored, '4-3-3'));
  assert.deepEqual(restored, saved);
  assert.deepEqual(switched.club.cohesion.fam['4-3-3'], expected);
  assert.equal(famOf(switched, c, '4-3-3'), .5);
  assert.equal(famOf(switched, d, '4-3-3'), .5);
  assert.equal(prepareFriendly(switched, baseSetup(switched)).input.teams[0].players[0].fam, .56);
  assert.deepEqual(checkState(switched), []);
  assert.deepEqual(deserialize(serialize(switched)).club.cohesion, switched.club.cohesion);

  const back = change(switched, '4-2-3-1');
  assert.deepEqual(back.club.cohesion.fam['4-2-3-1'], saved.club.cohesion.fam['4-2-3-1']);
  back.club.cohesion.fam['4-2-3-1'][a] = 1;
  assert.deepEqual(change(back, '4-3-3').club.cohesion.fam['4-3-3'], expected);

  const far = change(restored, '5-3-2');
  assert.deepEqual(far.club.cohesion.fam['5-3-2'], {});
  assert.equal(famOf(far, a, '5-3-2'), .5);
  const farAgain = change(far, '5-4-1');
  farAgain.club.cohesion.fam['5-4-1'][a] = 1;
  assert.deepEqual(change(farAgain, '5-3-2').club.cohesion.fam['5-3-2'], {});
  assert.deepEqual(prepareFriendly(restored, { ...setup, formation: '4-3-3' }).input.teams[0].players.map(p => p.fam), Array(11).fill(.5));
}
console.log('OK 戦術浸透の初回引き継ぎ（決定性・近さ・最高値・再切替・セーブ版21）');
