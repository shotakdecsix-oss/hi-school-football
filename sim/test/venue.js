import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { venueOf, facilityOf } from '../venue.js';
import { prepareFriendly, baseSetup } from '../friendly.js';
import { createSeason, seasonCompetitions } from '../competitions.js';
import { KANAGAWA_REAL } from '../seasonProfile.js';

const st = newGame(7), own = st.ownSchool;
const cup = n => ({ kind: 'cup', code: 'interhigh', teams: new Array(n).fill(0) });
// 設備レベル → 会場（リーグ・練習試合は開催校の設備）
for (const [lv, id] of [[0, 'yard'], [1, 'dirt'], [2, 'turf'], [3, 'turf2']]) {
  const s = structuredClone(st); s.schools[own].facility = lv;
  assert.equal(venueOf(s, null, 1, own), id); assert.equal(venueOf(s, { kind: 'league' }, 3, own), id);
}
// 自校の初期は公立 0（校庭）。他校は校IDで固定（同じ校は常に同じ）
assert.equal(facilityOf({ kind: 'public' }, 'x', true), 0); assert.equal(facilityOf({ kind: 'private' }, 'x', true), 2);
const o = Object.keys(st.schools).find(k => k !== own);
assert.equal(facilityOf(st.schools[o], o), facilityOf(st.schools[o], o));
// カップ（32校＝5回戦）: 決勝 pro・準決勝 turf2 以上・準々決勝 turf 以上・それ以前は開催校のまま
const s0 = structuredClone(st); s0.schools[own].facility = 0;
assert.deepEqual([1, 2, 3, 4, 5].map(r => venueOf(s0, cup(32), r, own)), ['yard', 'yard', 'turf', 'turf2', 'pro']);
const s3 = structuredClone(st); s3.schools[own].facility = 3;
assert.deepEqual([3, 4, 5].map(r => venueOf(s3, cup(32), r, own)), ['turf2', 'turf2', 'pro']);
assert.equal(venueOf(s0, { kind: 'cup', code: 'national', teams: new Array(8).fill(0) }, 1, own), 'pro');
assert.deepEqual([1, 2, 3].map(r => venueOf(s0, cup(8), r, own)), ['turf', 'turf2', 'pro']); // 新人戦（8校）
// 途中から参加する学校を含む大会では、参加数から推定せず日程の最後の3回戦で切り替える。
const season = createSeason(structuredClone(s0), KANAGAWA_REAL);
for (const code of ['championship','interhigh']) {
  const c = seasonCompetitions(season).find(c => c.code === code), n = c.plan.days.length;
  assert.equal(c.teams.length, 178); assert.equal(n, code === 'championship' ? 9 : 12);
  assert.deepEqual([1,n-3,n-2,n-1,n].map(r=>venueOf(season,c,r,own)),['yard','yard','turf','turf2','pro']);
  const other=Object.keys(season.schools).find(k=>k!==own); season.schools[other].facility=3;
  assert.equal(venueOf(season,c,1,other),'turf2'); // 初戦はホーム校の設備
}
// 練習試合のセッションに会場が入る
assert.equal(prepareFriendly(st, baseSetup(st)).venue, 'yard');
console.log('OK 会場（設備レベルと大会・ラウンド）');
