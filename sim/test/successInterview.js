// サクセス段階4-b: 面談（sim/success/interview.js・設計 docs/設計/サクセス面談.md）。エンジンは回さない。
// 状態は直接作る（特定のシードで起きる結果に頼らない）。発生の条件は TALK.chance を 100 にして確かめ、確率そのものは多数のシードで割合を見る。
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek, prepareMatch, advanceYear, acceptTransfer, talkOffer, answerTalk } from '../success/state.js';
import { joinClub, startSeason } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { serialize, deserialize, SuccessVersionError } from '../success/save.js';
import { exportSuccess, readSuccessFile } from '../success/file.js';
import { TOPICS, CHOICES, fitOf } from '../success/interview.js';
import { motivationGain, listenRelief } from '../playerMood.js';
import { overall } from '../success/player.js';
import { TALK, ROUNDS, EVAL_MAX, VERSION } from '../success/consts.js';
import { ENGINE_VERSION } from '../../engine/consts.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK successInterview: ${name}`); passed++; }
const ok = (s) => assert.deepEqual(checkSuccess(s), []);
const BAD = '面談の記録が不正です';
function week(s) {
  const p = prepareMatch(s);
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1], hero: { status: 'start', min: 90, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }).state;
}
// 面談のきっかけが何も無い静かな状態（第 round 節のあと）。主人公を強く・不満なし・疲労なし・契約は先・採点なし
function quiet(seed, round = 10) {
  let s = newSuccess(seed); s = joinClub(s, s.offers.at(-1).id);
  while (s.round < round) s = week(s);
  s.hero.play.ab = s.hero.play.ab.map(() => 200);
  s.hero.play.development.ceiling = s.hero.play.development.ceiling.map((c) => Math.max(c, 200)); s.hero.pot = Math.max(s.hero.pot, 200);
  Object.assign(s.hero.play.cond, { fatigue: 0, concerns: { playingTime: 0, workload: 0, missedWeeks: 0 } });
  s.hero.contract.until = s.season + 5;
  for (const m of s.matches) m.report.rating = null;
  return s;
}
const withChance = (n, fn) => { const old = TALK.chance; TALK.chance = n; try { return fn(); } finally { TALK.chance = old; } };
const always = (fn) => withChance(100, fn);
const base = quiet(3);
const topicOf = (s) => talkOffer(s)?.topic ?? null;
const mateSamePos = (s) => s.club.players.find((p) => p.play.mainPosition === s.hero.play.mainPosition);

