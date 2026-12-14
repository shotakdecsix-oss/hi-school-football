import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { prepareFriendly, baseSetup, completeFriendly } from '../friendly.js';
import { MatchSession } from '../matchSession.js';
import { validMatchStats, expandStats } from '../matchStats.js';
import { checkState } from '../check.js';
import { createStore } from '../store.js';
import { fakeIdb } from './fakeIdb.js';

const initial = newGame(842);
const prepared = prepareFriendly(initial, baseSetup(initial));
const match = new MatchSession(prepared.input);
match.advance(Infinity);
const result = match.result();
const current = completeFriendly(initial, prepared, result);
const currentStats = current.matches[prepared.id].own.stats;
assert.equal(currentStats.keys.length, 35);
assert.deepEqual(currentStats.keys.slice(-2), ['bc', 'bcW']);

// 現行の試合から、旧形式で保存された試合記録の形を作る。旧版として再生はしない。
const legacy = structuredClone(current);
const legacyOwn = legacy.matches[prepared.id].own;
legacyOwn.engine = 63;
const legacyStats = legacyOwn.stats;
legacyStats.keys = legacyStats.keys.slice(0, 33);
for (const team of legacyStats.teams) {
  delete team.s.bc;
  delete team.s.bcW;
  for (const player of team.p) player.v = player.v.slice(0, 33);
}
const expanded = expandStats(legacyStats);
const expandedCurrent = expandStats(currentStats);
assert.deepEqual(expanded.poss, expandedCurrent.poss);
for (const [i, team] of expanded.teams.entries()) {
  assert.equal(team.stats.bc, undefined);
  assert.equal(team.stats.bcW, undefined);
  assert.equal(team.stats.dist, expandedCurrent.teams[i].stats.dist);
  const player = team.players[0];
  assert.equal(player.bc, undefined);
  assert.equal(player.bcW, undefined);
  assert.equal(player.dist, expandedCurrent.teams[i].players[0].dist);
  assert.deepEqual(player.heat, expandedCurrent.teams[i].players[0].heat);
}

const store = createStore(fakeIdb());
for (const [slot, state] of [['manual1', legacy], ['manual2', current]]) {
  assert.deepEqual(checkState(state), []);
  await store.save(state, slot);
  const loaded = (await store.peek(slot)).state;
  assert.deepEqual(loaded.matches[prepared.id].own, state.matches[prepared.id].own);
  assert.equal(loaded.matches[prepared.id].own.check, result.check, '保存・読み込みでチェック値が一致');
}

for (const stats of [legacyStats, currentStats]) {
  assert.ok(validMatchStats(stats, prepared.input));
  const rejects = change => {
    const invalid = structuredClone(stats);
    change(invalid, invalid.teams[0], invalid.teams[0].p[0]);
    assert.equal(validMatchStats(invalid, prepared.input), false);
  };
  rejects(c => c.keys.pop());
  rejects(c => c.keys.push('unknown'));
  rejects(c => { c.keys[0] = c.keys[1]; });
  rejects(c => { [c.keys[0], c.keys[1]] = [c.keys[1], c.keys[0]]; });
  rejects(c => { c.keys[0] = 1; });
  rejects(c => { delete c.keys[0]; });
  rejects((_, t, p) => p.v.pop());
  rejects((_, t, p) => p.v.push(0));
  rejects((_, t, p) => { delete p.v[0]; });
  rejects((_, t, p) => { p.v[0] = '1'; });
  rejects((_, t, p) => { p.v[0] = Infinity; });
  rejects((_, t) => { t.heat.mx = -1; });
  rejects((_, t) => { t.p = Array(27).fill(t.p[0]); });
  rejects((_, t, p) => { p.id = 'unknown'; });
}
console.log('OK 試合統計の旧33項目・現行35項目の互換、保存と読込、チェック値、不正データの拒否');
