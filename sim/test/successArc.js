// B79-A5a サクセスの続きもの（sim/success/arc.js）。エンジンは回さない。状態は直接作る（特定のシードの結果に頼らない）。
// スイッチ ARC.enabled は試験の中だけ on にする（既定 off）。
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek, prepareMatch, advanceYear, talkOffer, answerTalk, arcOffer, answerArc } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { serialize, deserialize, pack, unpack, SuccessVersionError } from '../success/save.js';
import { exportSuccess, readSuccessFile } from '../success/file.js';
import { createSuccessStore } from '../success/store.js';
import { sweepHeroArc, arcScene, validHeroArc } from '../success/arc.js';
import { sparkHit } from '../success/practice.js';
import { ARC } from '../arc.js';
import { TALK, ROUNDS, VERSION, SPARK, ARC_SX } from '../success/consts.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { fakeIdb } from './fakeIdb.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK successArc: ${name}`); passed++; }
const ok = (s) => assert.deepEqual(checkSuccess(s), []);
const BAD = '続きものの記録が不正です';
const on = (fn) => { const a = ARC.enabled, t = TALK.chance; ARC.enabled = true; TALK.chance = 100; try { return fn(); } finally { ARC.enabled = a; TALK.chance = t; } };
const onAsync = async (fn) => { const a = ARC.enabled, t = TALK.chance; ARC.enabled = true; TALK.chance = 100; try { return await fn(); } finally { ARC.enabled = a; TALK.chance = t; } };
function week(s) {
  const p = prepareMatch(s);
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1], hero: { status: 'start', min: 90, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }).state;
}
// 出場機会の不満だけがある状態（面談は「出番」が届く）。主人公は強い・疲労なし・契約は先
function quiet(seed, round = 8) {
  let s = newSuccess(seed); s = joinClub(s, s.offers.at(-1).id);
  while (s.round < round) s = week(s);
  s.hero.play.ab = s.hero.play.ab.map(() => 200);
  s.hero.play.development.ceiling = s.hero.play.development.ceiling.map((c) => Math.max(c, 200)); s.hero.pot = Math.max(s.hero.pot, 200);
  Object.assign(s.hero.play.cond, { fatigue: 0, concerns: { playingTime: 0, workload: 0, missedWeeks: 0 } });
  s.hero.contract.until = s.season + 5;
  for (const m of s.matches) m.report.rating = null;
  return s;
}
const base = quiet(5);
const minutes = () => { const s = structuredClone(base); s.hero.play.cond.concerns.playingTime = 40; return s; };
const startManager = () => on(() => { const s = minutes(); assert.equal(talkOffer(s).topic, 'minutes'); return answerTalk(s, 'challenge').state; });
// 次の話が届くまで週を進める（最大 limit 週。面談の不満は消しておく）
const untilDue = (s, limit = 12) => on(() => { for (let i = 0; i < limit && !arcOffer(s); i++) { s = week(s); s.hero.play.cond.concerns.playingTime = 0; } return s; });

await test('スイッチ off: 面談に応じても始まらない・届かない・ひらめきは従来の確率', () => {
  const arcWas = ARC.enabled; ARC.enabled = false; try {
  const t = TALK.chance; TALK.chance = 100;
  try { const s = answerTalk(minutes(), 'challenge').state; assert.equal(s.hero.arc, undefined); assert.equal(arcOffer(s), null); ok(s); }
  finally { TALK.chance = t; }
  assert.equal(sweepHeroArc(structuredClone(base)), null);
  const hits = () => Array.from({ length: 40 }, (_, i) => sparkHit(7, i + 1)), plain = hits(), old = SPARK.arcChance;
  try {
    SPARK.arcChance = 0; assert.deepEqual(hits(), plain, 'off では arcChance を見ない');
    on(() => assert.notDeepEqual(hits(), plain, 'on では arcChance を使う'));
  } finally { SPARK.arcChance = old; }
  } finally { ARC.enabled = arcWas; }
});

await test('始まり: 監督＝好調・出番を「課題」で、ライバル＝競争の面談。「あとで」・他の応じ方・他の話題では始まらない・1本まで', () => on(() => {
  const s = startManager(), run = s.hero.arc.run;
  assert.deepEqual([run.type, run.a, run.b, run.ep, run.path, run.next - run.start, run.club], ['manager', 'hero', 'manager', 1, null, 1, s.club.name]);
  assert.equal(arcOffer(s), null, '1話目は翌週'); ok(s);
  for (const c of ['listen', 'cheer', 'later']) assert.equal(answerTalk(minutes(), c).state.hero.arc, undefined, c);
  // ライバル: 主人公を弱くすると同じポジションの上位が相手になる
  const r = structuredClone(base); r.hero.play.ab = r.hero.play.ab.map(() => 1); const o = talkOffer(r);
  assert.equal(o.topic, 'rival');
  const rs = answerTalk(r, 'bond').state;
  assert.deepEqual([rs.hero.arc.run.type, rs.hero.arc.run.b], ['rival', o.partner.id]); ok(rs);
  // 進行中は2本目を始めない（同じ相手の同じ種類も、記録にある間は始めない）
  const again = structuredClone(s); again.hero.play.cond.concerns.playingTime = 40; again.hero.talk.log = [];
  assert.deepEqual(answerTalk(again, 'challenge').state.hero.arc.run, run);
  const done = structuredClone(s); done.hero.arc = { run: null, done: [[1, 'manager', 'manager', 1]] }; done.hero.talk.log = [];
  assert.equal(answerTalk(done, 'challenge').state.hero.arc.run, null);
}));

await test('届く・応じる: 3話（間は4〜8週）・道・3話目の判定でゲージ加算・記録・元の状態は変えない・決定的', () => on(() => {
  let s = untilDue(startManager());
  const start = s.hero.arc.run.start;
  let prev = 0, last = null;
  for (let ep = 1; ep <= 3; ep++) {
    const o = arcOffer(s); assert.ok(o, `第${ep}話`); assert.equal(o.ep, ep); assert.ok(o.choices.includes('later'));
    if (ep > 1) { const gap = s.season * ROUNDS + s.round - prev; assert.ok(gap >= ARC.gap.success[0] && gap <= ARC.gap.success[1], `間 ${gap}`); }
    const before = structuredClone(s), a = answerArc(s, 'challenge'), b = answerArc(structuredClone(s), 'challenge');
    assert.deepEqual(s, before); assert.deepEqual(a, b);
    assert.equal(arcOffer(a.state), null, '答えた週は出ない');
    prev = s.season * ROUNDS + s.round; last = a;
    s = a.state; ok(s);
    if (ep < 3) { assert.equal(s.hero.arc.run.ep, ep + 1); assert.equal(s.hero.arc.run.path, 'bold'); s = untilDue(s); }
  }
  assert.equal(s.hero.arc.run, null);
  const r = last.result, rec = s.hero.arc.done.at(-1);
  assert.deepEqual(rec, [s.season, 'manager', 'manager', r.ok ? 1 : 0]);
  assert.ok(start >= ROUNDS);
  if (r.ok && r.scene) assert.equal(r.gauge, ARC.successGauge);
  else assert.equal(r.gauge, 0);
}));

await test('3話目の成功: 選ぶ場面へ +30（練習の場面→意識→ゲージ最大）・習得済みはレベルのゲージ', () => on(() => {
  // 成功を必ず起こす: 成功率の下限を上げる
  const m = ARC.minChance; ARC.minChance = 1000;
  try {
    let s = untilDue(startManager());
    s = untilDue(answerArc(s, 'challenge').state); s = untilDue(answerArc(s, 'challenge').state);
    const scene = arcScene(s, s.hero.arc.run), g0 = (s.hero.gauge[scene] ?? 0);
    const out = answerArc(s, 'challenge');
    assert.equal(out.result.ok, true); assert.equal(out.result.scene, scene);
    if (scene) assert.equal(out.state.hero.gauge[scene] ?? out.state.hero.lvGauge?.[scene], Math.min(100, g0 + ARC.successGauge));
    ok(out.state);
    // 場面の選び方
    const t = structuredClone(s); t.plan = { scene: 'long_shot', intensity: 'normal' }; t.hero.play.traits = []; assert.equal(arcScene(t, t.hero.arc.run), 'long_shot');
    t.plan = null; t.hero.focus = { scene: 'cut_in', weeks: 1 }; assert.equal(arcScene(t, t.hero.arc.run), 'cut_in');
    t.hero.focus = null; t.hero.gauge = { one_touch: 5, cut_in: 9 }; assert.equal(arcScene(t, t.hero.arc.run), 'cut_in');
    t.hero.play.traits = ['cut_in']; t.hero.lvGauge = { cut_in: 3 }; t.hero.gauge = { one_touch: 5 }; assert.equal(arcScene(t, t.hero.arc.run), 'one_touch');
  } finally { ARC.minChance = m; }
}));

await test('あとで: 翌週にまた届く・laterMax 回で中断（失敗の記録）', () => on(() => {
  let s = untilDue(startManager());
  for (let i = 1; i < ARC_SX.laterMax; i++) {
    const a = answerArc(s, 'later'); assert.equal(a.state.hero.arc.run.late, i); ok(a.state);
    assert.equal(arcOffer(a.state), null); s = week(a.state); assert.ok(arcOffer(s), '翌週にまた届く');
  }
  const end = answerArc(s, 'later');
  assert.equal(end.result.ended, 'expired'); assert.equal(end.state.hero.arc.run, null); assert.equal(end.state.hero.arc.done.at(-1)[3], 0); ok(end.state);
}));

await test('中断: 届いて expire 週・相手の退団・クラブ替わり・監督交代・長期離脱', () => on(() => {
  const s = untilDue(startManager());
  // 答えないまま週が進む
  let t = s; for (let i = 0; i < ARC_SX.expire; i++) t = week(t);
  assert.equal(t.hero.arc.run, null); assert.equal(t.hero.arc.done.at(-1)[3], 0); ok(t);
  const cut = (edit, facts) => { const x = structuredClone(s); edit(x); return [sweepHeroArc(x, facts), x.hero.arc.run]; };
  assert.deepEqual(cut((x) => { x.club.name = 'よそ'; }), ['left', null]);
  assert.deepEqual(cut(() => {}, { managerChanged: true }), ['left', null]);
  assert.deepEqual(cut((x) => { x.hero.play.cond.injury = { kind: 'a', until: x.clock.day + ARC.longInjuryDays }; }), ['injury', null]);
  assert.deepEqual(cut((x) => { x.hero.play.cond.injury = { kind: 'a', until: x.clock.day + ARC.longInjuryDays - 1 }; })[0], null);
  // ライバルが去った
  const r = structuredClone(base); r.hero.play.ab = r.hero.play.ab.map(() => 1);
  const rs = answerTalk(r, 'challenge').state, id = rs.hero.arc.run.b;
  const gone = structuredClone(rs); gone.club.players = gone.club.players.filter((p) => p.id !== id);
  assert.equal(sweepHeroArc(gone), 'left');
  // 年度更新: 監督交代でなく、相手も残れば続く（オフ・キャンプには届かない）
  let y = structuredClone(rs); while (y.round < ROUNDS) { y = week(y); y.hero.arc.run && (y.hero.arc.run.next = y.season * ROUNDS + y.round + 1); }
  const next = advanceYear(y);
  if (!next.report.manager.changed && next.club.players.some((p) => p.id === id)) assert.ok(next.hero.arc.run);
  assert.equal(arcOffer(next), null); ok(next);
}));

await test('保存: hero.arc は版8の任意項目・保存→読み込みで同じ・ファイルも同じ・検査で崩れたものを弾く', async () => onAsync(async () => {
  assert.equal(VERSION, 8);
  const s = untilDue(startManager()), mid = answerArc(s, 'listen').state;
  for (const x of [s, mid]) {
    const back = deserialize(serialize(x)); assert.deepEqual(back, x); assert.deepEqual(arcOffer(back), arcOffer(x));
    assert.deepEqual(await readSuccessFile(await exportSuccess(x)), x);
  }
  ok(base); assert.equal(base.hero.arc, undefined);
  const bad = (edit) => { const x = structuredClone(mid); edit(x.hero.arc, x); assert.ok(checkSuccess(x).includes(BAD), JSON.stringify(x.hero.arc)); };
  bad((a) => { a.run.type = 'mentor'; });
  bad((a) => { a.run.ep = 4; });
  bad((a) => { a.run.path = null; });
  bad((a) => { a.run.b = 'hero'; });
  bad((a) => { a.run.fit = 9; });
  bad((a) => { a.run.late = ARC_SX.laterMax; });
  bad((a) => { a.run.start = 0; });
  bad((a, x) => { a.run.start = x.season * ROUNDS + x.round + 1; });
  bad((a) => { delete a.run.club; });
  bad((a) => { a.done = [[1, 'manager', 'manager', 2]]; });
  bad((a) => { a.done = [[2, 'manager', 'manager', 1], [1, 'manager', 'manager', 1]]; });
  bad((a) => { a.done = Array.from({ length: ARC_SX.doneMax + 1 }, () => [1, 'manager', 'manager', 1]); });
  bad((a, x) => { x.hero.arc = null; });
  assert.equal(validHeroArc({ run: null, done: [] }, mid), true);
}));

await test('旧版（版7）のセーブ: 記録なしで読め、渡したデータ・保存枠は書き換えない・版7に hero.arc があれば壊れている・版6以前と新しい版は使えない', async () => {
  const v7 = { ...pack(base), version: 7 }, frozen = JSON.stringify(v7);
  const read = unpack(v7); assert.equal(read.version, VERSION); assert.equal(read.hero.arc, undefined); assert.equal(JSON.stringify(v7), frozen);
  assert.deepEqual(read, base);
  assert.deepEqual(await readSuccessFile(new Blob([JSON.stringify(v7)])), base);
  assert.throws(() => unpack({ ...v7, hero: { ...v7.hero, arc: { run: null, done: [] } } }), /壊れて/);
  for (const v of [6, 1]) assert.throws(() => unpack({ ...v7, version: v }), (e) => e instanceof SuccessVersionError && !e.newer);
  assert.throws(() => unpack({ ...v7, version: VERSION + 1 }), (e) => e instanceof SuccessVersionError && e.newer);
  // 保存枠: 版7の枠は一覧で使える・読める・読んでも書き換えない。版6は従来どおり使えない
  const idb = fakeIdb(), store = createSuccessStore(idb), rows = () => idb.dbs.get('hsf-success').get('slots').rows;
  await store.save(base);
  const put = (id, revision, data) => rows().set(JSON.stringify(id), { id, revision, savedAt: 0, name: '旧', club: null, season: 1, round: 0, data });
  put('auto1', 5, structuredClone(v7)); put('manual1', 1, { ...structuredClone(v7), version: 6 });
  const by = Object.fromEntries((await store.list()).map((e) => [e.id, e]));
  assert.deepEqual([by.auto1.unusable, by.auto1.schema, by.manual1.unusable], [false, 7, true]);
  const before = JSON.stringify([...rows()]);
  assert.deepEqual((await store.latest()).state, base); assert.deepEqual(await store.load('auto1'), base);
  assert.equal(JSON.stringify([...rows()]), before, '読んでも書き換えない');
  await assert.rejects(store.load('manual1'), SuccessVersionError);
});

console.log(`successArc: ${passed} 件 OK`);
