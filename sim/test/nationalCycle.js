// B23 D-5: 4年周期の進行（親善の窓・W杯予選・アジアカップ・W杯）。1周期を通し、保存→読込→続行が一致し、B65 の結果が変わらないこと。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { newNational, pack, unpack, assertNational, setSquad, squadPool, setCaptain } from '../national/save.js';
import { boostOf, withCaptain } from '../national/captain.js';
import { ruleOf, squadProblem, autoCall, randomCall, randomCallProblem, callAssignments, pickBlock, CALL_RULES, RANDOM_CALL_QUOTAS } from '../national/squad.js';
import { cardById, personKey } from '../national/cards.js';
import { callRandomBelow } from '../national/rng.js';
import { createNationalStore } from '../national/store.js';
import * as C from '../national/cycle.js';
import { ntOpponents, nationGap } from '../national/call.js';
import { NATIONS } from '../../data/nations.js';
import { ntCupBracket, ntCupResult } from '../national/cup.js';
import { simpleScore } from '../national/score.js';
import { overall } from '../success/player.js';
import { fakeIdb } from './fakeIdb.js';
import { shirtNumbers } from '../national/shirt.js';
import { baseTactics, saveTactics, teamInput } from '../national/tactics.js';
import { prepareCycleMatch, ntView } from '../../ui/nationalPlay.js';
import { createMatch, run } from '../../engine/match.js';
import { createRunner } from '../pro/match.js';
import { checkChanceWatch } from './checkChanceWatch.js';
import { boostAb } from '../national/captain.js';
import { matchAbilities } from '../success/matchInput.js';
import { slotPositions } from '../friendly.js';
import { previewClassicTactic } from '../tacticsLibrary.js';
import { TACTICS } from '../../data/tactics.js';
import { NATIONAL_HISTORICAL_TACTICS } from '../../data/nationalHistoricalTactics.js';
import { checkShape, formationShape, shapeName } from '../../data/shape.js';

// B65 の関数が1ビットでも変わると変わる（2026-12-25: A代表の大会の簡易を新しい物差しにして更新）
const B65_DIGEST = '13d7e812b6939996';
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

