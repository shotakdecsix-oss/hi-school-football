// B77 カットインの中身（表示だけ）。自校の武器だけ・連携は自校の発動につき1回。
import assert from 'node:assert/strict';
import {CUE} from '../../engine/cue.js';
import {TRAITS} from '../../data/traits.js';
import {weaponCuts, extremeCut} from '../../ui/cutIn.js';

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
