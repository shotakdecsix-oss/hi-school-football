// サクセス段階2 Y4-a: キャンプ（sim/success/camp.js）。暦・重点の効き・飛躍の確率・保存と復元・初年度と2年目以降。エンジンは回さない。
import assert from 'node:assert/strict';
import { newSuccess, joinClub, advanceWeek, prepareMatch, advanceYear, startCamp, setCampFocus, advanceCamp, setTraining, breakChance, openingDay, seasonStartDay } from '../success/state.js';
import { skipCamp } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { serialize, deserialize, unpack } from '../success/save.js';
import { overall } from '../success/player.js';
import { campGroup, practiced } from '../success/week.js';
import { CAMP_WEEKS, CAMP_TRAIT_GAUGE, BREAK } from '../success/consts.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { SCENES } from '../success/scenes.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK successCamp: ${name}`); passed++; }
const ok = (s) => assert.deepEqual(checkSuccess(s), []);
const camp = (seed, focus = 'tech', scene = 'run_behind') => {
  let s = newSuccess(seed); s = joinClub(s, s.offers[0].id);
  if (focus) s = setCampFocus(s, focus);
  return scene ? setTraining(s, { scene, intensity: 'normal' }) : s;
};
const through = (s) => { const log = []; while (s.phase === 'camp') { const o = advanceCamp(s); log.push(o); s = o.state; } return [s, log]; };
const week = (s) => { // 主人公が先発90分の1週（エンジンなし）
  const p = prepareMatch(s);
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [1, 1], hero: { status: 'start', min: 90, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }).state;
};
const groupSum = (s, focus) => campGroup(focus).reduce((n, k) => n + s.hero.play.ab[k] + s.hero.bank[k] / 1e6, 0);

await test('初年度: 入団直後にキャンプ（3週）→ 開幕。暦・検査・重点が要る・重点は最初の週の前だけ', () => {
  let s = newSuccess(11);
  s = joinClub(s, s.offers[0].id);
  assert.deepEqual([s.phase, s.clock.day, s.round, s.camp, s.report], ['camp', 0, 0, { week: 0, focus: null }, null]);
  ok(s);
  assert.throws(() => advanceCamp(s), /重点を選んでください/);
  assert.throws(() => setCampFocus(s, 'mental'), /不正/);
  s = setCampFocus(s, 'tech');
  const frozen = structuredClone(s);
  for (let w = 1; w <= CAMP_WEEKS; w++) {
    const o = advanceCamp(s);
    assert.deepEqual(s, frozen); // 元の状態は変えない
    s = o.state;
    ok(s);
    if (w < CAMP_WEEKS) { assert.deepEqual([s.phase, s.clock.day, s.camp.week, o.camp], ['camp', 7 * w, w, null]); assert.throws(() => setCampFocus(s, 'body'), /重点を決められる/); }
    else assert.deepEqual([s.phase, s.clock.day, s.round, s.camp, !!o.camp], ['season', openingDay(1), 0, null, true]);
    Object.assign(frozen, structuredClone(s));
  }
  assert.throws(() => advanceCamp(s), /キャンプ中ではありません/);
  s = week(s);
  assert.deepEqual([s.round, s.clock.day], [1, openingDay(1) + 7]);
});
await test('2年目以降: 年度更新 → オフ → キャンプ3週 → 次の開幕（暦は季の始めから）・解雇のあとの入団もキャンプ', () => {
  let s = skipCamp(camp(5, null, null));
  while (s.phase === 'season') s = week(s);
  const y = advanceYear(s);
  assert.equal(y.phase, 'offseason');
  const c = startCamp(y);
  assert.deepEqual([c.phase, c.season, c.clock.day, c.camp, c.report], ['camp', 2, seasonStartDay(2), { week: 0, focus: null }, null]);
  ok(c);
  assert.throws(() => startCamp(c), /キャンプを始められる/);
  const [t] = through(setCampFocus(c, 'body'));
  assert.deepEqual([t.phase, t.season, t.clock.day], ['season', 2, openingDay(2)]);
  ok(t);
  assert.equal(t.history.length, 1);
});
await test('重点の効き: 体づくり・技術は群の成長が約+50%、体づくりは疲労・怪我の危険も上がる、特性は習得ゲージ +3 毎週', () => {
  const gain = (focus, scene) => { const s = camp(21, focus, scene), [t] = through(s); return [t, groupSum(t, focus) - groupSum(s, focus)]; };
  const base = (focus) => { const s = camp(21, focus === 'body' ? 'tech' : 'body', 'run_behind'), [t] = through(s); return groupSum(t, focus) - groupSum(s, focus); };
  const [bodyT, bodyG] = gain('body', 'run_behind'), [techT, techG] = gain('tech', 'run_behind');
  assert.ok(bodyG > 1.3 * base('body') - 0.05 && techG > 1.3 * base('tech') - 0.05, `body ${bodyG} tech ${techG}`);
  assert.ok(bodyG > 0 && techG > 0);
  // 疲労: 体づくりは技術より1週目の主人公の疲労が高い（同じ場面・強度）
  const f = (focus) => practiced(camp(21, focus, 'run_behind')).hero.play.cond.fatigue; // 週の終わりの休みの前
  assert.ok(f('body') > f('tech'), `${f('body')} ${f('tech')}`);
  // 特性: 特性系の場面なら +1（練習）+3（重点）。ほかの重点は +1
  const g = (focus) => advanceCamp(camp(21, focus, 'one_touch')).state.hero.gauge.one_touch ?? 0;
  assert.deepEqual([g('trait'), g('tech'), g('body')], [1 + CAMP_TRAIT_GAUGE, 1, 1]);
  assert.equal(SCENES.one_touch.kind, 'trait');
  void bodyT; void techT;
});
await test('飛躍: 決定的・潜在を超えない・確率の式（年齢・遅咲き・伸びしろ・努力・疲労）・上限と下限', () => {
  const s = camp(31, 'tech'), a = through(s)[1].at(-1).camp, b = through(s)[1].at(-1).camp;
  assert.deepEqual(a, b);
  const last = (seed, focus = 'tech') => { let x = camp(seed, focus); x.camp.week = CAMP_WEEKS - 1; x.clock.day = 14; return x; };
  const x = last(32), c0 = breakChance(x);
  assert.ok(c0 >= 0 && c0 <= BREAK.cap);
  const old = structuredClone(x); old.hero.born -= 365 * 5;
  assert.equal(breakChance(old), c0 - BREAK.young);
  const tired = structuredClone(x); tired.hero.play.cond.fatigue = BREAK.tiredFatigue;
  assert.equal(breakChance(tired), c0 + BREAK.tired);
  const big = structuredClone(x); big.hero.pers.work = 99; big.hero.play.development.maturity = 'late'; big.hero.pot = 999;
  assert.ok(breakChance(big) <= BREAK.cap);
  const low = structuredClone(old); low.hero.pers.work = 0; low.hero.play.cond.fatigue = 99; low.hero.pot = 0;
  assert.equal(breakChance(low), BREAK.base + BREAK.tired);
});
await test('飛躍の分布: 成功率が確率の平均と合う（2000回・3σ）・成功のとき総合力が目安どおり伸びる・潜在は超えない', () => {
  const N = 2000;
  let hits = 0, sumP = 0, varP = 0, gainSum = 0, gainN = 0, missSum = 0, missN = 0;
  for (let i = 0; i < N; i++) {
    const focus = ['body', 'tech'][i % 2], s = camp(1000 + i, focus);
    s.camp.week = CAMP_WEEKS - 1; s.clock.day = 14;
    const p = breakChance(s) / 100, o = advanceCamp(s);
    sumP += p; varP += p * (1 - p);
    assert.equal(o.state.phase, 'season');
    const r = o.camp;
    for (const [k, , to] of r.gains) assert.ok(to <= Math.max(o.state.hero.play.development.ceiling[k], s.hero.play.ab[k]));
    if (r.success) { hits++; gainSum += r.ovr[1] - r.ovr[0]; gainN++; } else { missSum += r.ovr[1] - r.ovr[0]; missN++; }
  }
  assert.ok(Math.abs(hits - sumP) < 3 * Math.sqrt(varP), `成功 ${hits} 期待 ${sumP.toFixed(0)}`);
  const mean = gainSum / gainN, miss = missSum / missN;
  console.log(`  飛躍 ${hits}/${N}（期待 ${sumP.toFixed(0)}）・成功時の総合力 +${(mean).toFixed(2)}・不発 +${miss.toFixed(2)}（能力の単位 0.1）`);
  assert.ok(mean >= 1.5 && mean <= 4, `総合力 +${mean}`);
  assert.ok(miss >= 0 && miss < 1);
});
await test('保存→復元: キャンプの途中・開幕直後も保存して戻すと同じ・旧セーブ（版4）は使えないまま', () => {
  let s = camp(41, 'body');
  for (let w = 0; w < CAMP_WEEKS; w++) {
    assert.deepEqual(deserialize(serialize(s)), s);
    s = advanceCamp(s).state;
  }
  assert.deepEqual(deserialize(serialize(s)), s);
  const old = JSON.parse(serialize(s)); old.version = 4;
  assert.throws(() => unpack(old), (e) => e.name === 'SuccessVersionError' && e.schema === 4);
  // 暦の検査: キャンプの日付が合わないと弾く
  const c = camp(41, 'body'); c.clock.day = 3;
  assert.ok(checkSuccess(c).length > 0);
});
console.log(`successCamp: ${passed} 件通過`);
