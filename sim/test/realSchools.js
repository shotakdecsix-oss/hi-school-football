import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { createSeason, seasonCompetitions } from '../competitions.js';
import { KANAGAWA_REAL, profileOfState } from '../seasonProfile.js';
import { REAL_SCHOOLS } from '../../data/real-schools.js';
import { checkState } from '../check.js';
import { advanceDay } from '../advance.js';
import { readReports } from './reportHelpers.js';

assert.equal(new Set(REAL_SCHOOLS.map(r => r[0])).size, REAL_SCHOOLS.length);
let s = createSeason(newGame(7), KANAGAWA_REAL);
assert.deepEqual(checkState(s), []);
assert.equal(profileOfState(s).id, KANAGAWA_REAL.id);
const comps = seasonCompetitions(s);
assert.equal(comps.find(c => c.code === 'interhigh').teams.length, 170);
assert.equal(comps.find(c => c.code === 'rookie').teams.length, 64);
assert.equal(comps.find(c => c.code === 'league').teams.length, 10);
const others = Object.values(s.schools).filter(x => x.id !== s.ownSchool);
assert.equal(others.length, 169);
assert.ok(others.every(x => REAL_SCHOOLS.some(r => r[0] === x.name)), '他校はすべて実在校名');
assert.equal(others.find(x => x.name === '桐光学園高校').power, 9.5);
// 1年（翌年度へ）通しで進めても壊れない・同じ構成で翌年度の大会が作られる
for (let i = 0; i < 380; i++) s = advanceDay(readReports(s)).state;
assert.deepEqual(checkState(s), []);
assert.equal(profileOfState(s).id, KANAGAWA_REAL.id);
assert.equal(Object.values(s.schools).filter(x => x.id !== s.ownSchool && !x.nationalGuest).length, 169);
assert.ok(seasonCompetitions(s).some(c => c.code === 'interhigh' && c.teams.length === 170));
console.log('OK realSchools');
