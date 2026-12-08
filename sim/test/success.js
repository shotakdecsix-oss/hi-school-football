// サクセスモード段階1の土台（sim/success/）の試験。
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { newSuccess, advanceWeek, squad, nextFixture, setTraining } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { SCENES } from '../success/scenes.js';
import { practiced } from '../success/week.js';
import { matchTraits } from '../success/practice.js';
import { MATCH_OFFSET } from '../success/consts.js';
import { AB } from '../../engine/abil.js';
import { createRookie, overall, HERO_POSITIONS, HERO_ID } from '../success/player.js';
import { standings, simpleScore, createSchedule } from '../success/league.js';
import { createOffers } from '../success/offers.js';
import { squadStrength } from '../success/club.js';
import { checkSuccess } from '../success/check.js';
import { pack, unpack, serialize, deserialize, SuccessVersionError } from '../success/save.js';
import { createSuccessStore, DB_NAME } from '../success/store.js';
import { exportSuccess, exportName, readSuccessFile, summarize } from '../success/file.js';
import { P } from '../success/rng.js';
import { THRESH, REQUESTS, TIER, SQUAD_COUNT, GAUGE_MAX, SPARK, VERSION } from '../success/consts.js';
import { sparkHit } from '../success/practice.js';
import { PURPOSE } from '../rng.js';
import { createStore } from '../store.js';
import { newGame } from '../state.js';
import { POSITIONS } from '../players.js';
import { TRAITS } from '../../data/traits.js';
import { J1, J2, J3 } from '../../data/destinations.js';
import { engineAbilities } from '../friendly.js';
import { prepareMatch, runMatch, createMatchRunner, opponentSquad, heroSpell } from '../success/match.js';
import { heroState } from '../../ui/successHighlight.js';
import { MatchSession } from '../matchSession.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { seedWhere } from './seedSearch.js';
import { getStats } from '../../engine/stats.js';
import { planSubs } from '../success/subs.js';
import { matchFacts, requestMet, fruits } from '../success/judge.js';
import { rating, evaluate, evalReturn } from '../success/rating.js';
import { matchRequest, seasonSummary } from '../success/state.js';
import { CUE, RESC, INSTRC, TRAIT_IDX } from '../../engine/cue.js';
import { ROLES } from '../success/consts.js';
import { SCENES as ALL } from '../success/scenes.js';

