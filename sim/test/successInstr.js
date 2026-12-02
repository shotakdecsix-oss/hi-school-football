// サクセス: 試合中の個人指示の変更（第8回）。変更→保存→復元・再生で同じ／不正値の拒否／吹き出しの有効化と回数
import assert from 'node:assert/strict';
import { newSuccess, joinClub, advanceWeek } from '../success/state.js';
import { prepareMatch, createMatchRunner, runMatch } from '../success/match.js';
import { checkSuccess } from '../success/check.js';
import { pack, serialize, deserialize } from '../success/save.js';
import { HERO_ID } from '../success/player.js';
import { MatchSession } from '../matchSession.js';
import { CUE, INSTRC } from '../../engine/cue.js';
import { seedWhere } from './seedSearch.js';

async function test(name, fn) { await fn(); console.log(`OK successInstr: ${name}`); }
const joined = (seed) => { const s = newSuccess(seed); return joinClub(s, s.offers[0].id); };
const starter = () => joined(seedWhere(1, (seed) => prepareMatch(joined(seed)).status === 'start', { max: 500, label: 'start' }));
const heroSlot = (p) => p.input.teams[0].players.findIndex((x) => x.id === HERO_ID);
const INSTR = { stay: 1, shoot: 1, free: 1, mark: 3 };
// 途中（前半の終わりごろ）で指示を替え、最後まで進める
function playWithChange(prepared, instr, at = 20000) {
  const runner = createMatchRunner(prepared);
  runner.advance(at);
  runner.session.instr(heroSlot(prepared), instr);
  runner.advance(Infinity);
  return runner;
}

await test('途中で変更→最初の入力に足して計算し直しても、記録を再生しても同じ試合（保存→復元）', () => {
  const s = starter(), prepared = prepareMatch(s), runner = playWithChange(prepared, INSTR);
  const change = runner.session.input.changes.find((c) => c.type === 'instr');
  assert.ok(change && change.slot === heroSlot(prepared) && change.k === 0 && change.t >= 20000);
  // worker と同じ: 変更を最初の入力に足して最初から計算
  const again = { ...prepared, input: { ...prepared.input, changes: [...prepared.input.changes, change] } };
  const full = runMatch(again), viewed = runner.result();
  assert.equal(full.replay.check, viewed.replay.check);
  assert.deepEqual(full.score, viewed.score);
  // 結果に instr の変更が記録され、その記録（最初の入力 + changes）の再生で同じ
  assert.ok(full.replay.input.changes.some((c) => c.type === 'instr'));
  const replay = new MatchSession(JSON.parse(JSON.stringify(full.replay.input)), { day: prepared.day });
  replay.advance(Infinity);
  assert.equal(replay.result().check, full.replay.check);
  // 保存の検査が受け入れ、保存→読み込みでも同じ
  const next = advanceWeek(s, { season: prepared.season, round: prepared.round, plan: prepared.plan, score: full.score, hero: full.hero, replay: full.replay }).state;
  assert.deepEqual(checkSuccess(next), []);
  assert.ok(next.lastMatch.input.changes.some((c) => c.type === 'instr'));
  const loaded = deserialize(serialize(pack(next)));
  assert.deepEqual(checkSuccess(loaded), []);
  assert.deepEqual(loaded.lastMatch.input.changes, next.lastMatch.input.changes);
  // 指示を解除（null）も記録できる
  const off = playWithChange(prepared, null);
  assert.equal(off.session.input.changes.find((c) => c.type === 'instr').instr, null);
});

