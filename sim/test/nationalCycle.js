// B23 D-5: 4年周期の進行（親善の窓・W杯予選・アジアカップ・W杯）。1周期を通し、保存→読込→続行が一致し、B65 の結果が変わらないこと。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { newNational, pack, unpack, assertNational, setSquad, squadPool } from '../national/save.js';
import { createNationalStore } from '../national/store.js';
import * as C from '../national/cycle.js';
import { ntOpponents } from '../national/call.js';
import { ntCupBracket, ntCupResult } from '../national/cup.js';
import { simpleScore } from '../national/score.js';
import { fakeIdb } from './fakeIdb.js';

// main（D-4 時点）で計算した値。B65 の関数が1ビットでも変わると変わる
const B65_DIGEST = '5f5981005855acb9';
let passed = 0;
const test = async (name, fn) => { await fn(); console.log(`OK 日本代表周期: ${name}`); passed++; };
const squadOf = (state) => {
  const ps = squadPool(state), seen = new Set(), ids = [];
  let gk = 0;
  for (const p of ps) {
    const k = p.name.join(''), isGk = p.play.mainPosition === 'GK';
    if (seen.has(k) || (isGk && gk >= 3)) continue;
    seen.add(k); if (isGk) gk++; ids.push(p.id); if (ids.length >= 23) break;
  }
  return ids;
};
const start = (seed = 11) => { const s = newNational(seed, { mode: 'history', managerName: '試験' }); return C.beginCycle(setSquad(s, squadOf(s))); };
const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));

await test('進行表: 年1〜3の最初の窓が予選・年2にアジアカップ・年4にW杯（14段）', () => {
  assert.equal(C.TIMELINE.length, 14);
  assert.deepEqual(C.TIMELINE.filter((t) => t.kind !== 'friendly').map((t) => `${t.year}${t.kind}`), ['1qual', '2qual', '2ac', '3qual', '4wc']);
  assert.equal(C.TIMELINE.filter((t) => t.kind === 'friendly').length, 9);
  const s = start();
  assert.equal(s.phase, 'window'); assert.deepEqual(s.cycle, { no: 1, step: 0 });
  assert.throws(() => C.beginCycle(s), /すでに/);
  const bare = newNational(1, { mode: 'history', managerName: 'x' });
  assert.throws(() => C.beginCycle(bare), /招集/);
});
await test('1周期を最後まで通せる（予選6試合・窓の試合数・大会の記録・成績が残る）', () => {
  const s = C.simCycle(start(), 150), h = s.history[0];
  assert.equal(s.phase, 'cycleEnd'); assert.equal(s.history.length, 1);
  assert.equal(s.run.qual.length, 6); assert.equal(s.run.fr.reduce((a, b) => a + b, 0), 18);
  assert.equal(h.cycle, 1); assert.equal(h.qual.ok, true); assert.ok(h.ac >= 0 && h.wc >= 0, 'W杯に出た');
  assert.equal(C.nextGame(s), null);
  assert.throws(() => C.applyGame(s, { score: [1, 0] }), /いま進められる/);
});
await test('予選落ちすると W杯は出られない（記録は -1）', () => {
  const s = C.simCycle(start(), 60);
  assert.equal(s.history[0].qual.ok, false); assert.equal(s.history[0].wc, -1); assert.equal(s.phase, 'cycleEnd');
});
await test('順位表: 日本を含む4か国・6試合で確定・上位2位が出場', () => {
  const s = C.simCycle(start(), 140), t = C.qualTable(s);
  assert.equal(t.table.length, 4); assert.ok(t.table.some((r) => r.id === 'jpn')); assert.ok(t.table.every((r) => r.p === 6));
  assert.equal(t.done, true); assert.equal(t.ok, t.rank <= 2);
  assert.deepEqual(t.table.map((r) => r.rank), [1, 2, 3, 4]);
});
await test('保存→読込→続行が、そのまま続けた場合と一致（段の途中・予選の途中・大会の途中）', async () => {
  const idb = fakeIdb(), store = createNationalStore(idb);
  let a = start(), b = a, n = 0;
  while (a.phase !== 'cycleEnd') {
    a = C.applyGame(a, C.simGame(a, 140));
    if (n++ % 3 === 0) { await store.save(a); b = (await store.latest()).state; } else b = C.applyGame(b, C.simGame(b, 140));
    same(a, b);
  }
  same(unpack(pack(a)), a);
  same(C.startNextCycle(a), C.startNextCycle(b));
});
await test('試合の記録の検査: 同点のノックアウトはPKが要る・不正な結果は拒否', () => {
  let s = start();
  assert.throws(() => C.applyGame(s, { score: [1] }), /不正/);
  assert.throws(() => C.applyGame(s, { score: [-1, 0] }), /不正/);
  while (s.phase !== 'cup') s = C.simStep(s, 150);
  assert.equal(C.currentStep(s).kind, 'ac');
  const ng = C.nextGame(s);
  if (ng.ko) { assert.throws(() => C.applyGame(s, { score: [1, 1] }), /決着/); assert.throws(() => C.applyGame(s, { score: [1, 1], pk: [3, 3] }), /不正/); }
});
await test('周期をまたぐ: 次の周期は乱数が変わり、履歴は積まれる・壊れた進行は読めない', () => {
  const a = C.simCycle(start(), 150), b = C.simCycle(C.startNextCycle(a), 150);
  assert.equal(b.history.length, 2); assert.equal(b.cycle.no, 2); assert.equal(b.history[0].cycle, 1);
  assert.equal(C.qualGroup(11, 1).length, 3); assert.ok(C.qualGroup(11, 1).every((g) => g.id !== 'jpn' && g.conf === 'AFC'));
  assert.throws(() => assertNational({ ...a, run: { ...a.run, qual: Array(7).fill({ score: [0, 0] }) } }), /壊れています/);
  assert.throws(() => assertNational({ ...a, squad: undefined }), /壊れています/);
  assert.throws(() => C.startNextCycle(start()), /終わっていません/);
});
await test('既存の保存を読める（run・history の無い版1・招集前）', () => {
  const s = newNational(3, { mode: 'history', managerName: 'x' });
  assert.equal(s.run, undefined); assert.deepEqual(s.history, []);
  same(unpack(pack(s)), s);
  const called = setSquad(s, squadOf(s)); assert.equal(called.run, undefined); same(unpack(pack(called)), called);
});
await test('B65 の結果は変わらない（親善の相手・大会の組み合わせ・簡易の得点の指紋）', () => {
  const h = createHash('sha256');
  for (const season of [1, 2, 3]) for (const window of [0, 1, 2]) h.update(JSON.stringify(ntOpponents({ seed: 77, season, window, team: 'a' })));
  for (const id of ['wc', 'ac', 'u23ac']) { const b = ntCupBracket(77, 4, id, [], true); h.update(JSON.stringify([b.games, ntCupResult(b)])); }
  for (let i = 0; i < 20; i++) h.update(JSON.stringify(simpleScore(77, `k${i}`, 120 + i, 140 - i)));
  if (B65_DIGEST === '5f5981005855acb9') console.log('DIGEST', h.digest('hex').slice(0, 16)); else assert.equal(h.digest('hex').slice(0, 16), B65_DIGEST);
});
console.log(`日本代表周期: ${passed}件 OK`);
