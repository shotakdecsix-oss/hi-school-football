// B77 カットインの中身（表示だけ）。自校の武器だけ・連携は自校の発動につき1回。
import assert from 'node:assert/strict';
import {CUE} from '../../engine/cue.js';
import {TRAITS} from '../../data/traits.js';
import {weaponCuts, extremeCut, incidentCuts, subCuts, limitCuts, CUT_LIMIT, SUB_MS} from '../../ui/cutIn.js';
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
assert.deepEqual(incidentCuts(inp, evs, 0, {}).map(c => [c.kind, c.no, c.t]), [['red', 7, 120], ['red', 8, 130], ['injury', 4, 160]]); // 交代は subCuts（B120）
assert.deepEqual(incidentCuts(inp, evs, 6, {}).map(c => c.kind), ['injury']); // 新しい記録だけ
assert.deepEqual(incidentCuts(inp, evs, evs.length, {}), []);              // 出来事が無ければ出ない
assert.deepEqual(incidentCuts(inp, [[10, EV.GOAL, 0, 9, -1, 0]], 0, {}), []);
assert.equal(incidentCuts(inp, [[200, EV.INJURY, 0, 3, 1, 2, -1]], 0, {})[0].kind, 'injury'); // 交代できず離脱も「負傷」
console.log('OK cutIn: 自校の退場・負傷（B96）');

// B120 選手交代。OUT は直前の並び（入れ替え・前の交代を反映）、IN は控え。同じ時刻・同じチームは1枚（最大3組）。失敗した交代は出さない
const b = (k, n) => Array.from({length: n}, (_, i) => ({id: `b${k}-${i}`, name: `控え${k}-${i}`, no: 12 + i}));
const sin = {teams: [{...team(0), bench: b(0, 5)}, {...team(1), bench: b(1, 5)}]};
const sev = [
  [50, EV.SWAP, 0, 2, 3, 1],         // 入れ替え（持ち場2に選手0-3）
  [60, EV.SUB, 0, 2, 0, 1],          // 自校の交代: OUT 0-3 → IN 控え0-0
  [60, EV.SUB, 0, 4, 1, 1],          // 同じ中断でもう1人 → 同じ帯
  [60, EV.SUB, 1, 9, 2, 1],          // 相手の交代 → 別の帯
  [70, EV.SUB, 0, 5, 3, 0],          // 失敗 → 出さない
  [80, EV.SUB, 0, 2, 4, 1, 1],       // 負傷交代: OUT は前の交代で入った控え0-0
];
const sc = subCuts(sin, sev, 0, {});
assert.deepEqual(sc.map(c => [c.team, c.t, c.title, c.ms, c.pairs.map(p => [p.out.name, p.in.name])]), [
  [0, 60, '選手交代', SUB_MS[0], [['選手0-3', '控え0-0'], ['選手0-4', '控え0-1']]],
  [1, 60, '相手の交代', SUB_MS[1], [['選手1-9', '控え1-2']]],
  [0, 80, '負傷交代', SUB_MS[0], [['控え0-0', '控え0-4']]],
]);
assert.equal(sc[0].pairs[0].out.no, 4); assert.equal(sc[0].pairs[0].in.no, 12);
assert.ok(sc[0].pairs[0].in.face.face.seed >= 0 && sc[0].pairs[0].out.face);
assert.equal(sc[1].mark, undefined); // 相手の帯は配置・負傷の画面を止めない
assert.deepEqual(subCuts(sin, sev, 5, {}).map(c => c.t), [80]); // 新しい記録だけ（OUT は前の記録も読んで決める）
assert.deepEqual(subCuts(sin, sev, sev.length, {}), []);
const many = [0, 1, 2, 3].map(i => [90, EV.SUB, 0, i, i, 1]);
assert.deepEqual(subCuts(sin, many, 0, {}).map(c => c.pairs.length), [3, 1]); // 1枚は最大3組
console.log('OK cutIn: 選手交代 IN/OUT（B120）');

// 武器の帯の上限（SHO 2026-12-30: ポストプレーの帯が何度も出る）
const w = (t, title, id) => ({kind: 'weapon', t, title, id}), G = CUT_LIMIT.gap, K = CUT_LIMIT.kindGap, st = {};
const pass = (cs, queue = []) => limitCuts(st, queue, cs).map(c => c.id);
assert.deepEqual(pass([w(0, 'ポストプレー', 'a'), w(1, '仕上げ役', 'b')]), ['a']);  // まとまって届いても1枚
assert.deepEqual(pass([w(G - 1, '仕上げ役', 'b')]), []);                            // 別の武器も間隔
assert.deepEqual(pass([w(G, '仕上げ役', 'b')], [{kind: 'weapon'}]), []);            // 前の帯が残っていれば捨てる
assert.deepEqual(pass([w(G, '仕上げ役', 'b')]), ['b']);                             // 捨てた分は回数に数えない
assert.deepEqual(pass([w(K - 1, 'ポストプレー', 'c')]), []);                        // 同じ武器の間隔
assert.deepEqual(pass([w(K, 'ポストプレー', 'a')]), ['a']);                          // 同じ選手は2回まで
assert.deepEqual(pass([w(2 * K, 'ポストプレー', 'a')]), []);
assert.deepEqual(pass([w(2 * K, 'ポストプレー', 'c')]), ['c']);
assert.deepEqual(pass([w(3 * K, 'ポストプレー', 'd')]), ['d']);
assert.deepEqual(pass([w(4 * K, 'ポストプレー', 'e')]), []);                          // 同じ武器は CUT_LIMIT.kindMax まで
assert.deepEqual(pass([w(0, 'ポストプレー', 'a')]), ['a']);                           // 最初から見直すと数え直す
console.log('OK cutIn: 武器の帯の間隔と回数');
