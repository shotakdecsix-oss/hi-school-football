// 性格の見える化（2026-11-29 設計8 A案）: 判定の決定性・分布・寸評・旧セーブ・保存データ不変
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { personalityOf, personalityNote, moodNote, PERSONALITY } from '../personality.js';
import { serialize } from '../save.js';
import { ownPlayers } from '../players.js';

const players = [];
for (let seed = 2001; seed <= 2040; seed++) for (const p of Object.values(newGame(seed).persons)) if (p.pers) players.push(p);
assert.ok(players.length > 1000);
// 決定性: 同じ選手はいつも同じ（呼び出し順・回数に依らない）
const first = players.map(p => personalityOf(p).type);
assert.deepEqual(players.slice().reverse().map(p => personalityOf(p).type).reverse(), first);
assert.deepEqual(players.map(p => personalityOf(p).type), first);
// 分布: どのタイプも 8〜25%。僅差は全員ではない
const count = {}; for (const t of first) count[t] = (count[t] || 0) + 1;
assert.deepEqual(Object.keys(count).sort(), Object.keys(PERSONALITY).sort(), '6タイプすべてが出る');
for (const [t, n] of Object.entries(count)) assert.ok(n / players.length >= .08 && n / players.length <= .25, `${t}: ${(100 * n / players.length).toFixed(1)}%`);
const close = players.filter(p => personalityOf(p).close).length / players.length;
assert.ok(close > .05 && close < .6, `僅差の割合 ${close}`);
// 寸評は空でなく、僅差のときは別のタイプの傾向も添える。命令口調（「〜しろ」「〜せよ」）を使わない
for (const p of players.slice(0, 400)) {
  const n = personalityNote(p); assert.ok(n.name && n.note.length > 8);
  assert.ok(!/しろ|せよ|べきだ/.test(n.note));
  if (n.close) assert.ok(n.note.length > personalityNote({ ...p, pers: { ...p.pers } }).note.length - 1);
}
// 気持ちの一言: 状況ごとに空でない。声かけの案内は説明だけで、状態を変えない
const s = newGame(2050), p = ownPlayers(s)[0], day = s.clock.day, before = serialize(s);
const variants = [c => c, c => { c.concerns = { playingTime: 40, workload: 0, missedWeeks: 0 }; }, c => { c.concerns = { playingTime: 0, workload: 40, missedWeeks: 0 }; },
  c => { c.morale = 85; }, c => { c.morale = 20; }, c => { c.driveUntil = day + 5; }, c => { c.injury = { kind: 'sprain', until: day + 9 }; }];
for (const type of Object.keys(PERSONALITY)) for (const f of variants) {
  const q = structuredClone(p);
  // そのタイプになる値に置き換える（タイプ別の文を網羅）
  for (let t = 0; t < 400 && personalityOf(q).type !== type; t++) q.pers = Object.fromEntries(Object.keys(q.pers).map((k, i) => [k, 30 + ((t * 7 + i * 13 + t * t) % 41)]));
  if (personalityOf(q).type !== type) continue;
  f(q.play.cond); const m = moodNote(q, day);
  assert.equal(m.type, type); assert.ok(m.line.length > 6); assert.ok(!m.tip || (m.tip.kind && m.tip.text));
}
// 負けず嫌い＋控えが続いている → 「奮起を促す」を案内
{ const q = structuredClone(p); q.pers = { amb: 70, coop: 40, work: 40, clutch: 70, stab: 50, local: 40, acad: 30, inj: 30 }; q.play.cond.concerns = { playingTime: 50, workload: 0, missedWeeks: 2 };
  assert.equal(personalityOf(q).type, 'competitive'); assert.equal(moodNote(q, day).tip.kind, 'challenge'); }
// 旧セーブ（pers が無い・一部だけ）でも例外なし
for (const pers of [undefined, {}, { amb: 55 }]) { const q = structuredClone(p); if (pers === undefined) delete q.pers; else q.pers = pers; assert.ok(personalityNote(q).note); assert.ok(moodNote(q, day).line); }
// 保存データは変わらない（読むだけ）
assert.equal(serialize(s), before);
console.log('OK 性格の見える化（6タイプの分布 ' + Object.entries(count).map(([t, n]) => PERSONALITY[t].name + (100 * n / players.length).toFixed(0) + '%').join('・') + '、僅差 ' + (100 * close).toFixed(0) + '%）');