await test('進行表: 予選は2次3窓・3次5窓、年2にアジアカップ・年4にW杯（14段）', () => {
  assert.equal(C.TIMELINE.length, 14);
  assert.deepEqual(C.TIMELINE.map((t) => (t.kind === 'qual' ? t.stage : t.kind === 'friendly' ? '-' : t.kind)).join(' '), '- 2 2 2 3 3 ac 3 3 3 - - - wc');
  const s = start();
  assert.equal(s.phase, 'window'); assert.deepEqual(s.cycle, { no: 1, step: 0 });
  assert.throws(() => C.beginCycle(s), /すでに/);
  const bare = newNational(1, { mode: 'history', managerName: 'x' });
  assert.throws(() => C.beginCycle(bare), /招集/);
});
await test('1周期を最後まで通せる（予選16試合・窓の試合数・大会の記録・成績が残る）', () => {
  const s = C.simCycle(start(), 150), h = s.history[0];
  assert.equal(s.phase, 'cycleEnd'); assert.equal(s.history.length, 1);
  assert.equal(s.run.qual.length, 16); assert.equal(s.run.fr.reduce((a, b) => a + b, 0), 8); assert.equal(s.run.fmt, 2);
  assert.equal(h.cycle, 1); assert.equal(h.q2.ok, true); assert.equal(h.qual.ok, true); assert.ok(h.ac >= 0 && h.wc >= 0, 'W杯に出た');
  assert.equal(C.nextGame(s), null);
  assert.throws(() => C.applyGame(s, { score: [1, 0] }), /いま進められる/);
});
await test('簡易進行の結果通知: 1試合・開催枠・4年間の得点を順に渡し、結果と保存内容は同じ', () => {
  const state = start(), strength = 150;
  const single = [];
  const next = C.simOne(state, strength, (before, game) => single.push({ before, game }));
  const game = C.simGame(state, strength);
  assert.deepEqual(single, [{ before: state, game }]);
  same(next, C.applyGame(state, game));

  const window = [];
  same(C.simStep(state, strength, (before, result) => window.push([before, result])), C.simStep(state, strength));
  assert.deepEqual(window.map(([before]) => C.nextGame(before).k), [0, 1]);
  same(window[0][1], game);

  const games = [];
  const end = C.simCycle(state, strength, (before, result) => games.push([before, result]));
  same(end, C.simCycle(state, strength));
  assert.equal(end.phase, 'cycleEnd');
  const [beforeLast, last] = games.at(-1);
  assert.equal(C.currentStep(beforeLast).kind, 'wc');
  assert.equal(C.nextGame(beforeLast).ko, true);
  same(C.applyGame(beforeLast, last), end);
});
await test('2次を落ちると 3次の窓は親善に戻り、アジアカップも W杯も出られない（記録は -1）', () => {
  const s = C.simCycle(start(), 60), h = s.history[0];
  assert.deepEqual([h.q2.ok, h.qual.ok, h.ac, h.wc], [false, false, -1, -1]); assert.equal(s.phase, 'cycleEnd');
  assert.equal(s.run.qual.length, 6); assert.equal(s.run.fr.reduce((a, b) => a + b, 0), 18);
  assert.ok(C.timelineOf(s).every((t) => t.stage !== 3));
});
await test('順位表: 2次は4か国・6試合、3次は6か国・10試合。上位2か国が通過', () => {
  const s = C.simCycle(start(), 140);
  for (const [stage, teams, games] of [[2, 4, 6], [3, 6, 10]]) {
    const t = C.qualTable(s, stage);
    assert.equal(t.table.length, teams); assert.ok(t.table.some((r) => r.id === 'jpn')); assert.ok(t.table.every((r) => r.p === games), `${stage}次の試合数`);
    assert.equal(t.done, true); assert.equal(t.ok, t.rank <= 2); assert.equal(t.round.length, teams / 2);
    assert.deepEqual(t.table.map((r) => r.rank), t.table.map((_, i) => i + 1));
  }
});
await test('組分け: 同じ種・周期なら同じ。2次は上位8を避け、3次は上位17から。予選は強さ差が3倍', () => {
  const rank = NATIONS.filter((n) => n.conf === 'AFC' && n.id !== 'jpn').sort((a, b) => b.a - a.a || (a.id < b.id ? -1 : 1)).map((n) => n.id);
  for (let seed = 0; seed < 60; seed++) {
    const g2 = C.qualGroup(seed, 1, 2).map((n) => n.id), g3 = C.qualGroup(seed, 1, 3).map((n) => n.id);
    assert.deepEqual(g2, C.qualGroup(seed, 1, 2).map((n) => n.id));
    assert.equal(g2.length, 3); assert.ok(g2.every((id) => rank.indexOf(id) >= 8));
    assert.equal(new Set(g3).size, 5); assert.ok(g3.every((id) => rank.indexOf(id) < 17));
  }
  const kor = NATIONS.find((n) => n.id === 'kor');
  assert.equal(C.qualGap(kor, 2), Math.round(nationGap(kor, 'a') * 30) / 10); assert.equal(C.QUAL_GAP_K, 3);
});
await test('3次の組: 2次で敗退した国（3・4位）は入らない。敗退国を引かない組は抽選のまま。帯は同じ', () => {
  const rank = NATIONS.filter((n) => n.conf === 'AFC' && n.id !== 'jpn').sort((a, b) => b.a - a.a || (a.id < b.id ? -1 : 1)).map((n) => n.id);
  const bands = [[0, 3], [3, 6], [6, 9], [9, 13], [13, 17]];
  let passed2 = 0, replaced = 0;
  for (let seed = 0; seed < 300; seed++) {
    let s = start(seed);
    while (s.run.qual.length < 6) s = C.simStep(s, 138);
    const t2 = C.qualTable(s, 2);
    if (!t2.ok) continue;
    passed2++;
    const out = t2.table.filter((r) => r.id !== 'jpn' && r.rank > 2).map((r) => r.id);
    const raw = C.qualGroup(seed, 1, 3).map((n) => n.id), got = C.groupOf(s, 3).map((n) => n.id);
    assert.ok(got.every((id) => !out.includes(id)), `種${seed}: 敗退国が入った`);
    assert.equal(new Set(got).size, 5);
    got.forEach((id, i) => { const k = rank.indexOf(id); assert.ok(k >= bands[i][0] && k < bands[i][1]); if (!out.includes(raw[i])) assert.equal(id, raw[i]); else replaced++; });
    assert.deepEqual(C.qualTable(s, 3).table.map((r) => r.id).sort(), ['jpn', ...got].sort());
  }
  assert.ok(passed2 > 200 && replaced > 0, `${passed2} / ${replaced}`);
});
await test('他国の結果は日本の遊び方で変わらない（種・周期・段・節だけで決まる）', () => {
  const others = (s, stage) => C.qualTable(s, stage).round.slice(1);
  const a = C.simCycle(start(), 150), b = C.simCycle(start(), 140);
  same(others(a, 2), others(b, 2)); if (b.history[0].q2.ok) same(others(a, 3), others(b, 3));
});
await test('予選の相手は周期の中で同じ季（同じ顔ぶれ・同じ名前）、親善は各年', () => {
  let s = start();
  const seen = new Map();
  while (s.phase !== 'cycleEnd') {
    const info = C.currentStep(s), ng = C.nextGame(s);
    if (info.kind === 'qual') { assert.equal(ng.season, 1); const before = seen.get(ng.opp); if (before) assert.equal(before, ng.season); seen.set(ng.opp, ng.season); }
    else assert.equal(ng.season, info.season);
    s = C.applyGame(s, C.simGame(s, 150));
  }
});
await test('暫定案（fmt なし）のセーブはその周期を旧い決まりで終え、次の周期から2段になる', () => {
  let s = start();
  delete s.run.fmt; // D-5 の形
  assert.equal(C.isLegacy(s), true); assert.equal(C.currentStep(s).kind, 'qual'); same(unpack(pack(s)), s);
  s = C.simCycle(s, 150);
  assert.equal(s.run.qual.length, 6); assert.equal(s.run.fmt, undefined); assert.equal(s.history[0].q2, undefined);
  assert.equal(C.qualTable(s).table.length, 4); same(unpack(pack(s)), s);
  const next = C.startNextCycle(s);
  assert.equal(next.run.fmt, 2); assert.equal(C.currentStep(next).kind, 'friendly');
  assert.equal(C.simCycle(next, 150).history[1].q2.ok, true);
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
  assert.ok([2, 3].flatMap((st) => C.qualGroup(11, 1, st)).every((g) => g.id !== 'jpn' && g.conf === 'AFC'));
  assert.throws(() => assertNational({ ...a, run: { ...a.run, qual: Array(17).fill({ score: [0, 0] }) } }), /壊れています/);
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
  assert.equal(h.digest('hex').slice(0, 16), B65_DIGEST);
});
// ── 招集の都度化（SHO 2026-12-12）──
const stepTo = (s, kind) => { while (C.currentStep(s) && C.currentStep(s).kind !== kind) s = C.simStep(s, 150); return s; };
await test('おまかせ: どの窓でも条件を満たし、同じ入力で毎回同じ（W杯は26人・GK3人以上）', () => {
  const s = newNational(5, { mode: 'history', managerName: '試験' });
  for (const kind of Object.keys(CALL_RULES)) {
    const ids = autoCall(s.pool, kind), again = autoCall(s.pool, kind);
    assert.equal(squadProblem(s.pool, ids, kind), null, kind); assert.deepEqual(ids, again);
    assert.equal(ids.length, CALL_RULES[kind].max);
  }
  assert.equal(ruleOf(s.pool, 'wc').min, 26); assert.equal(ruleOf(s.pool, 'ac').gk, 3); assert.equal(ruleOf(s.pool, 'qual').gk, 2);
  assert.match(squadProblem(s.pool, autoCall(s.pool, 'friendly').slice(0, 25), 'wc'), /あと1人/);
});
await test('B263 おまかせは前回を優先し、大きな力の差では入れ替える', () => {
  const s = newNational(5, { mode: 'history', managerName: '試験' });
  const context = { seed: 1, key: '1:1' }, first = autoCall(s.pool, 'qual', { seed: 1, key: '1:0' });
  const normal = autoCall(s.pool, 'qual', context), preferred = autoCall(s.pool, 'qual', context, first);
  assert.ok(preferred.filter((id) => first.includes(id)).length > normal.filter((id) => first.includes(id)).length);
  assert.equal(squadProblem(s.pool, preferred, 'qual'), null);
  assert.deepEqual(preferred, autoCall(s.pool, 'qual', context, first));
  const all = squadPool(s), weak = all.filter((p) => p.play.mainPosition === 'FW' && !normal.includes(p.id)).sort((a,b) => a.play.ab.reduce((x,y) => x+y,0) - b.play.ab.reduce((x,y) => x+y,0))[0];
  assert.ok(weak);
  assert.ok(!autoCall(s.pool, 'qual', context, [weak.id]).includes(weak.id));
});
await test('ランダム招集: 同じ種・回数で再現し、候補順と無関係。4枠・同一人物1枚の条件を守る', () => {
  const s = newNational(5, { mode: 'history', managerName: '試験' });
  const positions = new Map(squadPool(s).map((p) => [p.id, p.play.mainPosition]));
  const groups = [['GK'], ['CB', 'LB', 'RB'], ['DM', 'CM', 'AM'], ['LW', 'RW', 'FW']];
  for (const kind of Object.keys(CALL_RULES)) {
    const lot = { seed: s.seed, key: '1:0', draw: 0 };
    const first = randomCall(s.pool, kind, lot);
    assert.deepEqual(randomCall(unpack(pack(s)).pool, kind, JSON.parse(JSON.stringify(lot))), first);
    assert.deepEqual(randomCall({ ...s.pool, cardIds: [...s.pool.cardIds].reverse() }, kind, lot), first);
    for (let draw = 0; draw < 40; draw++) {
      const ids = randomCall(s.pool, kind, { ...lot, draw });
      assert.equal(squadProblem(s.pool, ids, kind), null);
      assert.deepEqual(groups.map((group) => ids.filter((id) => group.includes(positions.get(id))).length), [3, 8, 8, 7]);
    }
  }
});
await test('ランダム招集: 候補不足を表示し、小さいプールでもおまかせの名簿は確定できる', () => {
  const players = squadPool(newNational(5, { mode: 'history' }));
  const successPlayers = [players.find((p) => p.play.mainPosition === 'GK'),
    ...players.filter((p) => p.play.mainPosition !== 'GK').slice(0, 22)];
  const s = newNational(5, { mode: 'success', successPlayers });
  assert.match(randomCallProblem(s.pool), /GKがあと2人必要/);
  assert.equal(randomCall(s.pool, 'wc', { seed: s.seed, key: '1:13', draw: 0 }), null);
  const ids = autoCall(s.pool, 'wc');
  assert.equal(ids.length, 23);
  assert.equal(squadProblem(s.pool, ids, 'wc'), null);
});
await test('ランダム招集: 各枠の候補数が足りても、同一人物の取り合いで成立しない場合を判別する', () => {
  const s = newNational(5, { mode: 'history' });
  const positions = [['GK'], ['CB', 'LB', 'RB'], ['DM', 'CM', 'AM'], ['LW', 'RW', 'FW']];
  const people = new Map();
  for (const p of squadPool(s)) {
    const person = personKey(cardById(p.id));
    if (!people.has(person)) people.set(person, new Map());
    people.get(person).set(positions.findIndex((group) => group.includes(p.play.mainPosition)), p.id);
  }
  const cross = [...people.values()].find((groups) => groups.size > 1);
  const cardIds = Object.values(RANDOM_CALL_QUOTAS).flatMap((quota, group) => {
    const singles = [...people.values()].filter((groups) => groups.size === 1 && groups.has(group)).map((groups) => groups.get(group));
    const ids = cross.has(group) ? [cross.get(group), ...singles.slice(0, quota - 1)] : singles.slice(0, quota);
    assert.equal(ids.length, quota);
    return ids;
  });
  assert.equal(randomCallProblem({ ...s.pool, cardIds }), '重複なしで26人そろいません');
});
await test('ランダム招集: 枠をまたぐ人を含む全割り当てと順位が一対一に対応する', () => {
  for (const [eligible, quotas] of [
    [[[0, 1], [0], [1], [1, 2], [2]], [1, 1, 1]],
    [[[0, 1], [0, 2], [1, 2], [0], [1], [2]], [2, 1, 1]],
    [[[0, 1], [0, 1], [0, 1], [2], [2]], [2, 2, 1]],
  ]) {
    const exhaustive = new Set();
    const visit = (person, slots, assignments) => {
      if (person === eligible.length) {
        if (slots.every((count, i) => count === quotas[i])) exhaustive.add(JSON.stringify(assignments));
        return;
      }
      visit(person + 1, slots, assignments);
      for (const g of eligible[person]) {
        slots[g]++;
        visit(person + 1, slots, [...assignments, [person, g]]);
        slots[g]--;
      }
    };
    visit(0, quotas.map(() => 0), []);
    const lottery = callAssignments(eligible, quotas);
    assert.equal(lottery.count, BigInt(exhaustive.size));
    for (let rank = 0n; rank < lottery.count; rank++) assert(exhaustive.delete(JSON.stringify(lottery.at(rank))));
    assert.equal(exhaustive.size, 0);
  }
});
await test('ランダム招集: 2^53を超える順位を整数で扱い、範囲外の乱数を引き直す', () => {
  const eligible = [0, 1, 2, 3].flatMap((g) => Array.from({ length: 32 }, () => [g]));
  const quotas = [3, 8, 8, 7];
  const lottery = callAssignments(eligible, quotas);
  assert(lottery.count > BigInt(Number.MAX_SAFE_INTEGER));
  const groupsAt = (rank) => quotas.map((_, g) => lottery.at(rank).filter((entry) => entry[1] === g).length);
  assert.deepEqual(groupsAt(lottery.count - 1n), quotas);
  const words = [7, 6];
  assert.equal(callRandomBelow(3n, () => words.shift()), 2n);
  assert.equal(words.length, 0);
  const wide = [0x200000, 7];
  assert.equal(callRandomBelow((1n << 54n) - 1n, () => wide.shift()), (1n << 53n) + 7n);
});
await test('窓ごとの招集: 最初の試合の前だけ変えられ、記録（calls）と直近の名簿（squad）に残る', () => {
  let s = start();
  const first = C.rosterIds(s), key0 = C.callKey(s);
  assert.deepEqual(s.calls[key0], s.squad); assert.equal(C.callMade(s), true); assert.equal(C.canCall(s), true);
  const alt = autoCall(s.pool, 'wc').slice(0, 23); assert.notDeepEqual(alt, first);
  const c = C.confirmCall(s, alt); assert.deepEqual(c.calls[key0], alt); assert.deepEqual(c.squad, alt); same(unpack(pack(c)), c);
  s = C.applyGame(c, C.simGame(c));
  assert.equal(C.canCall(s), false); assert.throws(() => C.confirmCall(s, first), /始まっています/);
  assert.deepEqual(s.calls[key0], alt);
  s = C.simStep(s); // 窓が終わる → 次の窓は未招集。前回の名簿を引き継いで見える
  assert.equal(C.callMade(s), false); assert.deepEqual(C.rosterIds(s), alt); assert.equal(C.canCall(s), true);
  assert.throws(() => C.confirmCall(s, alt.slice(0, 5)), /あと/);
});
await test('簡易（1試合・段・周期）は前回の名簿のまま進み、窓ごとの記録が残る。W杯の条件に合わない名簿はおまかせで補う', () => {
  const s0 = start(), s = C.simCycle(s0, 138);
  assert.equal(s.phase, 'cycleEnd');
  const keys = Object.keys(s.calls); assert.ok(keys.length >= 13, `窓の数ぶん記録がある（${keys.length}）`);
  for (const [k, ids] of Object.entries(s.calls)) { const step = C.TIMELINE[Number(k.split(':')[1])]; assert.equal(squadProblem(s.pool, ids, step.kind), null, k); }
  const w = stepTo(C.beginCycle(setSquad(newNational(11, { mode: 'history', managerName: 'x' }), squadOf(newNational(11, { mode: 'history', managerName: 'x' })))), 'qual');
  assert.ok(w.calls['1:0']); // 23人の名簿は W杯（26人）の条件に合わない
  const wc = stepTo(w, 'wc'); assert.ok(C.currentStep(wc), '強さ150なら予選を通る（試験の前提）'); assert.equal(C.rosterIds(wc).length, 26); assert.equal(squadProblem(wc.pool, C.rosterIds(wc), 'wc'), null);
});
await test('旧形式のセーブ（squad だけ・calls なし）を読め、続けられる。pack/unpack で変わらない', () => {
  const s = start(), old = structuredClone(s); delete old.calls;
  const loaded = unpack(pack(old)); assert.equal(loaded.calls, undefined); same(loaded, old);
  assert.deepEqual(C.rosterIds(loaded), old.squad); assert.equal(C.callMade(loaded), false);
  const done = C.simCycle(loaded, 130); assert.equal(done.phase, 'cycleEnd'); assert.ok(done.calls);
  // 試合の強さは、名簿が同じなら calls の有無で変わらない
  assert.equal(C.ownStrength(loaded), C.ownStrength(s));
});
await test('招集の記録の検査: 形が不正・知らない選手・同じ人2枚・先の周期は壊れている扱い', () => {
  const s = start(), ids = s.squad;
  assert.throws(() => assertNational({ ...s, calls: [] }), /壊れています/);
  assert.throws(() => assertNational({ ...s, calls: { x: ids } }), /壊れています/);
  assert.throws(() => assertNational({ ...s, calls: { '2:0': ids } }), /壊れています/);
  assert.throws(() => assertNational({ ...s, calls: { '1:0': [...ids.slice(1), 'nobody'] } }), /壊れています/);
  assert.throws(() => assertNational({ ...s, calls: { '1:0': ids.slice(0, 5) } }), /壊れています/);
  assert.ok(pickBlock(s.pool, ids, 'wc9999-99', 'wc') !== undefined);
});
await test('保存→読込→続行が一致する（窓ごとの招集を含む）', async () => {
  const store = createNationalStore(fakeIdb());
  let s = start(21); s = C.confirmCall(s, autoCall(s.pool, 'qual')); s = C.applyGame(s, C.simGame(s));
  await store.save(s, 'manual1'); const back = await store.load('manual1'); same(back, s);
  same(C.simStep(back, 133), C.simStep(s, 133));
});

