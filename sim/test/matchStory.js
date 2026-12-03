import assert from 'node:assert/strict';
import { EV, SP } from '../../engine/consts.js';
import { CUE, PLAYC } from '../../engine/cue.js';
import { commentary } from '../matchSession.js';
import { matchStory, recentStoryCues } from '../matchStory.js';
import { disciplineKey, matchDiscipline } from '../matchEvents.js';

const team = names => ({players: names.map((name, i) => ({name, no: i + 1})), bench: [{name: '西村', no: 15}]});
const input = {teams: [team(['木村', '柴田', '安藤', '加藤']), team(['田中', '佐藤'])]};
const play = (t, p, kind) => [t, CUE.PLAY, Math.floor(p / 11), p, kind];
const shot = [400, EV.SHOT, 0, 3, .20, 40, 7, 0];
const cross = play(350, 2, PLAYC.CROSS), carry = play(300, 1, PLAYC.DRIBBLE);
const cues = [carry, cross];
assert.equal(matchStory(input, [shot], cues, 0).text, '柴田がボールを運び、安藤がクロス、加藤がシュート！');
assert.equal(matchStory(input, [[300, EV.RESTART, SP.CORNER, 1], shot], [cross], 0).text, 'CKで再開、安藤がクロス、加藤がシュート！');
assert.equal(matchStory(input, [shot, [431, EV.GOAL, 0, 3, 2, 0]], cues, 1).text, '柴田がボールを運び、安藤のアシストから、加藤が決めた！');
assert.equal(matchStory(input, [[431, EV.GOAL, 0, 3, 2, 0]], [], 0).text, '安藤のアシストから、加藤が決めた！');
assert.equal(matchStory(input, [shot], [], 0).text, '4 加藤がシュート');
assert.equal(matchStory(input, [[355, EV.OUT], shot], cues, 0).text, '4 加藤がシュート');
assert.equal(matchStory(input, [shot], [...cues, play(360, 12, PLAYC.FORWARD)], 0).text, '4 加藤がシュート');
assert.equal(matchStory(input, [[280, EV.SUB, 0, 1, 0, 1], shot], cues, 1).text, '西村がボールを運び、安藤がクロス、加藤がシュート！');
assert.equal(matchStory(input, [shot, [400, EV.SUB, 0, 3, 0, 1]], cues, 0).text, '柴田がボールを運び、安藤がクロス、加藤がシュート！');
assert.equal(matchStory(input, [[431, EV.GOAL, 1, 3, -1, 1]], cues, 0).text, '相手のゴール！ 4 加藤（オウンゴール）');
assert.equal(matchStory(input, [[400, EV.SHOT, 0, 3]], cues, 0), null);
assert.equal(matchStory(input, [shot], cues, 1), null);
assert.equal(matchStory(input, [[...shot.slice(0, 7), 2]], cues, 0).text, '加藤がPKを蹴った！');
assert.deepEqual(recentStoryCues([carry], [cross, [380, CUE.MIND, 0, 2, 0]], 530), [cross]);
assert.equal(commentary(input, [shot], {shotXg: false})[0].text, '4 加藤がシュート');
assert.match(commentary(input, [shot])[0].text, /xG 0.20/);

const foul = [420, EV.FOUL, 0, 3, 12, -40, 9, 0];
const card = [420, EV.CARD, 0, 3, 3];
const freeKick = [600, EV.RESTART, SP.DFK, 12];
const offside = [200, EV.OFFSIDE, 1, 12, -22, 0];
const batch = [[400, EV.SUB, 0, 3, 0, 1], foul, card];
const foulText = '自校の15 西村が自陣エリア付近でファウル、相手の直接FK・2枚目の警告で退場';
assert.equal(commentary(input, batch).length, 2);
assert.equal(commentary(input, batch).at(-1).text, foulText);
assert.deepEqual(matchStory(input, batch, [], 2), {tick: 420, text: foulText});
assert.equal(matchStory(input, [freeKick]).text, '相手の2 佐藤が直接FKで再開');
assert.equal(commentary(input, [offside])[0].text, '相手の2 佐藤が敵陣でオフサイド、攻撃が止まり自校の間接FK');
assert.match(commentary(input, [[100, EV.HALF], offside]).at(-1).text, /自陣でオフサイド/);
assert.match(commentary(input, [[100, EV.HALF], [150, EV.ET], offside]).at(-1).text, /敵陣でオフサイド/);
assert.equal(commentary(input, [[450, EV.FOUL, 1, 12, 3, 41.5, 0, 1]])[0].text, '相手の2 佐藤が自陣エリア内でファウル、自校のPK');
assert.equal(commentary(input, [[450, EV.OFFSIDE, 1, 12]])[0].text, '相手の2 佐藤がオフサイド、攻撃が止まり自校の間接FK');
assert.equal(commentary(input, [card])[0].text, '4 加藤：2枚目の警告で退場');

const goal = [680, EV.GOAL, 1, 12, -1, 0], pkFoul = [900, EV.FOUL, 1, 12, 3, 41.5, 0, 1];
const summaryEvents = [offside, ...batch, freeKick, goal, pkFoul];
const summary = matchDiscipline(summaryEvents, null, 52);
assert.deepEqual(summary.rows.map(row => row.values), [[1, 1], [0, 1], [0, 0], [1, 0]]);
assert.deepEqual(commentary(input, summaryEvents).filter(e => summary.important.has(disciplineKey(e))).map(e => e.t), [420, 900]);
assert.ok(summary.beforeGoal.has('420:13'));
for (const intervening of [[620, EV.OUT], [620, EV.SHOT, 0, 1], [620, EV.RESTART, SP.CORNER, 12]]) {
  assert.equal(matchDiscipline([foul, freeKick, intervening, goal], null, 52).beforeGoal.size, 0);
}
assert.equal(matchDiscipline([foul, freeKick, [801, ...goal.slice(1)]], null, 52).beforeGoal.size, 0);

const legacyShot = [400, EV.SHOT, 0, 3], legacyGoal = [431, EV.GOAL, 0, 3, -1, 0];
assert.deepEqual(commentary(input, [legacyShot, legacyGoal]).map(e => e.text), ['4 加藤がシュート', '自校のゴール！ 4 加藤']);
assert.deepEqual(matchStory(input, [legacyShot, legacyGoal]), {tick: 431, text: '自校のゴール！ 4 加藤'});
assert.deepEqual(commentary(input), []);
assert.equal(matchStory(input), null);
assert.deepEqual(matchDiscipline([legacyShot, legacyGoal], null, 27).rows, []);
console.log('OK 実況の物語・反則・セットプレー・従来の実況');
