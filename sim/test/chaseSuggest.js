// B218: 負けているときの交代の提案。提案だけで、入力・試合状態は変えない
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { prepareFriendly, baseSetup } from '../friendly.js';
import { EV } from '../../engine/consts.js';
import { chaseSuggestion } from '../fatigueSuggest.js';

const state = newGame(842), input = prepareFriendly(state, baseSetup(state)).input, persons = state.persons;
const min = n => n * 1200;
const mk = (score, { half = 2, sta = {} } = {}) => { const f = { t: min(60), half, score, sta: new Float32Array(22).fill(.9), dn: new Uint8Array(22) }; for (const [i, v] of Object.entries(sta)) f.sta[i] = v; return f; };
const get = (frame, o = {}) => chaseSuggestion({ input, frame, persons, ...o });
const before = structuredClone({ input, persons });

const s = get(mk([0, 1], { sta: { 5: .7 } }));
assert.ok(s && s.slot === 5 && s.percent === 70 && s.deficit === 1 && s.left === input.rules.subs, '全員50%以上でも、体力がいちばん少ない選手を提案する');
assert.equal(get(mk([1, 1])), null, '同点は出さない');
assert.equal(get(mk([1, 0])), null, 'リード中は出さない');
assert.equal(get(mk([0, 1], { half: 1 })), null, '前半は出さない');
assert.equal(get(mk([0, 1], { half: 5 })), null, 'PK戦は出さない');
assert.equal(get(mk([0, 1]), { closed: 1 }), null, '閉じたら同じ点差では出さない');
assert.ok(get(mk([0, 2]), { closed: 1 }), '点差が広がったら出す');
{ const inp = structuredClone(input); inp.changes = [{ t: min(61), k: 0, type: 'sub', slot: 5, bench: 1 }];
  assert.equal(chaseSuggestion({ input: inp, frame: mk([0, 1]), persons }), null, '交代の予約中は出さない'); }
{ const inp = structuredClone(input); inp.rules = { ...inp.rules, subs: 1, subTimes: 3 };
  inp.changes = [{ t: min(40), k: 0, type: 'sub', slot: 1, bench: 0 }];
  assert.equal(chaseSuggestion({ input: inp, frame: mk([0, 1]), events: [[min(50), EV.SUB, 0, 1, 0, 1]], persons }), null, '交代の枠が無ければ出さない'); }
assert.notEqual(get(mk([0, 1], { sta: { 0: .1 } })).slot, 0, 'GKは提案しない');
assert.deepEqual({ input, persons }, before, '入力・選手は変えない');
console.log('OK 負けているときの交代の提案');