const viewOf = (s) => { const by = new Map(squadPool(s).map((p) => [p.id, p])); return ntView(s, C.rosterIds(s).map((id) => by.get(id))); };
await test('戦術: 設定の無いセーブの試合入力は今まで（4-4-2・標準）と同じで、ベース戦術の初期値もその先発', () => {
  const s = start(31), a = prepareCycleMatch(s), view = viewOf(s), setup = baseTactics(view), b = teamInput(view, setup);
  assert.equal(s.tactics, undefined);
  assert.equal(a.input.teams[0].formation, '4-4-2');
  same(b.team.players.map((p) => [p.id, p.ab]), a.input.teams[0].players.map((p) => [p.id, p.ab]));
  same(b.ids.bench, a.input.teams[0].bench.map((p) => p.id));
});
await test('戦術: 保存→読込で残り、試合の入力に反映され、招集で外れた選手は埋める。簡易の結果は変わらない', () => {
  const s = start(32), view = viewOf(s), setup = baseTactics(view), star = setup.selection[9];
  const tactics = saveTactics(view, { ...setup, formation: '4-3-3', tactics: { ...setup.tactics, line: 1 }, instr: { [star]: { shoot: 1 } } });
  const next = unpack(pack(assertNational({ ...s, tactics })));
  same(next.tactics, tactics);
  const m = prepareCycleMatch(next);
  assert.equal(m.input.teams[0].formation, '4-3-3');
  assert.equal(m.input.teams[0].tactics.line, 1);
  assert.equal([...m.input.teams[0].players, ...m.input.teams[0].bench].find((p) => p.id === star).instr.shoot, 1);
  run(createMatch(m.input));
  same(C.simGame(next), C.simGame(s));
  // その選手を外して招集し直す: 先発は埋まり、個人指示の記録は残る
  const others = squadPool(next).filter((p) => !C.rosterIds(next).includes(p.id));
  const gone = others.map((p) => C.rosterIds(next).map((id) => (id === star ? p.id : id))).find((ids) => !squadProblem(next.pool, ids, 'friendly'));
  const changed = C.confirmCall(next, gone), view2 = viewOf(changed), setup2 = baseTactics(view2);
  assert.ok(!setup2.selection.includes(star) && setup2.selection.length === 11 + Math.min(15, C.rosterIds(changed).length - 11) && setup2.selection.every(Boolean));
  assert.equal(saveTactics(view2, setup2).presets[0].instr[star].shoot, 1);
  assert.throws(() => assertNational({ ...s, tactics: { presets: [], lineup: {} } }), /戦術/);
});