await test('保存の検査: 不正な instr の変更は受け入れない', () => {
  const s = starter(), prepared = prepareMatch(s), full = runMatch(prepared);
  const state = (change) => advanceWeek(s, { season: prepared.season, round: prepared.round, plan: prepared.plan, score: full.score, hero: full.hero,
    replay: { ...full.replay, input: { ...full.replay.input, changes: [...full.replay.input.changes, change] } } }).state;
  assert.deepEqual(checkSuccess(state({ t: 100, k: 0, type: 'instr', slot: 3, instr: { stay: 1, mark: 2 } })), []);
  assert.deepEqual(checkSuccess(state({ t: 100, k: 0, type: 'instr', slot: 3, instr: null })), []);
  for (const bad of [{ stay: 2 }, { mark: 11 }, { mark: 1.5 }, { free: -1.1 }]) assert.notDeepEqual(checkSuccess(state({ t: 100, k: 0, type: 'instr', slot: 3, instr: bad })), [], JSON.stringify(bad));
  assert.notDeepEqual(checkSuccess(state({ t: 100, k: 0, type: 'instr', slot: 11, instr: null })), []);
  assert.notDeepEqual(checkSuccess(state({ t: 100, k: 0, type: 'instr', slot: 3 })), []); // instr が無い（null と省略は別の記録）
});

await test('不正値は例外で、入力は変わらない', () => {
  const prepared = prepareMatch(starter()), runner = createMatchRunner(prepared);
  runner.advance(3000);
  const before = JSON.stringify(runner.session.input);
  for (const [slot, bad] of [[5, { stay: 2 }], [5, { shoot: -1.01 }], [5, { free: NaN }], [5, { mark: 11 }], [5, { mark: -1 }], [5, { mark: 2.5 }], [11, null], [-1, null], [1.5, null]]) {
    assert.throws(() => runner.session.instr(slot, bad), undefined, JSON.stringify([slot, bad]));
  }
  assert.equal(JSON.stringify(runner.session.input), before);
  runner.advance(Infinity); // 例外のあとも試合は続けられる
  assert.ok(runner.result().score.length === 2);
});

await test('吹き出し: サクセスの試合では有効。指示ごとの吹き出し（CUE.INSTR）が出て、主人公の記録に入る', () => {
  const prepared = prepareMatch(starter());
  const cues = playWithChange(prepared, { stay: -1, shoot: -1, free: 1, mark: 3 }, 0).result().hero.cues.filter((c) => c[1] === CUE.INSTR);
  assert.ok(cues.length > 0, '吹き出しが出る');
  assert.ok(cues.every((c) => c[2] >= INSTRC.SHOOT && c[2] <= INSTRC.KEEP));
  // 指示なしでは出ない
  assert.equal(runMatch(prepareMatch(starter(), { instr: null })).hero.cues.filter((c) => c[1] === CUE.INSTR).length, 0);
});

await test('吹き出しの回数（1試合・主人公1人。数えるだけ）', () => {
  const NAMES = Object.fromEntries(Object.entries(INSTRC).map(([k, v]) => [v, k]));
  const total = {}, games = 6;
  for (let g = 0; g < games; g++) {
    const s = joined(seedWhere(1 + 40 * g, (seed) => prepareMatch(joined(seed)).status === 'start', { max: 500, label: 'start' }));
    for (const instr of [{ stay: 1 }, { stay: -1 }, { shoot: 1 }, { shoot: -1 }, { free: 1 }, { free: -1 }, { mark: 3 }]) {
      const prepared = prepareMatch(s, { instr }), r = runMatch(prepared);
      const min = r.hero.min;
      for (const c of r.hero.cues) if (c[1] === CUE.INSTR) { const key = `${JSON.stringify(instr)}→${NAMES[c[2]]}`; (total[key] ??= { n: 0, min: 0 }).n++; }
      for (const k of Object.keys(total)) if (k.startsWith(JSON.stringify(instr))) total[k].min += min;
    }
  }
  console.log(`  吹き出し回数（${games}試合・指示ごと。出場時間あたり）:`);
  for (const [k, v] of Object.entries(total)) console.log(`    ${k}: 計${v.n}回 / ${games}試合 = ${(v.n / games).toFixed(1)}回/試合`);
});
