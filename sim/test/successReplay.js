// サクセスの「場面の再生」: 場面ごとの採点の積み上げが、試合後の採点と一致する。刻み付きの実行は結果を変えない。
import assert from 'node:assert/strict';
import { newSuccess } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { prepareMatch, runMatch, runMatchMarks, heroSpell } from '../success/match.js';
import { matchFacts } from '../success/judge.js';
import { rating, ratingParts } from '../success/rating.js';
import { replayPlan, shownRating, REPLAY, KINDS } from '../success/replay.js';
import { HERO_ID } from '../success/player.js';
import { EV } from '../../engine/consts.js';
import { seedWhere } from './seedSearch.js';

const heroSlot = (r) => heroSpell(r.replay.input, r.replay.events).slot;
const shotsXg = (facts) => facts.mine.reduce((a, s) => a + s.xg, 0);
async function test(name, fn) { await fn(); console.log(`OK successReplay: ${name}`); }
const joined = (seed) => { const s = newSuccess(seed); return joinClub(s, s.offers[0].id); };
const isStart = (seed) => prepareMatch(joined(seed)).status === 'start';
const seeds = [seedWhere(1, isStart, { max: 500, label: 'start' })];
seeds.push(seedWhere(seeds[0] + 1, isStart, { max: 500, label: 'start2' }));
const position = (p) => p.rosters[0].find((x) => x.id === HERO_ID).play.mainPosition;
const factsOf = (r, extra = {}) => { const events = extra.events ?? r.replay.events; return matchFacts({ events, cues: r.hero.cues, stats: r.hero.stats, spell: heroSpell(r.replay.input, events), min: r.hero.min, choices: r.judge.choices ?? [] }); };

// 積み上げの確認（どの試合にも使う）
function checkPlan(p, r, extra, plan) {
  assert.ok(plan, '出場した試合は台本ができる');
  // 内訳の合計 = 試合後の採点（丸める前）。rating() 本体とそろっている
  const facts = factsOf(r, extra), parts = ratingParts(facts, position(p), r.judge.match.met);
  assert.equal(rating(facts, position(p), r.judge.match.met), r.judge.rating);
  assert.equal(shownRating(plan.total), r.judge.rating);
  assert.equal(plan.final, r.judge.rating);
  assert.ok(Math.abs(plan.total - 6 - Object.values(parts).reduce((a, b) => a + b, 0)) < 1e-9);
  // 場面（beats）で動いた分 + 最後の総合 = 合計。前後がつながる
  let run = plan.base;
  for (const b of plan.beats) { assert.ok(Math.abs(b.before - run) < 1e-9); run += b.delta; assert.ok(Math.abs(b.after - run) < 1e-9); assert.ok(KINDS[b.kind]); }
  assert.ok(Math.abs(run + plan.rest - plan.total) < 1e-9);
  // 再生する場面: 時刻順・重ならない・30秒〜1分に収まる・速さの関数が区間の終わりに着く
  const sum = plan.scenes.reduce((a, s) => a + s.dur, 0);
  assert.ok(plan.scenes.length <= REPLAY.maxScenes && sum <= 60, `再生 ${sum}秒`);
  plan.scenes.forEach((s, i) => {
    assert.ok(s.from < s.to && s.dur > 3 && s.dur < 16, JSON.stringify([s.from, s.to, s.dur, s.label]));
    assert.equal(s.at(0), s.from); assert.equal(s.at(s.dur + 1), s.to);
    for (let e = 0.5; e < s.dur; e += 0.5) assert.ok(s.at(e) >= s.at(e - 0.5));
    if (i) assert.ok(s.from >= plan.scenes[i - 1].to, '場面が重ならない');
    assert.ok(Math.abs(s.rateBefore - s.beats[0].before) < 1e-9);
  });
}

await test('刻み付きの実行は runMatch と同じ結果・場面の積み上げが試合後の採点と一致', () => {
  for (const [i, seed] of seeds.entries()) {
    const p = prepareMatch(joined(seed)), m = runMatchMarks(p);
    if (!i) assert.deepEqual(m.result, runMatch(p)); // 刻みを変えても同じ試合
    checkPlan(p, m.result, m, replayPlan(p, m.result, m, position(p)));
  }
});

await test('得点・アシスト・失点・練習の成果が入った試合（記録を差し替え）でも一致', () => {
  const p = prepareMatch(joined(seeds[0])), m = runMatchMarks(p), r = structuredClone(m.result), slot = heroSlot(r);
  const t = Math.round(r.replay.events.find((e) => e[1] === EV.FULL)[0] / 3);
  // 得点とアシストを1つずつ・主人公が出ている時間に足し、統計と練習の成果も合わせる
  // 主人公がもともと関わった得点は外す（アシストが2つになると 0.5 が分け合いになる。特定の試合の中身に頼らない）
  const events = [...m.events.filter((e) => !(e[1] === EV.GOAL && e[2] === 0 && (e[3] === slot || e[4] === slot))), [t, EV.SHOT, 0, slot, 0.4, 40, 0, 0], [t + 20, EV.GOAL, 0, slot, -1, 0], [t + 400, EV.GOAL, 0, 5, slot, 0], [t + 800, EV.GOAL, 1, 12, -1, 0]].sort((a, b) => a[0] - b[0]);
  r.replay.events = events.filter((e) => [1, 2, 4, 5, 7, 10, 14, 15, 17].includes(e[1]));
  r.hero.stats = { ...r.hero.stats, goals: 1, ast: 1, xg: (r.hero.stats.xg ?? 0) + 0.4, shots: (r.hero.stats.shots ?? 0) + 1, sot: (r.hero.stats.sot ?? 0) + 1 };
  r.judge = { ...r.judge, fruits: [t + 100, t + 2000], rating: null };
  const extra = { marks: m.marks, events }, facts = factsOf(r, extra);
  r.judge.rating = rating(facts, position(p), r.judge.match.met);
  const plan = replayPlan(p, r, extra, position(p));
  checkPlan(p, r, extra, plan);
  const goal = plan.beats.find((b) => b.kind === 'goal'), assist = plan.beats.find((b) => b.kind === 'assist');
  assert.ok(goal && goal.delta >= 0.5, '得点は +0.5 以上（決定機の加点が足される）');
  assert.ok(assist && Math.abs(assist.delta - 0.5) < 1e-9, 'アシストは +0.5');
  assert.ok(plan.beats.some((b) => b.kind === 'fruit' && b.note === '先週の練習が生きた！'), '練習の成果の一言');
  assert.ok(plan.scenes.some((s) => s.beats.some((b) => b.kind === 'goal')), '得点の場面は必ず再生に入る');
});

await test('出場していない試合は台本なし', () => {
  const p = prepareMatch(joined(seeds[0])), m = runMatchMarks(p), r = structuredClone(m.result);
  r.hero = { ...r.hero, min: 0, stats: null };
  assert.equal(replayPlan(p, r, m, position(p)), null);
});