await test('歴代戦術8件: 13項目・6局面・個人指示が下書き、代表の保存、試合入力まで届く', () => {
  const s = start(33), view = viewOf(s), base = baseTactics(view), KEYS = TACTICS.map(({ key }) => key);
  const other = base.selection[9];
  const prior = {
    ...base, tactics: { ...Object.fromEntries(KEYS.map(key => [key, 1])), late: 2 },
    shape: formationShape('4-4-2'), roles: { 9: 'A' }, zones: {}, zones10: {},
    instr: { [other]: { shoot: 1 } }, setp: { ck: 4, ckStyle: 'short' }, plan: [],
  };
  const expected = [[1998, '3-5-2', '3-4-1-2'], [2002, '3-5-2', '3-4-1-2'], [2006, '4-3-1-2', '4-2-2-2'], [2010, '4-1-4-1'],
    [2014, '4-2-3-1'], [2018, '4-2-3-1'], [2022, '3-4-2-1'], [2026, '3-4-2-1']];
  assert.equal(NATIONAL_HISTORICAL_TACTICS.length, expected.length);
  assert.equal(new Set(NATIONAL_HISTORICAL_TACTICS.map(({ zones }) => JSON.stringify(zones))).size, 8);
  assert.equal(new Set(NATIONAL_HISTORICAL_TACTICS.map(({ tactics }) => JSON.stringify(tactics))).size, 8);
  const before = structuredClone(prior);
  for (const [i, [year, formation, freeName]] of expected.entries()) {
    const entry = NATIONAL_HISTORICAL_TACTICS[i];
    assert.equal(entry.id, `jpn-wc-${year}`); assert.equal(entry.year, year); assert.equal(entry.formation, formation);
    assert.match(entry.name, new RegExp(`^${year} .+（.+）$`)); assert.ok(entry.name.length <= 24);
    assert.deepEqual(Object.keys(entry.tactics).sort(), [...KEYS].sort());
    assert.equal(entry.shape === undefined, freeName === undefined || year >= 2022);
    if (entry.shape) assert.equal(shapeName(checkShape(entry.shape)), freeName);
    assert.ok(entry.sources.length >= 3 && ['高', '中', '低'].includes(entry.confidence));
    for (const withInstr of [false, true]) {
      const { setup, warning } = previewClassicTactic(entry, 'national', prior, withInstr);
      const instr = structuredClone(prior.instr);
      if (withInstr) for (const [slot, v] of Object.entries(entry.instrBySlot)) instr[prior.selection[slot]] = { ...(instr[prior.selection[slot]] ?? {}), ...v };
      const manual = { ...prior, formation, shape: entry.shape, tactics: { ...entry.tactics, late: 2 }, zones: entry.zones, zones10: undefined, roles: undefined, instr };
      assert.equal(warning, ''); assert.deepEqual(setup, manual); assert.deepEqual(prior, before);
      const reloaded = unpack(pack(assertNational({ ...s, tactics: saveTactics(view, setup) })));
      const matchTeam = prepareCycleMatch(reloaded).input.teams[0];
      assert.deepEqual(matchTeam, prepareCycleMatch({ ...s, tactics: saveTactics(view, manual) }).input.teams[0]);
      assert.equal(matchTeam.formation, formation); assert.deepEqual(matchTeam.shape, entry.shape);
      assert.deepEqual(matchTeam.zones, entry.zones); assert.deepEqual(matchTeam.tactics, manual.tactics);
      if (withInstr) for (const [slot, v] of Object.entries(entry.instrBySlot)) for (const [k, x] of Object.entries(v)) assert.equal(matchTeam.players[slot].instr[k], x);
    }
  }
});

