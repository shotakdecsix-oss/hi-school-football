import assert from 'node:assert/strict';
import { EV, SP } from '../../engine/consts.js';
import { matchReview, matchChances, chanceLine, CHANCE_XG } from '../matchReview.js';

const shot = (tick, team, xg, kind = 0) => [tick, EV.SHOT, team, team * 11 + 1, xg, 0, 0, kind];
const goal = (tick, team, ownGoal = 0) => [tick, EV.GOAL, team, team * 11 + 1, -1, ownGoal];
const record = (...ev) => ({ ev: [...ev, [1000, EV.FULL]] });
const stats = { teams: [{ s: { sot: 3 } }, { s: { sot: 6 } }] };

const loss = record(shot(10, 0, .12), shot(20, 1, .20, 1), goal(35, 1),
  [400, EV.HALF], [410, EV.RESTART, SP.CORNER, 12], shot(450, 1, .31), goal(470, 1));
const before = structuredClone(loss);
assert.deepEqual(matchReview(loss, 52, stats, [0, 2]), [
  '決定機は自校が0本、相手が2本（得点2）。', '直接FKで1失点、相手のCKの直後に1失点。', '枠内シュートは自校が3本、相手が6本。',
]);
assert.deepEqual(loss, before);

const win = record([10, EV.RESTART, SP.CORNER, 1], shot(30, 0, .30), goal(45, 0));
assert.deepEqual(matchReview(win, 52, null, [1, 0]), [
  '決定機は自校が1本（得点1）、相手が0本。', '相手を無得点に抑えた。', '自校のCKの直後に1得点。',
]);
const draw = record([20, EV.RESTART, SP.CORNER, 12], [30, EV.OUT], goal(40, 1),
  [400, EV.HALF], shot(510, 0, .8, 2), goal(530, 0), [800, EV.PK], [900, EV.PKK, 0, 1, 1]);
assert.deepEqual(matchReview(draw, 52, stats, [1, 1], [4, 3]), [
  '決定機は両校とも1本（得点1）。', '前半に1失点。', 'PK戦は自校が4本成功、相手が3本成功。',
]);
const longShot = record(shot(10, 0, .02), goal(60, 0));
assert.equal(matchReview(longShot, 52, null, [1, 0])[0], '決定機は自校が1本（得点1）、相手が0本。');
const rebound = record(shot(10, 0, .25), [25, EV.SAVE, 1, 11], goal(40, 0));
assert.equal(matchReview(rebound, 52, null, [1, 0])[0], '決定機は自校が2本（得点1・防がれた1）、相手が0本。');
assert.deepEqual(matchReview(record(goal(10, 1, 1)), 52, null, [0, 1]), ['オウンゴールで1失点。']);
assert.deepEqual(matchReview(record(goal(10, 0, 1)), 52, null, [1, 0]), ['相手を無得点に抑えた。', 'オウンゴールで1得点。']);
assert.equal(matchReview(record(), 52, null, [0, 0])[0], '決定機は両校とも0本。');
// B51: 基準は CHANCE_XG。基準のすぐ下は決定機にならず、基準ちょうどは決定機（防がれたとして数える）
assert.equal(CHANCE_XG, .15);
assert.equal(matchReview(record(shot(10, 0, .149), shot(20, 1, .15)), 52, null, [0, 0])[0], '決定機は自校が0本、相手が1本（防がれた1）。');
assert.equal(chanceLine([5, 3], [2, 1]), '決定機は自校が5本（得点2・防がれた3）、相手が3本（得点1・防がれた2）。');
assert.equal(chanceLine([2, 2], [0, 0]), '決定機は両校とも2本（防がれた2）。');
// サクセスの記録（SAVE・RESTART なし）でも、同じ基準で数える。10秒を超えて古いシュートは得点と結ばない
const success = [shot(10, 0, .2), shot(100, 1, .16), goal(120, 1), shot(400, 0, .3), [900, EV.HALF], goal(1200, 0), [1900, EV.FULL]];
assert.deepEqual(matchChances(success, 52), { counts: [3, 1], goals: [1, 1], line: '決定機は自校が3本（得点1・防がれた2）、相手が1本（得点1）。' });
assert.equal(matchChances([[10, EV.SHOT, 0, 1], [20, EV.GOAL, 0, 1], [30, EV.FULL]], 39), null, 'xG のない旧い記録は数えない');
assert.equal(matchChances([shot(10, 0, .2)], 52), null, '途中までの記録は数えない');
assert.equal(matchChances(undefined, 52), null);
const old = { ...record([10, EV.SHOT, 0, 1], [20, EV.GOAL, 0, 1]), st: { shots: [2, 1] } };
assert.equal(matchReview(old, 39, null, [1, 1])[0], 'シュートは自校が2本、相手が1本。');
assert.deepEqual(matchReview(undefined, 52, stats, [0, 0]), []);
assert.deepEqual(matchReview({ ev: [shot(10, 0, .2)] }, 52, stats, [0, 0]), []);
console.log('ok: 試合の振り返り');