async function test(name, fn) { await fn(); console.log(`OK success: ${name}`); }
const season = (seed, options) => {
  let s = newSuccess(seed, options);
  s = joinClub(s, s.offers[0].id);
  while (s.phase === 'season') s = quick(s);
  return s;
};
// エンジンを回さない1週（日程・順位・保存の試験用）。試合の中身は仮の値。
function quick(s, status) {
  const p = prepareMatch(s);
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1],
    hero: { status: status ?? p.status, min: 0, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }).state;
}
const joined = (seed, options) => { const s = newSuccess(seed, options); return joinClub(s, s.offers[0].id); };
// 指定した起用になる入団直後の状態を探す
const withStatus = (status) => joined(seedWhere(1, (seed) => prepareMatch(joined(seed)).status === status, { max: 500, label: status }));
// 試験用の最小の IndexedDB。DB ごとの中身を覗ける。
await test('B32 ファイル: 書き出し→読み込みで一致・gzip なしも可・壊れたファイルは理由つきで弾く', async () => {
  let s = joined(3);
  for (let i = 0; i < 3; i++) s = quick(s);
  const blob = await exportSuccess(s), bytes = new Uint8Array(await blob.arrayBuffer());
  assert.deepEqual([bytes[0], bytes[1]], [0x1f, 0x8b]); // 高校モードの書き出しと同じ gzip
  assert.match(exportName(s), /^サクセス_1季3節\.json\.gz$/);
  assert.deepEqual(await readSuccessFile(new File([blob], 'a.json.gz')), s);
  assert.deepEqual(await readSuccessFile(new File([serialize(s)], 'a.json')), s);
  assert.deepEqual(summarize(s), { name: s.hero.name.join(' '), club: s.club.name, season: 1, round: 3, phase: 'season' });
  const bad = (content, pattern) => assert.rejects(readSuccessFile(new File([content], 'x')), pattern);
  await bad(new Uint8Array([0x1f, 0x8b, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), /読めません/); // gzip の途中が壊れている
  await bad('これはセーブではありません', /JSON ではありません/);
  await bad(JSON.stringify({ format: 'hsf-save', schemaVersion: 1 }), /高校モードのセーブです/);
  await bad(JSON.stringify({ format: 'other' }), /サクセスのセーブではありません/);
  await bad(JSON.stringify({ ...JSON.parse(serialize(s)), version: 99 }), /新しい版/);
  await bad(JSON.stringify(Object.assign(JSON.parse(serialize(s)), { hero: { ...s.hero, eval: 999 } })), /評価が不正/);
  await bad(JSON.stringify({ ...JSON.parse(serialize(s)), hero: null }), /壊れています|不正/);
  await bad(JSON.stringify(Object.assign(JSON.parse(serialize(s)), { round: 5 })), /不正|合いません/);
  await bad('null', /サクセスのセーブではありません/);
  await assert.rejects(readSuccessFile({ size: 40 * 1024 * 1024 }), /大きすぎます/);
  assert.deepEqual(s, joined(3) && s); // 書き出しで状態は変わらない
});
function fakeIdb() {
  const dbs = new Map();
  const open = (name) => {
    const req = {};
    queueMicrotask(() => {
      const fresh = !dbs.has(name);
      if (fresh) dbs.set(name, new Map());
      const stores = dbs.get(name);
      req.result = {
        createObjectStore: (n, { keyPath }) => stores.set(n, { keyPath, rows: new Map() }),
        close() {},
        transaction() {
          const tx = { abort() { tx.aborted = true; } };
          tx.objectStore = (n) => {
            const s = stores.get(n);
            const request = (value) => { const r = {}; queueMicrotask(() => { r.result = value(); r.onsuccess?.(); }); return r; };
            return {
              getAll: () => request(() => structuredClone([...s.rows.values()])),
              get: (key) => request(() => structuredClone(s.rows.get(JSON.stringify(key)))),
              put: (v) => { s.rows.set(JSON.stringify(v[s.keyPath]), structuredClone(v)); },
              delete: (key) => { s.rows.delete(JSON.stringify(key)); },
            };
          };
          setTimeout(() => (tx.aborted ? tx.onabort?.() : tx.oncomplete?.()), 0);
          return tx;
        },
      };
      if (fresh) req.onupgradeneeded?.();
      req.onsuccess();
    });
    return req;
  };
  return { open, dbs };
}

await test('同じシードは同じ結果・元の状態を変えない', () => {
  assert.deepEqual(season(100), season(100));
  assert.notDeepEqual(season(101).league.results, season(100).league.results);
  const offer = newSuccess(5), frozen = structuredClone(offer), s = joinClub(offer, offer.offers[0].id);
  assert.deepEqual(offer, frozen);
  const before = structuredClone(s), first = advanceWeek(s);
  assert.deepEqual(s, before);
  assert.deepEqual(advanceWeek(s), first);
});
await test('高卒ルーキー: 能力32個・上限・成長タイプ・適性・顔の種・指定のポジションと名前', () => {
  for (let seed = 0; seed < 100; seed++) {
    const hero = createRookie(seed), role = hero.play.mainPosition;
    assert.equal(hero.play.ab.length, 32);
    assert.ok(hero.play.ab.every((v, i) => Number.isInteger(v) && v >= 10 && v <= 200 && hero.play.development.ceiling[i] >= v));
    assert.ok(['early', 'normal', 'late'].includes(hero.growth) && hero.pot > 0);
    assert.equal(hero.play.pos[role], 20);
    assert.ok(Number.isInteger(hero.face.seed));
    assert.ok(hero.born < -17 * 365 && hero.born > -20 * 366); // 開始時に18歳
    assert.equal(engineAbilities(hero, role).length, 32);
  }
  for (const position of HERO_POSITIONS) assert.equal(createRookie(1, { position }).play.mainPosition, position);
  assert.throws(() => createRookie(1, { position: 'GK' }));
  for (let seed = 0; seed < 500; seed++) assert.notEqual(createRookie(seed).play.mainPosition, 'GK');
  assert.deepEqual(newSuccess(1, { name: ['試験', '太郎'], position: 'AM' }).hero.name, ['試験', '太郎']);
  assert.deepEqual(createRookie(1, { name: ['試験', '太郎'] }).name, ['試験', '太郎']);
  assert.throws(() => createRookie(1, { position: 'XX' }));
  assert.throws(() => createRookie(1, { name: ['', '太郎'] }));
});
await test('オファー: 2〜3件・J1〜J3・能力が高いほど上の段階が出る', () => {
  const pools = { 1: J3, 2: J2, 3: J1 }, byLevel = [[], [], [], []];
  for (let seed = 0; seed < 600; seed++) {
    const { hero, offers } = newSuccess(seed);
    assert.ok(offers.length >= 2 && offers.length <= 3);
    assert.equal(new Set(offers.map((o) => o.club)).size, offers.length);
    for (const o of offers) assert.ok(pools[o.level].includes(o.club));
    byLevel[offers[0].level].push(overall(hero));
  }
  const avg = (a) => a.reduce((x, y) => x + y) / a.length;
  assert.ok(byLevel[1].length && byLevel[2].length && byLevel[3].length);
  assert.ok(avg(byLevel[1]) < avg(byLevel[2]) && avg(byLevel[2]) < avg(byLevel[3]));
  // 低い能力には J3 だけ、高い能力には J1 が必ず混ざる
  const hero = createRookie(1, { position: 'FW' });
  const at = (v) => { const h = structuredClone(hero); h.play.ab.fill(v); return createOffers(1, h); };
  assert.ok(at(70).every((o) => o.level === TIER.J3 && o.role !== undefined));
  assert.equal(at(140)[0].level, TIER.J1);
});
await test('自クラブ: 25人・ポジションの人数・監督の要求がポジションに合う', () => {
  for (let seed = 0; seed < 60; seed++) {
    const position = HERO_POSITIONS[seed % HERO_POSITIONS.length];
    let s = newSuccess(seed, { position });
    const offer = s.offers[seed % s.offers.length];
    s = joinClub(s, offer.id);
    assert.deepEqual(checkSuccess(s), []);
    const players = squad(s);
    assert.equal(players.length, 25);
    for (const [role, n] of Object.entries(SQUAD_COUNT)) assert.equal(players.filter((p) => p.play.mainPosition === role).length, n);
    assert.equal(new Set(players.map((p) => p.id)).size, 25);
    assert.equal(new Set(players.map((p) => p.play.no)).size, 25);
    assert.equal(new Set(players.map((p) => p.name.join('|'))).size, 25);
    assert.ok(Math.abs(squadStrength(s.club.players) - offer.strength) <= 2);
    assert.ok(REQUESTS[position].includes(s.manager.seasonRequest));
    assert.equal(s.manager.style, offer.style);
    assert.throws(() => joinClub(s, offer.id));
  }
  for (const list of Object.values(REQUESTS)) for (const id of list) assert.ok(id.startsWith('instr_') || Object.hasOwn(TRAITS, id) || (Array.isArray(TRAITS) && TRAITS.some((t) => t.id === id)), id);
});
await test('日程: 38節・全クラブが毎節1試合・各組がホームとアウェーで1回ずつ', () => {
  const schedule = createSchedule(7, 2);
  assert.equal(schedule.length, 38);
  for (const r of schedule) assert.equal(new Set(r.flat()).size, 20);
  assert.equal(new Set(schedule.flat().map((m) => m.join('-'))).size, 380);
  for (let c = 0; c < 20; c++) assert.equal(schedule.flat().filter((m) => m[0] === c).length, 19);
});
await test('38節後の順位表: 勝ち点・得失点の合計が合う', () => {
  for (const seed of [1, 2, 3]) {
    const s = season(seed), table = standings(s.league, s.seed), results = s.league.results.flat();
    assert.equal(s.phase, 'seasonEnd');
    assert.equal(s.clock.day, 21 + 38 * 7);
    assert.equal(results.length, 380);
    const draws = results.filter(([h, a]) => h === a).length, sum = (k) => table.reduce((n, t) => n + t[k], 0);
    assert.equal(sum('points'), (380 - draws) * 3 + draws * 2);
    assert.equal(sum('gf'), sum('ga'));
    assert.equal(sum('gf'), results.reduce((n, [h, a]) => n + h + a, 0));
    assert.equal(sum('win'), sum('loss'));
    assert.ok(table.every((t) => t.played === 38 && t.points === t.win * 3 + t.draw));
    assert.deepEqual(table.map((t) => t.rank), Array.from({ length: 20 }, (_, i) => i + 1));
    assert.equal(nextFixture(s), null);
    assert.throws(() => advanceWeek(s));
  }
});
await test('簡易モデル: 能力差と勝ち点率がエンジンの較正に合う', () => {
  for (const [d, target] of [[1, 0.620], [3, 0.843], [5, 0.917]]) {
    let points = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) {
      const [a, b] = simpleScore(9, `t${d}:${i}`, 100 + d * 10, 100);
      points += a > b ? 3 : a === b ? 1 : 0;
    }
    assert.ok(Math.abs(points / 3 / N - target) < 0.012, `差${d}: ${(points / 3 / N).toFixed(3)}`);
  }
});
await test('保存形式: 途中の保存→復元で一致し、続きも一致・壊れた形と新しい版を拒否', () => {
  let s = newSuccess(31);
  assert.deepEqual(deserialize(serialize(s)), s);
  s = joinClub(s, s.offers[0].id);
  for (let i = 0; i < 16; i++) s = quick(s);
  s = advanceWeek(s).state;
  const loaded = deserialize(serialize(s));
  assert.deepEqual(loaded, s);
  assert.deepEqual(advanceWeek(loaded).state, advanceWeek(s).state);
  assert.throws(() => deserialize(JSON.stringify({ ...s, version: 99 })), /新しい版/);
  assert.throws(() => deserialize(JSON.stringify({ format: 'hsf-save' })), /サクセスのセーブではありません/);
  const bad = structuredClone(s); bad.round = 3;
  assert.throws(() => pack(bad));
});
await test('旧版（版1〜6）のセーブ: 「使えません（版N）」で拒否・元のデータは変えない・新しい版は別の文言', () => {
  let s = joined(31);
  for (let i = 0; i < 5; i++) s = quick(s);
  for (const old of [newSuccess(31), s]) for (const version of [1, 2, 3, 4, 5, 6]) {
    const data = structuredClone(old);
    data.version = version;
    const before = JSON.stringify(data);
    assert.throws(() => deserialize(JSON.stringify(data)), (e) => e instanceof SuccessVersionError && e.schema === version && !e.newer && e.message === `この版のセーブは使えません（版 ${version}）`);
    assert.throws(() => unpack(data), SuccessVersionError);
    assert.equal(JSON.stringify(data), before);
  }
  assert.throws(() => deserialize(JSON.stringify({ ...s, version: VERSION + 1 })), (e) => e instanceof SuccessVersionError && e.newer && /新しい版/.test(e.message));
  assert.throws(() => deserialize(JSON.stringify({ ...s, version: 0 })), /版が不正/);
});
await test('相手クラブ: 主人公なしの25人を毎回同じに生成・強さが合う', () => {
  const s = joined(12);
  for (let i = 0; i < 20; i++) {
    const players = opponentSquad(s, i);
    assert.equal(players.length, 25);
    assert.ok(players.every((p) => p.id !== HERO_ID));
    assert.deepEqual(opponentSquad(s, i), players);
    assert.ok(Math.abs(squadStrength(players) - s.league.clubs[i].strength) <= 2);
  }
});
await test('起用: 先発11・ベンチ7（控えGK）・重複なし・メンバー外が1節続いたら次はベンチ入り', () => {
  let s = withStatus('out'), previous = null;
  for (let i = 0; i < 6; i++) {
    const p = prepareMatch(s);
    for (const t of p.input.teams) {
      assert.equal(t.players.length, 11);
      assert.equal(t.bench.length, 7);
      assert.equal(new Set([...t.players, ...t.bench].map((x) => x.id)).size, 18);
    }
    // 最初はメンバー外。メンバー外が1節続いたら、次の節は必ずベンチ入り（そのあとの起用は怪我・疲労・調子で変わる）
    if (i === 0) assert.equal(p.status, 'out'); else if (previous === 'out') assert.equal(p.status, 'bench', `${i}節`);
    previous = p.status;
    s = quick(s);
  }
});
await test('試合: 交代は5人まで・ベンチの主人公は必ず出る・記録・刻んで進めても同じ・保存した入力で再現', () => {
  const s = withStatus('bench'), prepared = prepareMatch(s), frozen = structuredClone(prepared);
  const played = runMatch(prepared);
  assert.deepEqual(prepared, frozen);
  const { input, events } = played.replay;
  for (const k of [0, 1]) {
    const subs = events.filter((e) => e[1] === 10 && e[2] === k && e[5] === 1);
    assert.ok(subs.length >= 3 && subs.length <= 5, `交代 ${subs.length}`);
    assert.equal(new Set(subs.map((e) => e[4])).size, subs.length);
  }
  const spell = heroSpell(input, events), half = events.find((e) => e[1] === 4)[0];
  assert.ok(spell && spell.from > half);
  assert.ok(spell.from <= half + 43 * 60 * 20, '85分ごろまでに出場'); // 後半の開始から数える（前半の追加時間を含む）
  assert.ok(played.hero.min >= 5 && played.hero.stats.dist > 0);
  assert.ok(played.hero.cues.every((c) => c[0] >= spell.from));
  const runner = createMatchRunner(prepared);
  for (let t = 700; !runner.session.view().finished; t += 1900) { runner.advance(t); runner.session.liveStats(); } // 画面のスタッツは読んでも結果を変えない
  assert.deepEqual(runner.result(), played);
  const shownStats = runner.session.view().stats;
  const replay = new MatchSession(JSON.parse(JSON.stringify(input)), { day: prepared.day });
  const replayed = replay.advance(Infinity);
  assert.equal(replay.result().check, played.replay.check);
  assert.deepEqual(shownStats, replay.finalStats()); // 交代で作り直しても、画面の集計は通しの再生と同じ
  assert.deepEqual(replay.result().score, played.score);
  // 途中で作り直しても、統計と吹き出しは通しの再生と同じ
  const row = getStats(replay.match).teams[0].players.find((p) => p.id === HERO_ID);
  assert.equal(Math.round(row.dist * 100) / 100, played.hero.stats.dist);
  assert.equal(Math.round(row.min * 100) / 100, played.hero.min);
  assert.deepEqual(replayed.cues.filter((c) => c[2] === 0 && c[3] === spell.slot && c[0] >= spell.from && c[0] <= spell.to).map((c) => [c[0], c[1], c[4], c[5]]), played.hero.cues);
  assert.ok(played.judge.rating >= 4 && played.judge.match.id === prepared.request.match);
  // 週の記録と、保存→復元
  const next = advanceWeek(s, played).state;
  assert.deepEqual(checkSuccess(next), []);
  assert.deepEqual(next.matches[0].score, next.league.results[0][prepared.fixture.match]);
  assert.deepEqual(next.lastMatch.input, input);
  assert.throws(() => advanceWeek(next, played), /この節/);
  const loaded = deserialize(serialize(next));
  assert.deepEqual(loaded, next);
  assert.deepEqual(advanceWeek(loaded), advanceWeek(next));
});
await test('アピール出場: 先に出番がなくても、3回目の機会で必ず入る', () => {
  const prepared = prepareMatch(withStatus('bench'));
  const runner = createMatchRunner(prepared);
  const view = runner.advance(75 * 60 * 20);
  const team = view.input.teams[0], hero = team.bench.findIndex((p) => p.id === HERO_ID);
  const frame = { score: [3, 0], sta: view.frame.sta };
  const subs = planSubs({ input: { ...view.input, changes: [] }, events: [], frame, k: 0, roster: prepared.rosters[0], window: 2 });
  assert.ok(subs.some((x) => x.bench === hero && x.slot > 0));
  const full = [1, 2, 3, 4, 5].map((slot) => ({ t: 1, k: 0, type: 'sub', slot, bench: slot === hero ? 6 : slot }));
  assert.equal(planSubs({ input: { ...view.input, changes: full }, events: [], frame, k: 0, roster: prepared.rosters[0], window: 3 }).length, 0);
});
// 練習の怪我が起きずに n 週進められる状態
const healthyRun = (scene, n) => {
  let out;
  seedWhere(1, (seed) => {
    let s = setTraining(joined(seed), { scene });
    for (let i = 0; i < n; i++) { if (practiced(s).hero.play.cond.injury) return false; s = quick(s); }
    out = s;
    return true;
  }, { label: scene });
  return out;
};
await test('場面メニュー17種と練習の指定・同じ状態は同じ練習結果', () => {
  assert.equal(Object.keys(SCENES).length, 17);
  for (const sc of Object.values(SCENES)) {
    if (sc.kind === 'trait') assert.ok(TRAITS.some((t) => t.id === sc.id), sc.id);
    for (const key of Object.keys(sc.weights)) assert.ok(Object.hasOwn(AB, key), key);
  }
  for (const list of Object.values(REQUESTS)) for (const id of list) assert.ok(Object.hasOwn(SCENES, id), id);
  const s = joined(3), frozen = structuredClone(s), set = setTraining(s, { scene: 'cut_in', intensity: 'hard' });
  assert.deepEqual(s, frozen);
  assert.deepEqual(practiced(set), practiced(set));
  assert.throws(() => setTraining(s, { scene: 'xx' }));
  assert.throws(() => setTraining(s, { scene: 'cut_in', intensity: 'xx' }));
  const prepared = prepareMatch(set);
  assert.throws(() => advanceWeek(setTraining(s, { scene: 'one_touch' }), { season: 1, round: 0, plan: prepared.plan, replay: { input: prepared.input } }), /練習/);
});
// 次の特性の練習がひらめくように回数を合わせた写し（B71）
const sparkNext = (s) => { const t = structuredClone(s); let n = t.hero.traitDrills ?? 0; while (!sparkHit(t.seed, n + 1)) n++; t.hero.traitDrills = n; return t; };
await test('意識と習得: 5週残る・練習を数える・ひらめきで満タンなら習得・最大3・特性は4つまで', () => {
  let s = healthyRun('cut_in', 1);
  const first = sparkHit(s.seed, 1) ? SPARK.mult : undefined;
  assert.deepEqual([s.hero.focus, s.hero.traitDrills, s.hero.gauge.cut_in], [{ scene: 'cut_in', weeks: 4 }, 1, first]);
  // 離脱中は練習できず、意識は残り週だけ減って消える。ゲージは増えない
  let hurt = structuredClone(s);
  hurt.hero.play.cond.injury = { kind: 'strain', until: 999 };
  for (let i = 0; i < 4; i++) hurt = quick(hurt);
  assert.deepEqual([hurt.hero.focus, hurt.hero.traitDrills, hurt.hero.gauge.cut_in], [null, 1, first]);
  s = sparkNext(healthyRun('cut_in', 1)); // 満タンの1つ手前から、ひらめく練習1週で習得（満タンが大きいので、週を重ねず設定する）
  s.hero.gauge.cut_in = GAUGE_MAX - 1;
  assert.ok(!practiced(s).hero.play.cond.injury);
  s = quick(s);
  assert.deepEqual(s.hero.play.traits, ['cut_in']);
  assert.equal(s.hero.gauge.cut_in, undefined);
  const full = structuredClone(s);
  full.hero.play.traits = ['cut_in', 'one_touch', 'long_shot'];
  const next = quick(setTraining(full, { scene: 'clutch' }));
  assert.equal(next.hero.gauge.clutch, undefined);
  assert.equal(next.hero.traitDrills, full.hero.traitDrills); // 覚えられないときは数えない
  assert.equal(matchTraits(next.hero).length, 4);
  assert.deepEqual(deserialize(serialize(next)), next);
  // 指示系は習得しない
  const instr = healthyRun('instr_shoot', 10);
  assert.deepEqual([instr.hero.play.traits, instr.hero.gauge, instr.hero.traitDrills], [[], {}, undefined]);
});
await test('試合の入力: 意識の特性・個人指示の初期値・試合前の変更', () => {
  const heroOf = (p) => [...p.input.teams[0].players, ...p.input.teams[0].bench].find((x) => x.id === HERO_ID);
  const base = seedWhere(1, (seed) => ['start', 'bench'].includes(prepareMatch(joined(seed)).status), { label: '出場' });
  const trait = prepareMatch(setTraining(joined(base), { scene: 'cut_in', intensity: 'light' }));
  assert.deepEqual(heroOf(trait).traits, ['cut_in']);
  const s = setTraining(joined(base), { scene: 'instr_shoot', intensity: 'light' });
  assert.deepEqual(heroOf(prepareMatch(s)).instr, { shoot: 1 });
  assert.deepEqual(heroOf(prepareMatch(s, { instr: { stay: -1 } })).instr, { stay: -1 });
  assert.equal(heroOf(prepareMatch(s, { instr: null })).instr, undefined);
  assert.throws(() => prepareMatch(s, { instr: { shoot: 2 } }));
  const mark = prepareMatch(setTraining(joined(base), { scene: 'instr_mark', intensity: 'light' }));
  assert.ok(heroOf(mark).instr.mark >= 1 && heroOf(mark).instr.mark <= 10);
});
await test('成長: 主人公は重点が伸びて上限を超えない・チームメイトは成長しない', () => {
  const play = (scene) => { let s = setTraining(joined(5), { scene }); for (let i = 0; i < 20; i++) s = quick(s); return s; };
  const start = joined(5), a = play('long_feed'), b = play('body_block');
  const mean = (s, keys) => keys.reduce((n, k) => n + s.hero.play.ab[AB[k]], 0) / keys.length;
  assert.ok(mean(a, ['LNG', 'VIS', 'PAS']) > mean(b, ['LNG', 'VIS', 'PAS']));
  assert.ok(a.hero.play.ab.every((v, i) => v >= start.hero.play.ab[i] && v <= a.hero.play.development.ceiling[i]));
  assert.deepEqual(a.club.players.map((p) => p.play.ab), start.club.players.map((p) => p.play.ab));
});
await test('怪我: 離脱中は出ない・試合の怪我を持ち越す', () => {
  const s = joined(7);
  const out = structuredClone(s);
  out.hero.play.cond.injury = { kind: 'strain', until: 30 };
  out.club.players[0].play.cond.injury = { kind: 'strain', until: 30 };
  const p = prepareMatch(out);
  assert.equal(p.status, 'injured');
  const ids = [...p.input.teams[0].players, ...p.input.teams[0].bench].map((x) => x.id);
  assert.ok(!ids.includes(HERO_ID) && !ids.includes(out.club.players[0].id));
  assert.equal(p.input.rules.injury, true);
  const before = prepareMatch(s), starter = before.input.teams[0].players[5].id;
  const next = advanceWeek(s, { season: 1, round: 0, plan: before.plan, score: [0, 0], hero: { status: before.status, min: 0, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: before.input, events: [[100, 17, 0, 5, 3, 1]] } }).state;
  const injury = squad(next).find((x) => x.id === starter).play.cond.injury;
  assert.equal(injury.kind, 'strain');
  assert.ok(injury.until > MATCH_OFFSET + 14);
  assert.ok(!prepareMatch(next).input.teams[0].players.some((x) => x.id === starter));
});
// 持ち場9の主人公が90分出た、作った試合
const MIN = 1200;
const made = (events = [], { cues = [], stats = {}, from = 0, min = 90, lateDefense = 0 } = {}) =>
  matchFacts({ events: [...events, [90 * MIN, 5, 0, 0]].sort((a, b) => a[0] - b[0]), cues, stats, spell: { slot: 9, from, to: Infinity }, min, lateDefense });