await test('観戦中の操作: 何もしなければ同じ結果。CPU の途中交代にも主将の下駄が効き、手で交代したあとは自校の CPU 交代をしない', () => {
  const base = start(31), by = new Map(squadPool(base).map((p) => [p.id, p]));
  checkChanceWatch(() => createRunner(prepareCycleMatch(base)), (r, t, stops, trail) => r.advance(t, trail));
  const cap = C.rosterIds(base).find((id) => boostOf(by.get(id)) > 0), s = setCaptain(base, cap);
  const MIN = 1200, subsOf = (input) => input.changes.filter((c) => c.type === 'sub' && c.k === 0);
  const play = (state, ops) => { const m = prepareCycleMatch(state), r = createRunner(m); r.advance(0); r.advance(10 * MIN); ops?.(r, m); r.advance(); return { m, r, out: r.result() }; };
  // 同じ入力なら同じ結果（操作の受け口を足しても進め方は変わらない）
  same(play(base).out, play(base).out);
  const auto = play(s), mine = subsOf(auto.r.session.input);
  assert.ok(mine.length > 0, '自校の CPU 交代が無く確かめられない');
  const positions = slotPositions(auto.m.input.teams[0].formation), roster = new Map(auto.m.rosters[0].map((p) => [p.id, p]));
  for (const c of mine) {
    const p = auto.r.session.input.teams[0].bench[c.bench];
    same(p.ab, boostAb(matchAbilities(roster.get(p.id), positions[c.slot]), auto.m.boost));
  }
  const manual = play(s, (r) => r.intervene('sub', { slot: 9, bench: 3 }));
  same(subsOf(manual.r.session.input).map((c) => [c.slot, c.bench]), [[9, 3]]);
  const sub = manual.r.session.input.teams[0].bench[3];
  same(sub.ab, boostAb(matchAbilities(roster.get(sub.id), positions[9]), manual.m.boost));
  // 指示の変更だけなら自校の CPU 交代は続く
  const tac = play(s, (r) => r.intervene('tactics', { tactics: { ...r.session.input.teams[0].tactics, line: 1 } }));
  assert.ok(subsOf(tac.r.session.input).length > 0);
});

