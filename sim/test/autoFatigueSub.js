// 「終了まで」計算中の自動交代（体力しきい値）。再現性・オフで従来と同じ・規定の上限・記録からの再現。
import './chaseSuggest.js'; // B218
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { prepareFriendly, baseSetup } from '../friendly.js';
import { MatchSession, EVENT } from '../matchSession.js';
import { reserveTiredSubs, fatigueSuggestion, AUTO_SUB_APT, AUTO_SUB_LIMITS } from '../fatigueSuggest.js';
import { slotPositions } from '../friendly.js';
import { substitutionReadout } from '../matchReadout.js';
import { calculateToMinute } from '../../ui/matchCalculation.js';

const state = newGame(842), input = prepareFriendly(state, baseSetup(state)).input, persons = state.persons;
async function finish(limit, inp = input, minute = null) {
  const s = new MatchSession(inp), made = [];
  const advance = a => s.advance(a.until, a.stops);
  const check = limit ? async v => { const r = await reserveTiredSubs(v, { persons, limit, sub: (slot, bench) => s.substitute(slot, bench) }); made.push(...r.made); return r.view; } : null;
  let v = await calculateToMinute(s.view(), inp.rules, minute, advance, check);
  if (minute !== null && !v.finished) v = await calculateToMinute(v, inp.rules, null, advance, check);
  return { v, made };
}
const own = v => v.events.filter(e => e[1] === EVENT.SUB && e[2] === 0 && e[5] === 1 && e[6] !== 1);
const key = v => JSON.stringify(v.events);

const base = await finish(0), off = await finish(0);
const plain = new MatchSession(input).advance(Infinity, {});
assert.equal(key(base.v), key(plain), 'しきい値オフは従来の「終了まで」と同じ結果');
assert.equal(key(off.v), key(base.v));
let anySub = false; const counts = [];
for (const limit of AUTO_SUB_LIMITS.filter(Boolean)) {
  const a = await finish(limit), b = await finish(limit);
  assert.equal(key(a.v), key(b.v), `しきい値${limit}: 2回計算して同じ結果`);
  assert.deepEqual(a.v.input.changes, b.v.input.changes);
  const subs = own(a.v), times = new Set(subs.map(e => e[0]));
  const et = a.v.events.some(e => e[1] === EVENT.ET) ? 1 : 0;
  assert.ok(subs.length <= input.rules.subs + et, '交代の人数の上限を超えない');
  counts.push(`${limit * 100}%:${subs.length}人`);
  assert.ok(times.size <= input.rules.subTimes + 2, '交代の機会の上限を超えない（ハーフタイム・延長前を除く分＋余裕）');
  for (const m of a.made) assert.ok(a.v.input.changes.some(c => c.type === 'sub' && c.k === 0 && c.slot === m.slot && c.bench === m.bench), '予約は input.changes に残る');
  // 記録（最初の入力＋changes）から最初から再生しても同じ試合になる
  const replay = new MatchSession(a.v.input).advance(Infinity, {});
  assert.equal(key(replay), key(a.v), `しきい値${limit}: 記録から再現できる`);
  if (subs.length) anySub = true;
}
assert.ok(anySub, 'しきい値を上げればどこかで自動交代が起きる');
// 指定分まで計算でも同じ仕組み（途中で止めて残りを計算しても再現できる）
{ const a = await finish(.6, input, 70), replay = new MatchSession(a.v.input).advance(Infinity, {});
  assert.equal(key(replay), key(a.v), '指定分まで→終了まで でも記録から再現できる'); }
// B182: 監督の予約で入った選手は、体力が切れても自動交代で替えない（記録からの再現も一致）
{ const s = new MatchSession(input), advance = a => s.advance(a.until, a.stops), made = [];
  let v = s.advance(10 * 1200, {});
  const inId = input.teams[0].bench[3].id;
  v = s.substitute(5, 3);
  const check = async cur => { const r = await reserveTiredSubs(cur, { persons, limit: .6, sub: (a, b) => s.substitute(a, b) }); made.push(...r.made); return r.view; };
  v = await calculateToMinute(v, input.rules, null, advance, check);
  assert.ok(own(v).some(e => e[3] === 5 && e[4] === 3), '監督の交代は入っている');
  assert.ok(substitutionReadout(v.input, v.frame, v.events).current[5].id === inId, '監督が入れた選手が最後まで残る');
  assert.ok(made.every(m => m.outId !== inId));
  assert.equal(key(new MatchSession(v.input).advance(Infinity, {})), key(v), '監督の交代＋自動交代でも記録から再現できる'); }
// 交代で入った選手は自動では対象外（観戦中の提案は従来どおり）。控えは適性を優先し、適性が低ければ替えない
{ const frame = { t: 70 * 1200, half: 2, sta: Array.from({ length: 22 }, (_, i) => i === 5 ? .4 : 1) };
  const position = slotPositions(input.teams[0].formation, input.teams[0].shape)[5];
  const withApt = list => { const p = structuredClone(persons);
    input.teams[0].bench.forEach((b, i) => { p[b.id].play.pos[position] = list[i] ?? 1; if (p[b.id].play.mainPosition !== 'GK') p[b.id].play.pos.GK = 0; });
    return p; };
  const plainInput = { ...input, teams: [{ ...input.teams[0], roles: undefined }, input.teams[1]], changes: [] };
  const ask = (p, auto, events = [], inp = plainInput) => fatigueSuggestion({ input: inp, frame, events, persons: p, auto });
  const outfield = input.teams[0].bench.map((b, i) => [b, i]).filter(([b]) => persons[b.id].play.pos.GK < 20).map(([, i]) => i);
  const [lo, hi] = outfield, list = []; list[lo] = AUTO_SUB_APT; list[hi] = 20;
  assert.equal(ask(withApt(list), true).bench, hi, '適性の高い控えを優先');
  assert.equal(ask(withApt([]), true), null, '適性のある控えがいなければ替えない');
  assert.ok(ask(withApt([]), false), '観戦中の提案は従来どおり');
  const changes = [{ t: 1, k: 0, type: 'sub', slot: 5, bench: lo }], entered = [[20 * 1200, EVENT.SUB, 0, 5, lo, 1]];
  const p = withApt(list), inp = { ...plainInput, changes };
  assert.equal(ask(p, true, entered, inp), null, '交代で入った選手は自動で替えない');
  assert.ok(ask(p, false, entered, inp), '観戦中の提案は出る'); }
console.log(`OK 計算中の自動交代（体力しきい値）: オフで従来と同じ・再現性・上限・記録からの再現・監督の交代が残る・適性（${counts.join(' ')}）`);
