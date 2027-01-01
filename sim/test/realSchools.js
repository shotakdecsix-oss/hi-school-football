import assert from 'node:assert/strict';
import { POWER_SHIFT } from '../competitions.js';
import { newGame } from '../state.js';
import { createSeason, seasonCompetitions, dueMatch, resolveOtherMatches, processRetirement } from '../competitions.js';
import { seasonEnded } from '../seasonReview.js';
import { startNextSeason } from '../seasonTransition.js';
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
assert.equal(comps.find(c => c.code === 'interhigh').teams.length, 178);
assert.equal(comps.find(c => c.code === 'rookie').teams.length, 64);
assert.equal(comps.find(c => c.code === 'league').teams.length, 10);
const others = Object.values(s.schools).filter(x => x.id !== s.ownSchool && !x.nationalGuest);
const invitationGuests = Object.values(s.schools).filter(x => x.invitationGuest);
assert.equal(others.length, 177);
assert.equal(invitationGuests.length, 6);
assert.ok(invitationGuests.every(x => x.nationalGuest && x.pref !== 'kanagawa'));
assert.equal(Object.keys(s.schools).length, 184);
assert.ok(others.every(x => REAL_SCHOOLS.some(r => r[0] === x.name)), '他校はすべて実在校名');
assert.equal(others.find(x => x.name === '桐光学園高校').power, +(9.8 - POWER_SHIFT).toFixed(2));
// 1年（翌年度へ）通しで進めても壊れない・同じ構成で翌年度の大会が作られる
for (let i = 0; i < 380; i++) s = advanceDay(readReports(s)).state;
assert.deepEqual(checkState(s), []);
assert.equal(profileOfState(s).id, KANAGAWA_REAL.id);
assert.equal(Object.values(s.schools).filter(x => x.id !== s.ownSchool && !x.nationalGuest).length, 177);
assert.ok(seasonCompetitions(s).some(c => c.code === 'interhigh' && c.teams.length === 178));
console.log('OK realSchools');

// 県リーグの段（K1〜K6）と昇降格
{
  const { hasTiers, tierName } = await import('../leagueTiers.js');
  assert.ok(hasTiers(KANAGAWA_REAL));
  let w = createSeason(newGame(9), KANAGAWA_REAL);
  const sizes = {};
  for (const x of Object.values(w.schools)) if (x.tier !== undefined) { const k = `${x.tier}-${x.block}`; sizes[k] = (sizes[k] || 0) + 1; }
  assert.equal(Object.keys(sizes).length, 18); assert.ok(Object.entries(sizes).every(([k, n]) => k === '-1-0' || n === 10));
  const lg0 = seasonCompetitions(w).find(c => c.code === 'league');
  assert.ok(lg0.name.includes(tierName(KANAGAWA_REAL, lg0.tier, lg0.block)));
  assert.equal(lg0.teams.length, 10);
  const own0 = w.schools[w.ownSchool].tier;
  // 他校の強さ順: K1 の平均 power > K6 の平均 power
  const avg = t => { const l = Object.values(w.schools).filter(x => x.tier === t && x.id !== w.ownSchool); return l.reduce((a, x) => a + x.power, 0) / l.length; };
  assert.ok(avg(0) > avg(5) + 2, `K1 ${avg(0)} K6 ${avg(5)}`);
  // 選手権: 1次予選20ブロック（3回戦）→ 2次予選。総体の成績上位は2次予選の2・3回戦から登場
  const ch = seasonCompetitions(w).find(c => c.code === 'championship');
  assert.equal(ch.plan.days.length, 9); assert.equal(ch.bracket[0].length, 80);
  assert.deepEqual(Object.entries(ch.plan.entries).map(([k, v]) => [+k, v.ids.length]), [[3, 20], [4, 6], [5, 3]]);
  assert.deepEqual(ch.plan.entries[5].ids.map(id => w.schools[id].name).sort(), ['日大藤沢高校', '桐光学園高校', '桐蔭学園高校']);
  // 総体: 1次予選10ブロック → 2次予選10ブロック → 決勝トーナメント64校
  const ih = seasonCompetitions(w).find(c => c.code === 'interhigh');
  assert.equal(ih.plan.days.length, 12); assert.equal(ih.plan.entries[3].ids.length, 60); assert.equal(ih.plan.entries[6].ids.length, 54);
  assert.equal(ih.bracket[0].length, 40);
  const { roundLabel } = await import('../competitions.js');
  assert.deepEqual([1, 3, 4, 6, 7, 9].map(r => roundLabel(ch, r)), ['1次予選 1回戦', '1次予選 ブロック決勝', '2次予選 1回戦', '2次予選 3回戦', '2次予選 準々決勝', '2次予選 決勝']);
  assert.deepEqual([1, 3, 4, 6, 7, 10, 12].map(r => roundLabel(ih, r)), ['1次予選 1回戦', '1次予選 ブロック決勝', '2次予選 1回戦', '2次予選 ブロック決勝', '決勝トーナメント 1回戦', '準々決勝', '決勝']);
  assert.equal(Object.values(w.schools).filter(x => x.tier === -1).length, 8);
  assert.ok(Object.values(w.schools).filter(x => x.tier === -1).every(x => x.power < 5), 'リーグ外は弱い学校');
  while (!seasonEnded(w)) {
    w = readReports(w); const m = dueMatch(w);
    if (m) { const self = m.home === w.ownSchool; m.res = { h: self ? 3 : 0, a: self ? 0 : 3, pk: null, et: false }; resolveOtherMatches(w); processRetirement(w); }
    else w = advanceDay(w).state;
  }
  w = startNextSeason(readReports(w));
  assert.deepEqual(checkState(w), []);
  const sizes2 = {};
  for (const x of Object.values(w.schools)) if (x.tier !== undefined) { const k = `${x.tier}-${x.block}`; sizes2[k] = (sizes2[k] || 0) + 1; }
  assert.equal(Object.keys(sizes2).length, 18); assert.ok(Object.entries(sizes2).every(([k, n]) => k === '-1-0' || n === 10));
  const rec = w.archive.records['league:2026'];
  assert.ok(rec && ['up', 'down', 'stay'].includes(rec.move), JSON.stringify(rec));
  const note = w.inbox.find(e => e.kind === 'league');
  assert.ok(note && note.params.year === 2026 && note.params.to === rec.to && note.need === false && Array.isArray(note.params.k1Up), '昇降格のお知らせ');
  console.log('OK leagueTiers', own0, rec);
}