const shot = (t, who, { team = 0, x = 30, type = 0, xg = 0.2 } = {}) => [t, 2, team, who, xg, x, 0, type, 0.1];
await test('判定: 要求は統計と記録から・出場時間で割り戻す', () => {
  assert.ok(requestMet('cut_in', made([shot(100, 9), shot(900, 9)]), {}));
  assert.ok(!requestMet('cut_in', made([shot(100, 9), shot(900, 8)]), {}));
  assert.ok(requestMet('cut_in', made([shot(80 * MIN, 9)], { from: 75 * MIN, min: 15 }), {}));
  assert.ok(requestMet('instr_keep', made([], { stats: { pas: 10, pasOk: 9 } }), {}));
  assert.ok(!requestMet('instr_keep', made([], { stats: { pas: 4, pasOk: 4 } }), {}));
  // ミドル: 16m超なら枠外でもよい（x=30 はゴールラインから22.5m）
  assert.ok(requestMet('long_shot', made([shot(100, 9), [110, 15, 0, 9]]), {}));
  assert.ok(!requestMet('long_shot', made([shot(100, 9, { x: 45 })]), {}));
  // セットプレーを蹴って、15秒以内に味方がシュート
  assert.ok(requestMet('free_kick', made([[100, 11, 3, 9], shot(200, 8)]), {}));
  assert.ok(!requestMet('free_kick', made([[100, 11, 3, 8], shot(200, 8)]), {}));
  assert.ok(requestMet('instr_mark', made([shot(100, 15, { team: 1, xg: 0.1 })]), { markSlot: 4 }));
  assert.ok(!requestMet('instr_mark', made([shot(100, 15, { team: 1, xg: 0.5 })]), { markSlot: 4 }));
  assert.ok(requestMet('clutch', made([[50, 1, 1, 12, -1, 0], shot(100, 9)]), {}));
  assert.ok(requestMet('clutch', made([shot(100, 9)]), {}));
  assert.ok(!requestMet('clutch', made([[50, 1, 0, 8, -1, 0], shot(100, 9)]), {}));
  assert.ok(requestMet('late_hero', made([shot(80 * MIN, 9)], { lateDefense: 1 }), {}));
  assert.ok(!requestMet('late_hero', made([shot(60 * MIN, 9)], { lateDefense: 1 }), {}));
  const none = matchFacts({ events: [], cues: [], stats: null, spell: null, min: 0 });
  for (const id of Object.keys(ALL)) if (!['long_throw', 'pk_master'].includes(id)) assert.equal(requestMet(id, none, { markSlot: 1 }), false, id);
});
await test('判定: 練習の成果は吹き出しと記録の突き合わせ', () => {
  const cue = (t, id) => [t, CUE.TRAIT, TRAIT_IDX[id], 0];
  const run = made([shot(150, 9), shot(5000, 9)], { cues: [cue(100, 'run_behind'), cue(120, 'run_behind'), cue(3000, 'run_behind')] });
  assert.deepEqual(fruits('run_behind', run, {}), [150]); // 同じシュートは1回。15秒より後は数えない
  assert.deepEqual(fruits('long_feed', made([shot(150, 9)], { cues: [cue(100, 'long_feed')] }), {}), []); // 味方のシュートだけ
  assert.deepEqual(fruits('long_feed', made([shot(150, 8)], { cues: [cue(100, 'long_feed')] }), {}), [150]);
  // 味方が受けた時刻は、シュートが無くても成果
  assert.deepEqual(fruits('long_feed', matchFacts({ events: [[90 * MIN, 5, 0, 0]], cues: [cue(100, 'long_feed')], stats: {}, spell: { slot: 9, from: 0, to: Infinity }, min: 90, received: [100] }), {}), [100]);
  assert.deepEqual(fruits('body_block', made([], { cues: [cue(100, 'body_block')] }), {}), [100]);
  assert.deepEqual(fruits('pk_master', made([shot(100, 9, { type: 2 }), [105, 1, 0, 9, -1, 0]]), {}), [100]);
  // 指示系は吹き出し（CUE.INSTR）のあとの結果。詳しくは successInstr.js
  const back = made([], { cues: [[290, CUE.INSTR, INSTRC.STAY_BACK, 0], [300, CUE.RESULT, RESC.TACKLE, 0]] });
  assert.deepEqual(fruits('instr_back', back, { instr: { stay: -1 } }), [300]);
  assert.deepEqual(fruits('instr_back', back, { instr: null }), [300]); // 試合中に替えた指示も、吹き出しがあれば数える
  assert.deepEqual(fruits('instr_back', made([], { cues: [[300, CUE.RESULT, RESC.TACKLE, 0]] }), { instr: null }), []); // 吹き出しが無く、指示も渡していなければ数えない
  assert.deepEqual(fruits(undefined, run, {}), []);
});
await test('採点と評価: 範囲・刻み・上下の向き・下限', () => {
  const base = rating(made(), 'FW', false);
  assert.ok(base >= 4 && base <= 10 && Number.isInteger(base * 2));
  assert.equal(rating(made(), 'FW', true), base + 1);
  assert.ok(rating(made([], { stats: { goals: 2, ast: 1 } }), 'FW', true) > base + 2);
  assert.ok(rating(made([[100, 14, 0, 9, 2]]), 'FW', false) < base);
  assert.ok(rating(made([[100, 13, 0, 9, 12], [200, 1, 1, 12, -1, 0]]), 'FW', false) < rating(made([[200, 1, 1, 12, -1, 0]]), 'FW', false));
  assert.equal(rating(made([], { min: 0 }), 'FW', false), null);
  const all = evaluate(60, 60, { requestOk: true, seasonOk: true, rating: 7.5, fruits: 9 });
  assert.deepEqual([all.after, all.parts], [75, { request: 10, season: 3, rating: 3, fruit: 3, back: -4 }]);
  assert.equal(evaluate(20, 30, { requestOk: false, seasonOk: false, rating: 4, fruits: 0 }).after, 22); // 下限20から、基準との差の2割戻る
  assert.equal(evaluate(100, 30, { requestOk: true, seasonOk: true, rating: 9, fruits: 3 }).after, 86);
});
await test('試合後: ゲージ+2は週の更新の前・出場なしは立場の初期値へ戻るだけ・レポートと総括・保存', () => {
  const s = sparkNext(healthyRun('cut_in', 1));
  s.hero.gauge = { cut_in: GAUGE_MAX - 3 };
  const p = prepareMatch(s), role = ROLES[s.club.role].eval;
  assert.equal(p.request.match, matchRequest(s));
  assert.notEqual(p.request.match, p.request.season);
  assert.ok(REQUESTS[s.hero.play.mainPosition].includes(p.request.match));
  const result = (min, judge) => ({ season: p.season, round: p.round, plan: p.plan, score: [1, 0], hero: { status: 'start', min, stats: null, cues: [] }, judge,
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } });
  const judge = { match: { id: p.request.match, met: true }, season: { id: p.request.season, met: false }, fruits: [500], rating: 7 };
  const { state: next, report } = advanceWeek(s, result(90, judge));
  assert.deepEqual(report.learned, ['cut_in']); // 満タン-3 + ひらめいた練習 + 成果2 で満タン
  assert.equal(next.hero.eval, s.hero.eval + 14 + evalReturn(s.hero.eval + 14, role));
  assert.deepEqual([report.rating, report.fruits, report.request.met], [7, [500], true]);
  assert.ok(report.rank >= 1 && report.rank <= 20 && report.gains.length >= 0);
  assert.deepEqual(next.matches.at(-1).report, report);
  assert.deepEqual(deserialize(serialize(next)), next);
  const idle = advanceWeek(s, result(0, { ...judge, fruits: [], rating: null }));
  assert.deepEqual([idle.state.hero.eval, idle.report.rating, idle.report.request], [s.hero.eval + evalReturn(s.hero.eval, role), null, null]);
  assert.deepEqual([evalReturn(60, 45), evalReturn(46, 45), evalReturn(45, 45), evalReturn(20, 45)], [-3, -1, 0, 5]);
  const sum = seasonSummary(next);
  assert.deepEqual([sum.apps, sum.rating, sum.fruits, sum.request.match.met, sum.learned.at(-1)[1]], [next.matches.filter((m) => m.hero.min > 0).length, 7, 1, 1, 'cut_in']);
  const bad = structuredClone(next); bad.matches.at(-1).report.rating = 7.3;
  assert.throws(() => pack(bad));
});
await test('別の保存先: 往復で一致し、高校モードのセーブに触らない', async () => {
  const idb = fakeIdb();
  const school = createStore(idb), success = createSuccessStore(idb);
  await school.save(newGame(1), 'manual1');
  const snapshot = () => JSON.stringify([...idb.dbs.get('hsf-game')].map(([n, s]) => [n, [...s.rows]]));
  const before = snapshot();
  assert.notEqual(DB_NAME, 'hsf-game');
  await assert.rejects(success.latest(), /自動セーブがありません/);
  let s = newSuccess(8); s = joinClub(s, s.offers[0].id);
  const first = await success.save(s);
  const next = quick(s);
  const second = await success.save(next);
  assert.deepEqual([first.id, second.id], ['auto0', 'auto1']);
  await success.save(s, 'manual1');
  assert.deepEqual(await success.load('auto0'), s);
  assert.deepEqual((await success.latest()).state, next);
  assert.equal((await success.list()).length, 3);
  await assert.rejects(success.save(s, 'slot9'), /保存枠/);
  await assert.rejects(success.save(next, 'manual1', 999), /別の操作/);
  assert.equal(snapshot(), before);
  assert.equal((await school.list()).length, 1);
});
await test('旧版のセーブ（保存先）: 一覧に「使えません」・最新が旧版なら古い枠へ黙って戻らない・旧版の枠は上書きしない・削除は本人の操作だけ', async () => {
  const idb = fakeIdb(), success = createSuccessStore(idb);
  const rows = () => idb.dbs.get('hsf-success').get('slots').rows;
  const s = joined(8), next = quick(s);
  await success.save(s); // 今の版の auto0（revision 1）
  const old = (id, revision, version) => rows().set(JSON.stringify(id), { id, revision, savedAt: 0, name: '旧', club: null, season: 1, round: 0, data: { ...pack(s), version } });
  // 最新の自動枠が旧版（版4）: 一覧は使えない印・latest は「使えません」・古い枠へ戻らない・読み込みも拒否
  old('auto1', 2, 4);
  const list = await success.list(), by = Object.fromEntries(list.map((e) => [e.id, e]));
  assert.deepEqual([by.auto0.unusable, by.auto0.schema, by.auto1.unusable, by.auto1.schema, by.auto1.newer], [false, VERSION, true, 4, false]);
  await assert.rejects(success.latest(), (e) => e instanceof SuccessVersionError && e.schema === 4 && /使えません（版 4）/.test(e.message));
  await assert.rejects(success.load('auto1'), SuccessVersionError);
  const frozen = JSON.stringify([...rows()]);
  // 保存: 旧版の枠は上書きせず、使える枠（auto0）へ
  assert.equal((await success.save(next)).id, 'auto0');
  assert.deepEqual(rows().get(JSON.stringify('auto1')).data.version, 4);
  // 手動枠が旧版: 上書きしない
  old('manual1', 9, 3);
  await assert.rejects(success.save(next, 'manual1'), /削除してください/);
  assert.equal(rows().get(JSON.stringify('manual1')).data.version, 3);
  // 自動枠がどちらも旧版: 保存しない（書き換えない）
  old('auto0', 10, 2);
  const before = JSON.stringify([...rows()]);
  await assert.rejects(success.save(next), (e) => e.code === 'blocked' && /削除してください/.test(e.message));
  assert.equal(JSON.stringify([...rows()]), before);
  assert.notEqual(before, frozen);
  // 新しい版（今の版+1）も同じ扱い（読めない・消さない）
  old('auto0', 11, VERSION + 1);
  const newer = (await success.list()).find((e) => e.id === 'auto0');
  assert.deepEqual([newer.unusable, newer.newer], [true, true]);
  await assert.rejects(success.latest(), (e) => e.newer && /新しい版/.test(e.message));
  // 削除は remove だけ。消すと保存できるようになり、今の版の枠は残る
  await assert.rejects(success.remove('slot9'), /保存枠/);
  await success.remove('auto0'); await success.remove('auto1'); await success.remove('manual1');
  assert.equal((await success.list()).length, 0);
  await success.remove('auto0'); // 無い枠の削除は何も起きない
  assert.equal((await success.save(s)).id, 'auto0');
  assert.deepEqual((await success.latest()).state, s);
  // 最新が壊れた今の版なら、古い今の版の枠へ戻る（旧版の枠は飛ばす）
  rows().set(JSON.stringify('auto1'), { id: 'auto1', revision: 20, savedAt: 0, name: 'x', club: null, season: 1, round: 0, data: { ...pack(s), version: VERSION, hero: null } });
  const rec = await success.latest();
  assert.deepEqual([rec.recovered, rec.state], [true, s]);
});
await test('高校モードと乱数の用途番号が重ならない・高校の状態と保存を読み込まない・THRESH の写しが一致', async () => {
  const used = new Set(Object.values(PURPOSE));
  assert.ok(Object.values(P).every((n) => !used.has(n)));
  assert.equal(new Set(Object.values(P)).size, Object.keys(P).length);
  const dir = new URL('../success/', import.meta.url);
  for (const file of await readdir(dir)) {
    const source = await readFile(new URL(file, dir), 'utf8');
    assert.ok(!/from '\.\.\/(state|store|save|migrate|check)\.js'/.test(source), file);
  }
  const careers = await readFile(new URL('../careers.js', import.meta.url), 'utf8');
  assert.deepEqual(JSON.parse(careers.match(/const THRESH = (\[[^\]]*\])/)[1]), THRESH);
});

