// 合宿の強化（B105）: 報告は届いた日だけ自動で開く／成長の集計に飛躍を1回だけ足す／週報には足さない／疲労は半分。
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { createSeason } from '../competitions.js';
import { dayFromDate } from '../clock.js';
import { processTrainingDay } from '../training.js';
import { recordCampDay, CAMP_DAYS } from '../clubActivities.js';
import { ownPlayers, isActivePlayer } from '../players.js';
import { pendingReports, acknowledgeReport, periodSummary } from '../seasonReview.js';
import { annualGrowth } from '../playerPresentation.js';
import { campChanges, campResult } from '../campReport.js';
import { revealCards } from '../../ui/hsReveal.js';
import { checkState } from '../check.js';
import { serialize, deserialize } from '../save.js';

let s = createSeason(newGame(31));
const start = dayFromDate(2026, 8, 3), before = Object.fromEntries(ownPlayers(s).map((p) => [p.id, p.play.ab.slice()]));
s.club.training.camp = { start, attendance: {} };
const ids = ownPlayers(s).filter(isActivePlayer).map((p) => p.id);
for (let d = 0; d < CAMP_DAYS; d++) { s.clock.day = start + d + 1; recordCampDay(s, start + d, ids); }
const rep = s.inbox.findLast((e) => e.kind === 'camp'), n = rep.params.players.length;

assert.deepEqual(pendingReports(s).map((e) => e.id), [rep.id]);
assert.equal(pendingReports({ ...s, clock: { day: s.clock.day + 1 } }).length, 0); // 過去の日は自動で開かない
const read = acknowledgeReport(s, rep.id);
assert.equal(pendingReports(read).length, 0);
assert.deepEqual(checkState(read), []);
assert.deepEqual(deserialize(serialize(read)), read);

const rows = campChanges(s, rep);
for (const [id, k, a, b] of rows) assert.deepEqual([a, b], [before[id][k], s.persons[id].play.ab[k]]);
const total = rows.reduce((t, [, , a, b]) => t + b - a, 0);
assert.deepEqual(periodSummary(s, start, s.clock.day).changes, rows);
assert.deepEqual(periodSummary(s, start, s.clock.day, false, false).changes, []); // 週報には足さない
assert.deepEqual(periodSummary(s, s.clock.day, s.clock.day + 30).changes, []);   // 次の期間では数えない
assert.equal([...annualGrowth(s).values()].flat().reduce((t, x) => t + x, 0), total);

const result = campResult(s, rep);
assert.equal(result.length, n);
assert.ok(result.every((r) => r.rows.length >= 2));
assert.ok(result.some((r) => r.rank || r.stars), '評価の変化が1人も出ない');
assert.equal(revealCards(s, rep).filter((c) => c.key.startsWith('camp:')).length, n);

// 合宿の日の疲労の増えは半分（通常の式の12 → 6）
const f = createSeason(newGame(31)), day = f.club.training.lastDay + 1;
f.club.training.camp = { start: day, attendance: {} };
const who = ownPlayers(f).find(isActivePlayer);
who.play.cond.fatigue = 0; f.clock.day = day + 1; processTrainingDay(f, day);
assert.equal(f.persons[who.id].play.cond.fatigue, 6);
console.log(`OK 合宿の強化: 自動表示・成長の集計・前→後・疲労半分（飛躍${n}人）`);
