// B77 カットインの中身（表示だけ）。自校の武器だけ・連携は自校の発動につき1回。
import assert from 'node:assert/strict';
import {CUE} from '../../engine/cue.js';
import {TRAITS} from '../../data/traits.js';
import {weaponCuts, extremeCut, incidentCuts} from '../../ui/cutIn.js';
import {EV} from '../../engine/consts.js';

const team = k => ({players: Array.from({length: 11}, (_, i) => ({id: `p${k}-${i}`, name: `選手${k}-${i}`, no: i + 1})), bench: []});
const input = {teams: [team(0), team(1)]}, idx = id => TRAITS.findIndex(t => t.id === id);
const cues = [[10, CUE.TRAIT, 0, 3, idx('body_block'), 0], [11, CUE.TRAIT, 1, 14, idx('body_block'), 0], [12, CUE.TRAIT, 0, 4, idx('run_behind'), 0], [13, CUE.PLAY, 0, 4, 1, 0]];
const cuts = weaponCuts(input, [], cues, {});
assert.deepEqual(cuts.map(c => [c.title, c.name, c.no]), [['体を張るブロック', '選手0-3', 4]]);
const state = {}, view = (active, team_, own) => ({extremeActive: active, extremeTeam: team_, frame: {own, t: 20}, input, events: []});
assert.equal(extremeCut(state, view('active', 1, 15), {}), null); // 相手の発動は出さない
assert.equal(extremeCut(state, view('active', 0, -1), {}), null); // 持ち手が出るまで待つ
assert.equal(extremeCut(state, view('active', 0, 7), {}).name, '選手0-7');
assert.equal(extremeCut(state, view('active', 0, 8), {}), null); // 同じ発動は1回
extremeCut(state, view(null, undefined, 8), {});
assert.ok(extremeCut(state, view('special', 0, 8), {}));
console.log('OK cutIn: 自校の武器と連携の始まりだけ');

// B96 退場・負傷交代（表示だけ）。自校だけ・警告は出さない・負傷交代の交代だけ「交代」を出す
const benchTeam = {...team(0), bench: [{id: 'b0', name: '控え0', no: 12}, {id: 'b1', name: '控え1', no: 13}]};
const inp = {teams: [benchTeam, team(1)]};
const evs = [
  [100, EV.CARD, 0, 5, 1],          // 警告 → 出さない
  [110, EV.CARD, 1, 16, 2],         // 相手の退場 → 出さない
  [120, EV.CARD, 0, 6, 2],          // 自校の退場
  [130, EV.CARD, 0, 7, 3],          // 2枚目の警告で退場
  [140, EV.INJURY, 0, 2, 1, 0, -1], // 治療後に続行 → 出さない
  [150, EV.INJURY, 1, 13, 2, 1, -1],// 相手の負傷 → 出さない
  [160, EV.INJURY, 0, 3, 3, 1, -1], // 自校の負傷（交代待ち）
  [170, EV.SUB, 0, 9, 0, 1],        // 負傷と関係ない交代 → 出さない
  [180, EV.SUB, 0, 3, 1, 1, 1],     // 負傷交代で入る（7番目の 1）
];
assert.deepEqual(incidentCuts(inp, evs, 0, {}).map(c => [c.kind, c.no, c.t]), [['red', 7, 120], ['red', 8, 130], ['injury', 4, 160], ['sub', 13, 180]]);
assert.deepEqual(incidentCuts(inp, evs, 8, {}).map(c => c.kind), ['sub']); // 新しい記録だけ
assert.deepEqual(incidentCuts(inp, evs, evs.length, {}), []);              // 出来事が無ければ出ない
assert.deepEqual(incidentCuts(inp, [[10, EV.GOAL, 0, 9, -1, 0]], 0, {}), []);
assert.equal(incidentCuts(inp, [[200, EV.INJURY, 0, 3, 1, 2, -1]], 0, {})[0].kind, 'injury'); // 交代できず離脱も「負傷」
console.log('OK cutIn: 自校の退場・負傷・負傷交代で入る選手（B96）');