await test('画面: 主人公の出場状態（ベンチ→途中出場→出場終了）を時刻ごとに返す', () => {
  const prepared = prepareMatch(withStatus('bench')), result = runMatch(prepared), { input, events } = result.replay;
  const spell = heroSpell(input, events);
  assert.equal(heroState(input, events, 0).state, 'bench');
  assert.equal(heroState(input, events, spell.from - 1).state, 'bench');
  assert.deepEqual(heroState(input, events, spell.from), { state: 'on', from: spell.from, slot: spell.slot });
  const off = [[100, 10, 0, 9, 0, 1]], teams = (players, bench) => ({ teams: [{ players, bench }] });
  const starter = teams([...Array(9).fill({ id: 'x' }), { id: HERO_ID }, { id: 'y' }], [{ id: 'z' }]);
  assert.equal(heroState(starter, off, 99).state, 'on');
  assert.equal(heroState(starter, off, 100).state, 'off');
});
await test('画面: success.html はアプリの manifest を指定する', async () => {
  const page = await readFile(new URL('../../success.html', import.meta.url), 'utf8');
  assert.match(page, /<link rel="manifest" href="game\.webmanifest">/);
});
await test('採点: 得点の加点は1点+0.5・上限+1.5（案A）', () => {
  const made = (goals) => rating({ stats: { goals }, spell: { slot: 9 }, min: 90, score: [0, 0], conceded: [], events: [], goals: [], on: () => true }, 'FW', false);
  const zero = made(0);
  assert.deepEqual([made(1) - zero, made(2) - zero, made(3) - zero, made(5) - zero], [0.5, 1, 1.5, 1.5]);
});
await test('画面: 試合中の指示パネルの言葉と途中経過', async () => {
  const { instrWords, heroNumbers } = await import('../../ui/successLive.js');
  assert.deepEqual(instrWords(null), []);
  assert.deepEqual(instrWords({ stay: -1, shoot: 1, mark: 3 }, 'CB 青木'), ['後ろに残る', '撃つ', 'マンマーク CB 青木']);
  assert.equal(heroNumbers(null), null);
  assert.equal(heroNumbers({ teams: [{ players: [{ id: HERO_ID, min: 0 }] }] }), null);
  const rows = heroNumbers({ teams: [{ players: [{ id: HERO_ID, min: 30.4, shots: 3, sot: 2, goals: 1, ast: 0, tklW: 2, int: 1, pasOk: 8, pas: 10, key: 1 }] }] });
  assert.deepEqual(rows.map((r) => r[1]), ['30分', '3（枠内2）', '1・0', '3', '8/10（80%）', '1']);
});
