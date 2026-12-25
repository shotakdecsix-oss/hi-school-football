import assert from 'node:assert/strict';
import { NATION_SQUADS } from '../../data/nationSquads.js';
import { createTeammates } from '../success/club.js';
import { nationOpponent } from '../national/opponent.js';

const gen = createTeammates(1, 'x代表', 130, null, { season: 1, day: 0 });
for (const [id, rows] of Object.entries(NATION_SQUADS)) {
  const a = nationOpponent(1, 1, id, gen);
  assert.equal(a.length, rows.length);
  assert.equal(new Set(a.map((p) => p.id)).size, rows.length);
  rows.forEach((r, i) => assert.deepEqual(a[i].play.ab, r[3]));
}
assert.equal(nationOpponent(1, 1, 'ita', gen), null);
console.log('OK 対戦国の実在メンバー: 全国の能力が相手に使われる');
