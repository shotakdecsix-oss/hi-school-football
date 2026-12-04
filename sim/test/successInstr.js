// サクセス: 試合中の個人指示の変更（第8回）。変更→保存→復元・再生で同じ／不正値の拒否／吹き出しの有効化と回数
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { prepareMatch, createMatchRunner, runMatch } from '../success/match.js';
import { checkSuccess } from '../success/check.js';
import { pack, serialize, deserialize } from '../success/save.js';
import { HERO_ID } from '../success/player.js';
import { MatchSession } from '../matchSession.js';
import { matchFacts, fruits } from '../success/judge.js';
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

// ── 成果の判定（judge.js）: 吹き出し CUE.INSTR のあとの結果を数える ──
const MIN = 1200;
const made = (events = [], { cues = [], stats = {} } = {}) => matchFacts({ events: [...events, [90 * MIN, 5, 0, 0]].sort((a, b) => a[0] - b[0]), cues, stats, spell: { slot: 9, from: 0, to: Infinity }, min: 90 });
const shot = (t, who = 9) => [t, 2, 0, who, 0.2, 30, 0, 0, 0.1];
const ic = (t, code) => [t, CUE.INSTR, code, 0];
const tackle = (t) => [t, CUE.RESULT, 1, 0];
await test('判定: 指示ごとの数え方（吹き出しのあとの結果。出ただけでは数えない）', async () => {
  const { RESC } = await import('../../engine/cue.js');
  const tk = (t) => [t, CUE.RESULT, RESC.TACKLE, 0];
  // 前に残る: 吹き出しのあと15秒以内の本人のシュート
  assert.deepEqual(fruits('instr_forward', made([shot(150)], { cues: [ic(100, INSTRC.STAY_FWD)] }), { instr: null }), [150]);
  assert.deepEqual(fruits('instr_forward', made([shot(100 + 20 * 20 + 10)], { cues: [ic(100, INSTRC.STAY_FWD)] }), { instr: null }), []);
  assert.deepEqual(fruits('instr_forward', made([shot(150, 8)], { cues: [ic(100, INSTRC.STAY_FWD)] }), { instr: null }), []); // 味方のシュートは数えない
  // 後ろに残る: 吹き出しのあとに奪った・止めた
  assert.deepEqual(fruits('instr_back', made([], { cues: [ic(100, INSTRC.STAY_BACK), tk(160)] }), { instr: null }), [160]);
  assert.deepEqual(fruits('instr_back', made([], { cues: [ic(100, INSTRC.STAY_BACK), tk(160 + 400)] }), { instr: null }), []);
  // 自由に動く: 吹き出しのあとの本人のシュート
  assert.deepEqual(fruits('instr_free', made([shot(150)], { cues: [ic(100, INSTRC.FREE)] }), { instr: null }), [150]);
  // 撃つ: 吹き出しのあとの枠内シュート（従来どおり）
  assert.deepEqual(fruits('instr_shoot', made([shot(110), [115, 6, 1]], { cues: [ic(100, INSTRC.SHOOT)] }), { instr: null }), [110]);
  assert.deepEqual(fruits('instr_shoot', made([shot(300), [305, 6, 1]], { cues: [ic(100, INSTRC.SHOOT)] }), { instr: null }), []); // 3秒より後は数えない
  // マンマーク: 付いていった場面から7分、相手にシュートを打たせなかった。回数だけでは数えない
  const opp = (t) => [t, 2, 1, 12, 0.2, 30, 0, 0, 0.1];
  assert.deepEqual(fruits('instr_mark', made([], { cues: [ic(100, INSTRC.MARK)] }), { instr: { mark: 3 } }), [100]);
  assert.deepEqual(fruits('instr_mark', made([opp(100 + 7 * MIN)], { cues: [ic(100, INSTRC.MARK)] }), { instr: { mark: 3 } }), [], '7分ちょうどまでが窓');
  assert.deepEqual(fruits('instr_mark', made([opp(100 + 7 * MIN + 1)], { cues: [ic(100, INSTRC.MARK)] }), { instr: { mark: 3 } }), [100], '7分より後のシュートは関係ない');
  assert.deepEqual(fruits('instr_mark', made([opp(5000)], { cues: [ic(100, INSTRC.MARK)] }), { instr: { mark: 3 } }), [], '7分のうちに打たれたら成果にならない');
  const three = [ic(100, INSTRC.MARK), ic(40000, INSTRC.MARK), ic(80000, INSTRC.MARK)];
  assert.deepEqual(fruits('instr_mark', made([opp(5000), opp(41000), opp(81000)], { cues: three }), { instr: { mark: 3 } }), [], '吹き出しが3回出ても、毎回打たれたら成果にならない');
  assert.deepEqual(fruits('instr_mark', made([], { cues: [tk(150)] }), { instr: { mark: 3 } }), [], '吹き出しが無ければ（記録でも）数えない');
});
await test('判定: 試合中に替えた指示も数える・初期指示の絞り込みはしない', () => {
  const f = made([shot(150)], { cues: [ic(100, INSTRC.STAY_FWD)] });
  for (const instr of [null, { free: 1 }, { stay: -1 }, undefined]) assert.deepEqual(fruits('instr_forward', f, { instr }), [150]);
  // 指示も吹き出しも無ければ数えない
  assert.deepEqual(fruits('instr_forward', made([shot(150)], { cues: [tackle(100)] }), { instr: null }), []);
});
await test('判定: 初めからの指示なら、まれな場面は記録でも補う（上限3回）', () => {
  const other = [[50, CUE.RESULT, 1, 0]]; // キューはあるが指示の吹き出しは無い
  assert.equal(fruits('instr_free', made([], { cues: other, stats: { key: 2 } }), { instr: { free: 1 } }).length, 2);
  assert.equal(fruits('instr_free', made([], { cues: other, stats: { key: 2 } }), { instr: null }).length, 0);
  assert.equal(fruits('instr_forward', made([shot(100), shot(5000)], { cues: other }), { instr: { stay: 1 } }).length, 2);
  assert.equal(fruits('instr_mark', made([], { cues: other, stats: {} }), { instr: { mark: 3 }, markSlot: 3 }).length, 0, 'マンマークは記録で補わない');
});
await test('判定: キューが無い試合は、これまでの記録判定にフォールバック', () => {
  const none = (events, stats) => made(events, { cues: [], stats });
  assert.deepEqual(fruits('instr_forward', none([shot(100), shot(900)]), { instr: { stay: 1 } }), [100, 900]);
  assert.deepEqual(fruits('instr_forward', none([shot(100)]), { instr: null }), []);
  assert.equal(fruits('instr_free', none([], { key: 5 }), { instr: { free: 1 } }).length, 3);
  assert.equal(fruits('instr_back', none([], { tklW: 5, int: 1 }), { instr: { stay: -1 } }).length, 2);
  assert.equal(fruits('instr_mark', none([], {}), { instr: { mark: 3 }, markSlot: 3 }).length, 0);
});
await test('判定: つなぐ意識は吹き出しを使わず、記録判定のまま（KEEP は持ち場を守る）', () => {
  const stats = { pas: 40, pasOk: 36 };
  assert.equal(fruits('instr_keep', made([], { cues: [ic(100, INSTRC.KEEP)], stats }), { instr: { shoot: -1 } }).length, 3);
  assert.deepEqual(fruits('instr_keep', made([], { cues: [ic(100, INSTRC.KEEP)], stats }), { instr: null }), [], 'KEEP の吹き出しだけでは数えない');
});
