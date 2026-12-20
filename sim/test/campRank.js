import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { calendar, dayFromDate } from '../clock.js';
import { advanceDay } from '../advance.js';
import { createSeason } from '../competitions.js';
import { ownPlayers, isActivePlayer } from '../players.js';
import { recordCampDay, CAMP_DAYS, CAMP_BREAK_MIN } from '../clubActivities.js';
import { recordCampOpen } from '../clubActivities.js';
import { checkState } from '../check.js';
import { readReports } from './reportHelpers.js';
import { openRecruiting, scoutRank, recruitmentAction } from '../recruiting.js';

// 7月20日に、夏合宿のお知らせが年に1回だけ入る
let s = createSeason(newGame(11));
s.clock.day = dayFromDate(2026, 7, 20); recordCampOpen(s); recordCampOpen(s);
assert.equal(s.inbox.filter(e => e.kind === 'campOpen').length, 1);
s.clock.day = dayFromDate(2026, 7, 21); recordCampOpen(s); assert.equal(s.inbox.filter(e => e.kind === 'campOpen').length, 1);
assert.deepEqual(checkState(s), []);
// 合宿: 全日参加の5〜6人が飛躍（複数の能力が +1.2〜2.2 ほど）。人数は種ごとに 5 か 6
const counts = new Set();
for (let seed = 1; seed <= 12; seed++) {
  const st = createSeason(newGame(seed)), start = dayFromDate(2026, 8, 3);
  st.club.training.camp = { start, attendance: {} };
  const before = Object.fromEntries(ownPlayers(st).map(p => [p.id, p.play.ab.slice()])), ids = ownPlayers(st).filter(isActivePlayer).map(p => p.id);
  for (let d = 0; d < CAMP_DAYS; d++) { st.clock.day = start + d; recordCampDay(st, start + d, ids); }
  const rep = st.inbox.findLast(e => e.kind === 'camp'), n = rep.params.players.length;
  assert.ok(n === CAMP_BREAK_MIN || n === CAMP_BREAK_MIN + 1, `人数 ${n}`); counts.add(n);
  for (const id of rep.params.players) {
    const g = rep.params.gains[id]; assert.ok(g.length >= 2);
    for (const [k, gain] of g) { assert.equal(st.persons[id].play.ab[k] - before[id][k], gain); assert.ok(gain >= 6 && gain <= 22); }
  }
  assert.deepEqual(checkState(st), []);
}
assert.deepEqual([...counts].sort(), [CAMP_BREAK_MIN, CAMP_BREAK_MIN + 1]);
// 視察: 4回（100）になるまでランクは出ない
let r0 = createSeason(newGame(5)); r0.clock.day = dayFromDate(2026, 10, 5);
let r = openRecruiting(r0);
const id = r.recruit.pool[0]; assert.equal(scoutRank(r, id), null);
r.recruit.obs[id] = 75; assert.equal(scoutRank(r, id), null);
r.recruit.obs[id] = 100; assert.match(scoutRank(r, id), /^[SABCDEFG]$/);
console.log('OK 夏合宿のお知らせ・飛躍（5〜6人）・視察4回のランク');
