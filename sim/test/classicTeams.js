import assert from 'node:assert/strict';
import { CLASSIC_TEAM_ALLOW } from './classicTeamsAllow.js';
import { formationShape } from '../../data/shape.js';
import { region } from '../zoneLayout.js';
import { CLASSIC_TEAM_NAMES as names, CLASSIC_TEAM_TACTICS as entries } from '../../data/classicTeams.js';
import { previewClassicTactic } from '../tacticsLibrary.js';
import { newGame } from '../state.js';
import { baseSetup, saveBaseSetup } from '../friendly.js';
import { serialize as schoolSerialize, deserialize as schoolDeserialize } from '../save.js';
import { newPro, setSetup } from '../pro/state.js';
import { serialize as proSerialize, deserialize as proDeserialize } from '../pro/save.js';
import { newNational, setSquad, squadPool, pack, unpack } from '../national/save.js';
import { autoCall } from '../national/squad.js';
import { beginCycle } from '../national/cycle.js';
import { baseTactics, saveTactics } from '../national/tactics.js';
import { ntView } from '../../ui/nationalPlay.js';

assert.equal(entries.length, 45); assert.equal(Object.keys(names).length, 45);
assert.equal(new Set(entries.map(e => e.id)).size, 45);
assert.deepEqual(new Set(entries.map(e => e.id)), new Set(Object.keys(names)));
// 左右の対は原則対称。資料に根拠がある枠は例外として扱う。
const extras = entries.filter(e => e.id.startsWith('classic-extra-'));
assert.equal(extras.length, 12);
for (const entry of extras) {
  const shape = entry.shape ?? formationShape(entry.formation), allow = CLASSIC_TEAM_ALLOW[entry.id];
  assert.ok(allow && names[entry.id].sources.length);
  for (const side of ['att','def']) for (const phase of entry.zones[side]) {
    for (let i = 1; i < 11; i++) for (let j = i + 1; j < 11; j++) {
      const [di,li] = shape[i], [dj,lj] = shape[j];
      if (di !== dj || li === 0 || Math.abs(li + lj) > .001 || Object.hasOwn(allow, i) || Object.hasOwn(allow, j)) continue;
      const a = region(phase[i-1]), b = region(phase[j-1]);
      const delta = Math.hypot((a.r-b.r)*17.5, (a.l+b.l-4)*13.6);
      assert.ok(delta <= 7, `${entry.id} 局面の左右差 ${i}/${j}: ${delta}`);
    }
  }
}
const porto = extras.find(e => e.id === 'classic-extra-porto-2004');
const verdy = extras.find(e => e.id === 'classic-extra-verdy-1993');
assert.notDeepEqual(porto.zones, verdy.zones);
assert.notDeepEqual(porto.tactics, verdy.tactics);
assert.equal(names[verdy.id].confidence, '低');
const school = newGame(456), pro = newPro(457, { clubName: '検証FC' });
const national0 = newNational(458, {mode:'history'}), ids = autoCall(national0.pool, 'friendly');
const national = beginCycle(setSquad(national0, ids)), selected = new Set(ids);
const view = ntView(national, squadPool(national).filter(p => selected.has(p.id)));
const bases = { school: baseSetup(school), national: baseTactics(view), pro: pro.setup };
for (const entry of entries) for (const mode of Object.keys(bases)) {
  const base = bases[mode], before = structuredClone(base);
  const applied = previewClassicTactic(entry, mode, base).setup;
  assert.deepEqual(base, before); assert.deepEqual(applied.zones, entry.zones, entry.id);
  assert.deepEqual(applied.roles ?? {}, entry.roles ?? {}, entry.id);
  for (const [key,value] of Object.entries(entry.tactics)) assert.equal(applied.tactics[key],value,entry.id);
  let restored;
  if (mode === 'school') restored = baseSetup(schoolDeserialize(schoolSerialize(saveBaseSetup(school, applied))));
  if (mode === 'national') {
    const saved = unpack(pack({ ...national, tactics: saveTactics(view, applied) }));
    restored = baseTactics(ntView(saved, squadPool(saved).filter(p => selected.has(p.id))));
  }
  if (mode === 'pro') restored = proDeserialize(proSerialize(setSetup(pro, applied))).setup;
  assert.deepEqual(restored.zones, entry.zones, `${mode} ${entry.id} zones`);
  assert.deepEqual(restored.roles ?? {}, entry.roles ?? {}, `${mode} ${entry.id} roles`);
  for (const [key,value] of Object.entries(entry.tactics)) assert.equal(restored.tactics[key],value,`${mode} ${entry.id} ${key}`);
  assert.deepEqual(restored.shape, entry.shape, `${mode} ${entry.id} shape`);
  if (entry.instrBySlot) {
    assert.deepEqual(applied.instr, base.instr);
    const withInstr = previewClassicTactic(entry, mode, base, true).setup;
    const selection = base.selection ?? base.starters;
    for (const [slot, instr] of Object.entries(entry.instrBySlot)) for (const [k,v] of Object.entries(instr)) assert.equal(withInstr.instr[selection[slot]][k],v);
    let restoredInstr;
    if (mode === 'school') restoredInstr = baseSetup(schoolDeserialize(schoolSerialize(saveBaseSetup(school, withInstr)))).instr;
    if (mode === 'national') { const saved = unpack(pack({ ...national, tactics: saveTactics(view, withInstr) })); restoredInstr = baseTactics(ntView(saved, squadPool(saved).filter(p => selected.has(p.id)))).instr; }
    if (mode === 'pro') restoredInstr = proDeserialize(proSerialize(setSetup(pro, withInstr))).setup.instr;
    assert.deepEqual(restoredInstr, withInstr.instr, `${mode} ${entry.id} instr`);
  }
}
console.log('OK 名チーム45件×3モード: 適用・保存復元・個人指示の選択');