await test('背番号: 招集した中で重ならず、重ならない人は元のまま。能力の高い方が残り、試合の入力も同じ番号', () => {
  const s = start(33), ids = autoCall(s.pool, 'wc'), by = new Map(squadPool(s).map((p) => [p.id, p])), squad = ids.map((id) => by.get(id));
  const no = shirtNumbers(squad), count = (n) => squad.filter((p) => p.play.no === n).length;
  assert.equal(new Set(no.values()).size, squad.length);
  assert.ok(squad.some((p) => count(p.play.no) > 1), '重複の無い名簿では確かめられない');
  for (const p of squad) {
    if (count(p.play.no) === 1) assert.equal(no.get(p.id), p.play.no);
    if (no.get(p.id) !== p.play.no) {
      assert.ok(overall(squad.find((q) => no.get(q.id) === p.play.no)) >= overall(p));
      if (p.play.mainPosition !== 'GK') assert.notEqual(no.get(p.id), 1);
    }
    assert.ok(no.get(p.id) >= 1 && no.get(p.id) <= 26);
  }
  same([...shirtNumbers([...squad].reverse())].sort(), [...no].sort());
  const t = start(34), m = prepareCycleMatch(t), team = m.input.teams[0], all = [...team.players, ...team.bench];
  assert.equal(new Set(all.map((p) => p.no)).size, all.length);
  const view = viewOf(t);
  for (const p of all) assert.equal(view.persons[p.id].play.no, p.no);
});
await test('主将: 項目の無いセーブは読めて主将なし。指名は保存→読込で残り、知らないIDは読めない', () => {
  const s = start(35), id = s.squad[3];
  assert.equal(s.captain, undefined);
  const named = setCaptain(s, id);
  same(unpack(pack(named)), named);
  assert.equal(named.version, s.version);
  same(setCaptain(named, null), s);
  assert.throws(() => setCaptain(s, 'wc9999-01'), /主将/);
});
await test('主将: 戦う試合の自チームの判断などだけ上がり（決定的）、招集外・主将なしは同じ入力。簡易の結果は不変', () => {
  const s = start(36), base = prepareCycleMatch(s), by = new Map(squadPool(s).map((p) => [p.id, p]));
  const id = s.squad.find((x) => boostOf(by.get(x)) > 0), named = setCaptain(s, id), m = prepareCycleMatch(named);
  same(m, prepareCycleMatch(named));
  assert.notEqual(JSON.stringify(m.input.teams[0]), JSON.stringify(base.input.teams[0]));
  same(m.input.teams[1], base.input.teams[1]);
  same(m.input.teams[0], withCaptain(base.input.teams[0], boostOf(by.get(id))));
  const out = [...by.keys()].find((x) => !s.squad.includes(x));
  same(prepareCycleMatch(setCaptain(s, out)).input, base.input);
  same(C.simStep(named, 150), { ...C.simStep(s, 150), captain: id });
  const tactics = saveTactics(viewOf(s), baseTactics(viewOf(s)));
  const a = prepareCycleMatch(assertNational({ ...s, tactics })), b = prepareCycleMatch(assertNational({ ...named, tactics }));
  same(b.input.teams[0], withCaptain(a.input.teams[0], boostOf(by.get(id))));
  run(createMatch(m.input));
});

console.log(`日本代表周期: ${passed}件 OK`);
