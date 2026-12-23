import assert from 'node:assert/strict';
import { newNational, pack, unpack, setSquad } from '../national/save.js';
import { autoCall } from '../national/squad.js';
import { seriesForm } from '../national/form.js';
import { beginCycle, callKey, confirmCall, formContext, rosterIds, seriesPlayers } from '../national/cycle.js';
import { squadPool } from '../national/save.js';
import { baseTactics, saveTactics, teamInput } from '../national/tactics.js';
import { prepareCycleMatch, ntView } from '../../ui/nationalPlay.js';
import { matchAbilities } from '../success/matchInput.js';
import { slotPositions, automaticLineup, BENCH_NATIONAL } from '../friendly.js';

const initial = newNational(7291, { mode: 'history' });
const ids = autoCall(initial.pool, 'friendly', formContext(initial));
const state = beginCycle(setSquad(initial, ids));
const candidates = squadPool(state), selected = new Set(ids);
const forms = (s) => seriesPlayers(s, candidates).map((p) => p.play.cond.form);
assert.ok(forms(state).every((f) => f >= -2 && f <= 2));
assert.ok(new Set(forms(state)).size > 1);
assert.deepEqual(forms(unpack(pack(state))), forms(state));
assert.deepEqual(autoCall(state.pool, 'friendly', formContext(unpack(pack(state)))), ids);
const next = { ...state, cycle: { no: 1, step: 1 } };
assert.notDeepEqual(forms(next), forms(state));
assert.ok(candidates.some((p) => seriesForm(7291, callKey(state), p.id) !== seriesForm(7291, callKey(next), p.id)));
assert.ok(candidates.every((p) => p.play.cond.form === 0));
const recalled = confirmCall(state, ids);
assert.deepEqual(rosterIds(recalled), ids);
assert.deepEqual(forms(recalled), forms(state));
assert.ok(candidates.some((p) => !selected.has(p.id) && seriesForm(state.seed, callKey(state), p.id) !== 0));

const plain = prepareCycleMatch(state), own = new Map(seriesPlayers(state, candidates).map((p) => [p.id, p]));
const team = plain.input.teams[0], positions = slotPositions(team.formation);
for (const [i, p] of team.players.entries()) assert.deepEqual(p.ab, matchAbilities(own.get(p.id), positions[i]));
for (const p of team.bench) assert.deepEqual(p.ab, matchAbilities(own.get(p.id), own.get(p.id).play.mainPosition));
const view = ntView(state, candidates.filter((p) => selected.has(p.id)));
const setup = baseTactics(view);
// 戦術の「自動選出」は、第3GKを含めて控え15人を埋める（SHO 2026-12-23）
{
  const gks = Object.values(view.persons).filter((p) => p.play.pos.GK === 20);
  assert.ok(gks.length >= 3);
  for (const [mode, benchPos] of [['base'], ['form'], ['experience'], ['base', ['GK', 'CB', null, null, null, null, null]]]) {
    const sel = automaticLineup(view, '4-4-2', () => true, mode, benchPos);
    assert.equal(sel.length, 11 + BENCH_NATIONAL);
    assert.equal(new Set(sel).size, sel.length);
    for (const g of gks) assert.ok(sel.includes(g.id));
  }
}
const configured = unpack(pack({ ...state, tactics: saveTactics(view, setup) }));
const actual = prepareCycleMatch(configured).input.teams[0];
assert.deepEqual(actual, teamInput(view, setup).team);
assert.deepEqual(prepareCycleMatch(state, undefined, setup).input.teams[0], actual);
assert.deepEqual(actual.players.map((p) => p.id), team.players.map((p) => p.id));
assert.deepEqual(actual.players.map((p) => p.ab), team.players.map((p) => p.ab));
const manual = { ...setup, selection: [...setup.selection] };
[manual.selection[8], manual.selection[9]] = [manual.selection[9], manual.selection[8]];
const savedManual = unpack(pack({ ...state, tactics: saveTactics(view, manual) }));
const later = { ...savedManual, cycle: { no: 1, step: 1 } };
assert.deepEqual(rosterIds(later), ids);
assert.deepEqual(prepareCycleMatch(later).input.teams[0].players.map((p) => p.id), manual.selection.slice(0, 11));
console.log('OK 日本代表のシリーズ調子・保存再読込・戦術あり／なし');
