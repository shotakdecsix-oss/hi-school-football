// 「終了まで」計算中の自動交代（体力しきい値）。再現性・オフで従来と同じ・規定の上限・記録からの再現。
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { prepareFriendly, baseSetup } from '../friendly.js';
import { MatchSession, EVENT } from '../matchSession.js';
import { reserveTiredSubs, AUTO_SUB_LIMITS } from '../fatigueSuggest.js';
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
console.log(`OK 計算中の自動交代（体力しきい値）: オフで従来と同じ・再現性・上限・記録からの再現（${counts.join(' ')}）`);
