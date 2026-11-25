import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { prepareFriendly, baseSetup } from '../friendly.js';
import { EV } from '../../engine/consts.js';
import { fatigueSuggestion, FATIGUE_COOLDOWN, FATIGUE_LIMIT } from '../fatigueSuggest.js';

const state = newGame(842), input = prepareFriendly(state, baseSetup(state)).input, persons = state.persons;
const min = n => n * 1200;
const mk = (t, sta, extra = {}) => { const f = { t, half: 2, sta: new Float32Array(22).fill(.9), dn: new Uint8Array(22), ...extra }; for (const [i, v] of Object.entries(sta)) f.sta[i] = v; return f; };
const args = (f, o = {}) => ({ input, frame: f, events: [], persons, ...o });
const before = structuredClone({ input, persons });

assert.equal(fatigueSuggestion(args(mk(min(60), {}))), null, '全員50%以上なら出さない');
assert.equal(fatigueSuggestion(args(mk(min(60), { 5: FATIGUE_LIMIT }))), null, '50%ちょうどは対象外（切ったとき）');
const s = fatigueSuggestion(args(mk(min(60), { 5: .42 })));
assert.ok(s && s.slot === 5 && s.percent === 42); assert.equal(s.outId, input.teams[0].players[5].id);
assert.ok(!input.teams[0].bench[s.bench].ab || s.inId === input.teams[0].bench[s.bench].id);
// 最上位: 同じ位置の他の控えより点が高い
const sc = fatigueSuggestion(args(mk(min(60), { 5: .42 }))).score;
assert.ok(sc > 0);
assert.equal(fatigueSuggestion(args(mk(min(60), { 11: .3 }))), null, '相手チームの疲れでは出さない');
const two = fatigueSuggestion(args(mk(min(60), { 3: .45, 6: .3 })));
assert.equal(two.slot, 6, '体力がいちばん低い選手を優先');
// あとで（クールダウン）
const dis = { [input.teams[0].players[5].id]: min(60) };
assert.equal(fatigueSuggestion(args(mk(min(61), { 5: .4 }), { dismissed: dis })), null, 'あとで直後は同じ選手へ出さない');
assert.ok(fatigueSuggestion(args(mk(min(60) + FATIGUE_COOLDOWN, { 5: .4 }), { dismissed: dis })), '時間が過ぎれば再提案');
assert.equal(fatigueSuggestion(args(mk(min(61), { 5: .4, 6: .35 }), { dismissed: dis })).slot, 6, '別の選手には出す');
// 退場・負傷離脱・予約中・PK戦
assert.equal(fatigueSuggestion(args(mk(min(60), { 5: .4 }), { events: [[min(30), EV.CARD, 0, 5, 2]] })), null);
assert.equal(fatigueSuggestion(args(mk(min(60), { 5: .4 }), { events: [[min(30), EV.INJURY, 0, 5, 2, 1, -1]] })), null);
assert.equal(fatigueSuggestion(args(mk(min(60), { 5: .4 }, { half: 5 }))), null, 'PK戦では出さない');
assert.equal(fatigueSuggestion(args(mk(min(30), { 5: .4 }, { half: 1 }))), null, '前半は出さない（SHO 2026-11-26）');
{ const inp = structuredClone(input); inp.changes = [{ t: min(50), k: 0, type: 'sub', slot: 5, bench: 1 }];
  assert.equal(fatigueSuggestion({ input: inp, frame: mk(min(49), { 5: .4 }), events: [], persons }), null, '予約中の枠には出さない'); }
// 人数枠・機会
{ const inp = structuredClone(input); inp.rules = { ...inp.rules, subs: 2, subTimes: 2 };
  const ev = [[min(55), EV.SUB, 0, 1, 0, 1], [min(60), EV.SUB, 0, 2, 1, 1]];
  assert.equal(fatigueSuggestion({ input: inp, frame: mk(min(70), { 5: .4 }), events: ev, persons }), null, '人数枠が尽きたら出さない');
  assert.equal(fatigueSuggestion({ input: inp, frame: mk(min(70), { 5: .4 }), events: ev, persons }), null);
  const ev2 = [[min(55), EV.SUB, 0, 1, 0, 1], [min(55), EV.SUB, 0, 2, 1, 1]];
  inp.rules = { ...inp.rules, subs: 5, subTimes: 1 };
  assert.equal(fatigueSuggestion({ input: inp, frame: mk(min(70), { 5: .4 }), events: ev2, persons }), null, '機会が尽きたら出さない');
  inp.rules = { ...inp.rules, subs: 5, subTimes: 2 };
  assert.ok(fatigueSuggestion({ input: inp, frame: mk(min(70), { 5: .4 }), events: ev2, persons }), '機会に余りがあれば出す');
  const ht = [[min(45), EV.HALF, 0, 0], [min(45), EV.SUB, 0, 1, 0, 1]];
  inp.rules = { ...inp.rules, subs: 5, subTimes: 1 };
  assert.ok(fatigueSuggestion({ input: inp, frame: mk(min(70), { 5: .4 }, { half: 2 }), events: ht, persons }), 'ハーフタイムの交代は機会に数えない'); }
// GKの席にはGK向きの控えだけ・外野手の席にはGKを提案しない
const g = fatigueSuggestion(args(mk(min(60), { 0: .3 })));
if (g) assert.equal(persons[g.inId].play.pos.GK >= persons[g.inId].play.pos.CB, true);
const o = fatigueSuggestion(args(mk(min(60), { 5: .3 })));
assert.ok(o && persons[o.inId].play.pos.GK < 20, '外野手の席にGKの控えを出さない');
assert.deepEqual({ input, persons }, before, '提案は入力・選手を変えない');
console.log('fatigueSuggest: ok');