await test('発生: きっかけが無ければ出ない・きっかけごとに該当の話題だけが出る（条件の境目）', () => always(() => {
  ok(base); assert.equal(topicOf(base), null);
  const t = (edit) => { const s = structuredClone(base); edit(s); return topicOf(s); };
  assert.equal(t((s) => { s.hero.play.cond.concerns.playingTime = TALK.minutesAt - 1; }), null);
  assert.equal(t((s) => { s.hero.play.cond.concerns.playingTime = TALK.minutesAt; }), 'minutes');
  assert.equal(t((s) => { s.hero.play.cond.fatigue = TALK.fatigueAt - 1; }), null);
  assert.equal(t((s) => { s.hero.play.cond.fatigue = TALK.fatigueAt; }), 'fatigue');
  assert.equal(t((s) => { for (const m of s.matches.slice(-TALK.praiseWeeks)) m.report.rating = TALK.praiseAvg; }), 'praise');
  assert.equal(t((s) => { s.matches.slice(-TALK.praiseWeeks).forEach((m, i) => { m.report.rating = i ? TALK.praiseAvg : TALK.praiseAvg - 1.5; }); }), null); // 平均が足りない
  assert.equal(t((s) => { s.matches.slice(-TALK.praiseWeeks + 1).forEach((m) => { m.report.rating = 9; }); }), null); // 採点の無い試合がある
  assert.equal(t((s) => { s.hero.contract.until = s.season; }), null); // 第10節は契約の話の時期ではない
  const late = quiet(3, TALK.contractFrom); late.hero.contract.until = late.season;
  assert.equal(topicOf(late), 'contract'); late.hero.contract.until = late.season + 1; assert.equal(topicOf(late), null);
  const rival = structuredClone(base), mate = mateSamePos(rival);
  assert.ok(mate, '同じポジションのチームメイトがいる');
  mate.play.ab = mate.play.ab.map(() => 200); assert.equal(topicOf(rival), 'rival');
  assert.equal(talkOffer(rival).partner.id, mate.id);
  const goal = structuredClone(base); goal.matches.at(-1).hero.stats = { goals: 1, ast: 0 }; assert.equal(topicOf(goal), 'goal');
  goal.matches.at(-1).hero.stats = { goals: 0, ast: 1 }; assert.equal(topicOf(goal), 'goal'); goal.matches.at(-1).hero.stats = { goals: 0, ast: 0 }; assert.equal(topicOf(goal), null);
  const o = talkOffer(goal); assert.equal(o, null); goal.matches.at(-1).hero.stats = { goals: 2, ast: 0 };
  const g = talkOffer(goal); assert.ok(goal.club.players.some((p) => p.id === g.partner.id));
}));
await test('発生: シーズン中の節の合間だけ（開幕前・序盤・終盤・オフ・キャンプ・総括では出ない）', () => always(() => {
  const trouble = (s) => { s.hero.play.cond.concerns.playingTime = 50; return s; };
  assert.equal(topicOf(trouble(quiet(3, TALK.fromRound))), 'minutes');
  assert.equal(topicOf(trouble(quiet(3, TALK.fromRound - 1))), null);
  assert.equal(topicOf(trouble(quiet(3, 2))), null);
  const end = trouble(structuredClone(base)); end.round = TALK.toRound + 1; assert.equal(topicOf(end), null);
  for (const phase of ['offseason', 'camp', 'seasonEnd', 'offer', 'retired']) { const s = trouble(structuredClone(base)); s.phase = phase; assert.equal(talkOffer(s), null, phase); }
}));
await test('確率: 毎週 chance% で抽選される（きっかけがある状態で、多数のシードの割合）', () => {
  const s = structuredClone(base); s.hero.play.cond.concerns.playingTime = 50;
  let n = 0; const N = 800; for (let seed = 1; seed <= N; seed++) { s.seed = seed; if (talkOffer(s)) n++; }
  assert.ok(Math.abs(n / N - TALK.chance / 100) < 0.06, `届く割合 ${n / N}（chance ${TALK.chance}%）`);
  withChance(0, () => { for (let seed = 1; seed <= 50; seed++) { s.seed = seed; assert.equal(talkOffer(s), null); } });
});
await test('頻度: 1季の回数・話し合いの間隔・同じ話題の間隔（全部のきっかけを毎週入れても守られる）', () => always(() => {
  for (const [seed, policy] of [[3, 'later'], [4, 'first'], [5, 'later']]) {
    let s = quiet(seed, 0); const seen = [];
    for (let r = 0; r < ROUNDS; r++) {
      s = week(s);
      const c = s.hero.play.cond; // 毎週、全部のきっかけを入れる
      Object.assign(c, { fatigue: 70 }); c.concerns.playingTime = 40; s.hero.contract.until = s.season; for (const m of s.matches.slice(-3)) m.report.rating = 8;
      s.matches.at(-1).hero.stats = { goals: 1, ast: 0 }; const mate = mateSamePos(s); mate.play.ab = mate.play.ab.map(() => 200);
      const o = talkOffer(s);
      if (o) { seen.push([s.round, o.topic]); s = answerTalk(s, policy === 'later' ? 'later' : o.choices[0]).state; ok(s); }
    }
    assert.ok(seen.length >= 2 && seen.length <= TALK.perSeason, `1季の回数 ${seen.length}`);
    seen.forEach(([r], i) => { if (i) assert.ok(r - seen[i - 1][0] >= TALK.gap, '間隔'); });
    for (const [r, t] of seen) assert.ok(seen.filter(([r2, t2]) => t2 === t && r2 !== r && Math.abs(r2 - r) < TALK.topicGap).length === 0, `同じ話題 ${t}`);
  }
}));
await test('決定性: 同じ状態から同じ面談・保存して読み込んでも同じ・元の状態は変わらない', () => always(() => {
  const s = structuredClone(base); s.hero.play.cond.concerns.playingTime = 50;
  const o = talkOffer(s); assert.ok(o); assert.deepEqual(talkOffer(structuredClone(s)), o); assert.deepEqual(talkOffer(deserialize(serialize(s))), o);
  const before = structuredClone(s); answerTalk(s, 'listen'); assert.deepEqual(s, before);
  const a = answerTalk(s, 'cheer'), b = answerTalk(structuredClone(s), 'cheer'); assert.deepEqual(a, b);
}));
await test('選択: 応じ方ごとの効き（士気・不満・評価・信頼・奮起）と、あとで（効き0・ペナルティなし）', () => always(() => {
  const s = structuredClone(base); s.hero.play.cond.concerns.playingTime = 40; s.hero.eval = 50; s.hero.play.cond.morale = 50;
  const hero = s.hero, o = talkOffer(s); assert.equal(o.topic, 'minutes'); assert.deepEqual(o.choices, ['listen', 'challenge', 'cheer', 'later']);
  const run = (choice) => answerTalk(s, choice);
  for (const [choice, key] of [['listen', 'listen'], ['challenge', 'challenge'], ['cheer', 'cheer']]) {
    const { state, result } = run(choice), g = TALK.gain[key], fit = fitOf(hero, choice);
    assert.equal(result.morale, Math.min(100, 50 + motivationGain(hero, g.morale * fit)) - 50, `${choice} 士気`);
    assert.equal(state.hero.play.cond.morale, 50 + result.morale);
    assert.equal(result.eval, Math.round(g.eval * fit), `${choice} 評価`); assert.equal(state.hero.eval, 50 + result.eval);
    assert.equal(state.hero.talk.rapport.manager, Math.round(g.rapport * fit), `${choice} 信頼`);
    assert.equal(state.hero.play.cond.concerns.playingTime, choice === 'listen' ? 40 - listenRelief(hero) : 40);
    assert.equal(result.drive, choice === 'challenge'); assert.equal(state.hero.play.cond.driveUntil, choice === 'challenge' ? s.clock.day + TALK.driveDays : undefined);
    assert.deepEqual(state.hero.talk.log, [[s.season, s.round, 'minutes', choice]]); assert.equal(talkOffer(state), null, '答えたあとは同じ週に出ない');
    ok(state);
  }
  // 見送り: 記録（log）だけ。ほかは何も変わらない
  const later = run('later').state, strip = (x) => { const y = structuredClone(x); delete y.hero.talk; return y; };
  assert.deepEqual(strip(later), strip(s)); assert.deepEqual(later.hero.talk, { log: [[s.season, s.round, 'minutes', 'later']], rapport: {} }); ok(later);
  assert.throws(() => run('bond'), /ない応じ方/); assert.throws(() => run('x'), /ない応じ方/);
  assert.throws(() => answerTalk(quiet(3), 'listen'), /面談はありません/);
}));
await test('選択: 話題ごとの応じ方の組・評価は監督の面談だけ・信頼の上限・性格の相性', () => always(() => {
  for (const [topic, def] of Object.entries(TOPICS)) { assert.ok(def.choices.length >= 2 && def.choices.length <= 3 && def.choices.every((c) => CHOICES.includes(c) && c !== 'later')); assert.ok(['manager', 'mate'].includes(def.who)); }
  const rival = structuredClone(base), mate = mateSamePos(rival); mate.play.ab = mate.play.ab.map(() => 200); rival.hero.eval = 50;
  const r = answerTalk(rival, 'challenge'); assert.equal(r.result.eval, 0, 'チームメイトとの会話で評価は動かない'); assert.equal(r.state.hero.eval, 50); assert.ok(r.state.hero.talk.rapport[mate.id] >= 1);
  assert.equal(Object.hasOwn(r.state.hero.talk.rapport, 'manager'), false);
  const m = structuredClone(base); m.hero.play.cond.concerns.playingTime = 40; m.hero.talk = { log: [], rapport: { manager: TALK.rapportMax - 1 } };
  const x = answerTalk(m, 'listen'); assert.equal(x.state.hero.talk.rapport.manager, TALK.rapportMax); assert.equal(x.result.rapport, 1);
  m.hero.eval = EVAL_MAX; assert.equal(answerTalk(m, 'challenge').state.hero.eval, EVAL_MAX);
  // 性格の相性: 表のとおり（◎ 1.5・△ 0.5・ほか 1）
  for (const [type, table] of Object.entries(TALK.fit)) for (const c of CHOICES) assert.ok([0.5, 1, 1.5].includes(table[c] ?? 1), `${type} ${c}`);
  const types = new Set(); for (let seed = 1; seed <= 60; seed++) { const h = newSuccess(seed).hero; for (const c of ['listen', 'challenge', 'cheer', 'bond']) assert.ok([0.5, 1, 1.5].includes(fitOf(h, c))); types.add(Object.keys(TALK.fit).find((k) => fitOf(h, 'listen') === (TALK.fit[k].listen ?? 1) && fitOf(h, 'bond') === (TALK.fit[k].bond ?? 1) && fitOf(h, 'challenge') === (TALK.fit[k].challenge ?? 1) && fitOf(h, 'cheer') === (TALK.fit[k].cheer ?? 1))); }
  assert.ok(types.size >= 3, '性格がいろいろ');
}));
await test('保存: 面談の記録は版7の任意の項目・保存して読み込んでも同じ・ファイルの書き出し/読み込み（B32）・無ければ従来', async () => {
  assert.equal(VERSION, 8); // 版8（B79-A5a 続きもの）。面談の記録は版7からの任意項目
  const old = structuredClone(base); assert.equal(old.hero.talk, undefined); ok(old); assert.equal(old.version, 8);
  const s = always(() => { const t = structuredClone(base); t.hero.play.cond.concerns.playingTime = 40; return answerTalk(t, 'listen').state; });
  ok(s); const back = deserialize(serialize(s)); assert.deepEqual(back, s); assert.deepEqual(back.hero.talk, s.hero.talk);
  assert.deepEqual(await readSuccessFile(await exportSuccess(s)), s);
  assert.deepEqual(await readSuccessFile(new Blob([serialize(s)])), s);
  assert.ok(back.hero.talk.log.length === 1);
});
await test('保存: 改ざん（記録の形・話題・応じ方・未来・順序・信頼の値）は弾く・旧版（版6以前）は使えない', () => {
  const s = always(() => { const t = structuredClone(base); t.hero.play.cond.concerns.playingTime = 40; return answerTalk(t, 'listen').state; });
  const bad = (edit, why) => { const t = structuredClone(s); edit(t.hero.talk, t); assert.ok(checkSuccess(t).includes(BAD), why); };
  const e0 = () => [s.season, s.round - 1, 'fatigue', 'later'];
  bad((t, st) => { st.hero.talk = 5; }, '数');
  bad((t, st) => { st.hero.talk = null; }, 'null');
  bad((t, st) => { st.hero.talk = []; }, '配列');
  bad((t) => { t.log = {}; }, 'log が配列でない');
  bad((t) => { delete t.rapport; }, 'rapport なし');
  bad((t) => { t.rapport = []; }, 'rapport が配列');
  bad((t) => { t.log[0] = [s.season, s.round, 'minutes']; }, '長さ');
  bad((t) => { t.log[0] = 'x'; }, '形');
  bad((t) => { t.log[0][2] = 'nothing'; }, '知らない話題');
  bad((t) => { t.log[0][3] = 'bond'; }, 'その話題にない応じ方');
  bad((t) => { t.log[0][3] = 'x'; }, '知らない応じ方');
  bad((t) => { t.log[0][1] = s.round + 1; }, '未来の節');
  bad((t) => { t.log[0][0] = s.season + 1; }, '未来の季');
  bad((t) => { t.log[0][0] = 0; }, '季が 0');
  bad((t) => { t.log[0][1] = 1.5; }, '節が小数');
  bad((t) => { t.log.unshift([s.season, s.round, 'praise', 'bond']); }, '順序（同じ週が2つ）');
  bad((t) => { t.log = [[s.season, s.round - 1, 'praise', 'bond'], [s.season, s.round - 2, 'minutes', 'listen']]; }, '順序（古い順でない）');
  bad((t) => { t.log = Array.from({ length: TALK.logMax + 1 }, (_, i) => [1, i % 30 + 1, 'minutes', 'later']); }, '多すぎる');
  bad((t) => { t.rapport.manager = 0; }, '信頼 0');
  bad((t) => { t.rapport.manager = -1; }, '信頼が負');
  bad((t) => { t.rapport.manager = TALK.rapportMax + 1; }, '信頼が上限超え');
  bad((t) => { t.rapport.manager = 1.5; }, '信頼が小数');
  bad((t) => { t.rapport.manager = '3'; }, '信頼が文字');
  bad((t) => { t.rapport.hero = 3; }, '主人公自身');
  bad((t) => { t.rapport[''] = 3; }, '空の id');
  bad((t) => { t.rapport['x'.repeat(40)] = 3; }, '長すぎる id');
  assert.ok(e0().length === 4);
  // 旧版（版6以前）は使えない（移行なし）。面談の記録があっても同じ
  for (const v of [1, 5, 6]) {
    const d = JSON.parse(serialize(s)); d.version = v;
    assert.throws(() => deserialize(JSON.stringify(d)), (e) => e instanceof SuccessVersionError && e.schema === v && !e.newer && /使えません/.test(e.message), `版${v}`);
  }
  const f = JSON.parse(serialize(s)); f.version = VERSION + 1; assert.throws(() => deserialize(JSON.stringify(f)), (e) => e instanceof SuccessVersionError && e.newer);
});
// 信頼の引き継ぎ（年度更新・移籍）
const offseasonWithOffers = () => {
  for (let seed = 1; seed < 80; seed++) {
    let s = newSuccess(seed); s = joinClub(s, s.offers.at(-1).id);
    while (s.phase === 'season') s = week(s);
    s = startSeason(advanceYear(s));
    while (s.phase === 'season') s = week(s);
    s.hero.play.ab = s.hero.play.ab.map(() => 200); s.hero.play.development.ceiling = s.hero.play.development.ceiling.map((c) => Math.max(c, 200)); s.hero.pot = 200; s.hero.eval = 80; s.hero.contract.until = s.season + 1;
    s.hero.talk = { log: [[1, 5, 'minutes', 'listen']], rapport: { manager: 4, [s.club.players[0].id]: 3, [s.club.players[1].id]: 2, ghost: 1 } };
    const y = advanceYear(s); if (y.transferOffers.length) return { before: s, year: y };
  }
  throw new Error('移籍オファーが付く状態が見つからない');
};
await test('引き継ぎ: 年度更新（去った選手・交代した監督の信頼は外す）・移籍（0から）・記録（log）は残る・検査を通る', () => {
  const { before, year } = offseasonWithOffers(), ids = new Set(year.club.players.map((p) => p.id)), r = year.hero.talk.rapport;
  ok(year); assert.deepEqual(year.hero.talk.log, before.hero.talk.log);
  assert.equal(Object.hasOwn(r, 'ghost'), false, '去った（いない）選手の信頼は外れる');
  for (const id of Object.keys(r)) assert.ok(id === 'manager' || ids.has(id));
  assert.equal(Object.hasOwn(r, 'manager'), !year.report.manager.changed, '監督が替われば監督の信頼は 0');
  for (const p of [before.club.players[0], before.club.players[1]]) assert.equal(Object.hasOwn(r, p.id), ids.has(p.id), '残った選手の信頼は残る');
  const moved = acceptTransfer(year, year.transferOffers[0].id); ok(moved);
  assert.deepEqual(moved.hero.talk.rapport, {}); assert.deepEqual(moved.hero.talk.log, before.hero.talk.log);
  // 面談の記録が無いセーブは、年度更新・移籍でも記録を作らない
  const none = structuredClone(before); delete none.hero.talk; const y2 = advanceYear(none); assert.equal(y2.hero.talk, undefined); ok(y2);
});
await test('既存への影響: 面談に答えなければ、状態は面談を入れる前と同じ（talk の項目が増えない）', () => {
  let s = quiet(8, 0); let t = structuredClone(s);
  for (let r = 0; r < ROUNDS; r++) { s = week(s); t = week(t); talkOffer(s); }
  assert.deepEqual(s, t); assert.equal(s.hero.talk, undefined); ok(s);
  assert.equal(TALK.chance > 0 && TALK.chance <= 100, true);
});
console.log(`successInterview: ${passed} 件 OK`);
