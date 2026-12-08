// サクセス段階2 Y4-a: キャンプ（sim/success/camp.js）。暦・重点の効き・飛躍の確率・保存と復元・初年度と2年目以降。エンジンは回さない。
import assert from 'node:assert/strict';
import { newSuccess, joinClub, advanceWeek, prepareMatch, advanceYear, startCamp, setCampFocus, advanceCamp, startStyleWeek, prepareCampMatch, setTraining, breakChance, openingDay, seasonStartDay } from '../success/state.js';
import { campEval, evaluate, evaluateSub } from '../success/rating.js';
import { initialStyle, styleFit, styleGrowth } from '../success/style.js';
import { injured } from '../injuries.js';
import { skipCamp } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { serialize, deserialize, unpack } from '../success/save.js';
import { overall } from '../success/player.js';
import { campGroup, practiced } from '../success/week.js';
import { CAMP_WEEKS, CAMP_TRAIT_GAUGE, BREAK, STYLE_FIT, ROLES, SUB_EVAL, CAMP_MATCH_EVAL, SPARK } from '../success/consts.js';
import { sparkHit } from '../success/practice.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { SCENES } from '../success/scenes.js';
import { HERO_ID } from '../success/player.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK successCamp: ${name}`); passed++; }
// 最終週の練習試合の仮の結果（エンジンなし）。最終週でなければ undefined
function fakeMatch(s, rating = 6, met = false) {
  const p = prepareCampMatch(s);
  return p && { season: p.season, round: 0, score: [1, 0], hero: { status: 'start', min: 90, stats: null, cues: [] },
    judge: { match: { id: p.request.match, met }, season: { id: p.request.season, met: false }, fruits: [], rating },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } };
}
const adv = (s, rating, met) => advanceCamp(s, fakeMatch(s, rating, met));
const ok = (s) => assert.deepEqual(checkSuccess(s), []);
const camp = (seed, focus = 'tech', scene = 'run_behind') => {
  let s = newSuccess(seed); s = joinClub(s, s.offers[0].id);
  if (focus) s = setCampFocus(s, focus);
  return scene ? setTraining(s, { scene, intensity: 'normal' }) : s;
};
const through = (s) => { const log = []; while (s.phase === 'camp') { const o = adv(s); log.push(o); s = o.state; } return [s, log]; };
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
    const o = adv(s);
    assert.deepEqual(s, frozen); // 元の状態は変えない
    s = o.state;
    ok(s);
    if (w < CAMP_WEEKS) { assert.deepEqual([s.phase, s.clock.day, s.camp.week, o.camp], ['camp', 7 * w, w, null]); assert.throws(() => setCampFocus(s, 'body'), /重点を決められる/); }
    else assert.deepEqual([s.phase, s.clock.day, s.round, s.camp, !!o.camp], ['season', openingDay(1), 0, null, true]);
    Object.assign(frozen, structuredClone(s));
  }
  assert.throws(() => adv(s), /キャンプ中ではありません/);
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
  // 特性: ひらめく週は (1（練習）+3（重点）)×倍率。ほかの重点は 1×倍率。外れの週は 0（B71）
  const lucky = (focus) => { const s = camp(21, focus, 'one_touch'); let n = 0; while (!sparkHit(s.seed, n + 1)) n++; s.hero.traitDrills = n; return s; };
  const g = (focus) => adv(lucky(focus)).state.hero.gauge.one_touch ?? 0;
  assert.deepEqual([g('trait'), g('tech'), g('body')], [(1 + CAMP_TRAIT_GAUGE) * SPARK.mult, SPARK.mult, SPARK.mult]);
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
    const p = breakChance(s) / 100, o = adv(s);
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
    s = adv(s).state;
  }
  assert.deepEqual(deserialize(serialize(s)), s);
  const old = JSON.parse(serialize(s)); old.version = 4;
  assert.throws(() => unpack(old), (e) => e.name === 'SuccessVersionError' && e.schema === 4);
  // 暦の検査: キャンプの日付が合わないと弾く
  const c = camp(41, 'body'); c.clock.day = 3;
  assert.ok(checkSuccess(c).length > 0);
});

await test('最終週の練習試合: 最終週・重点ありだけ組む・怪我なら無し・採点→評価の初期値 +0〜+3（上限は立場+10・下がらない）', () => {
  const s = camp(51, 'tech');
  assert.equal(prepareCampMatch(s), null); // 1週目
  const mid = structuredClone(s); mid.camp.week = 1; mid.clock.day = 7;
  assert.equal(prepareCampMatch(mid), null);
  const last = structuredClone(s); last.camp.week = CAMP_WEEKS - 1; last.clock.day = 14;
  const p = prepareCampMatch(last);
  assert.ok(p.camp && p.sub && p.status === 'start' && p.lineups[0].starters.some((x) => x.id === HERO_ID) && p.opponent !== last.club.name);
  assert.deepEqual(prepareCampMatch(last), p); // 決定的
  const noFocus = structuredClone(last); noFocus.camp.focus = null;
  assert.equal(prepareCampMatch(noFocus), null);
  const hurt = structuredClone(last); hurt.hero.play.cond.injury = { kind: 'strain', until: 99 };
  assert.ok(injured(hurt.hero, 19) && prepareCampMatch(hurt) === null);
  // 負傷者が重なって先発（GK1＋外野手10）を組めないときは、例外にせず練習試合なし（Y5）。状態を直接作る
  const gkOf = (x) => x.play.mainPosition === 'GK', hurtOut = (st, keep) => {
    const t = structuredClone(st); let left = keep;
    for (const x of [...t.club.players, t.hero]) if (!gkOf(x) && x.id !== HERO_ID) { if (left > 0) left--; else x.play.cond.injury = { kind: 'strain', until: 9999 }; }
    return t;
  };
  const few = hurtOut(last, 9); // 外野手の健康は 主人公＋9 = 10人
  assert.ok(prepareCampMatch(few) && prepareCampMatch(few).lineups[0].starters.length === 11);
  const short = hurtOut(last, 8); // 9人: GK が複数いれば健康な人数は 11 以上でも、先発は組めない
  assert.equal(prepareCampMatch(short), null);
  // 評価の式
  assert.deepEqual([9, 8, 7.5, 7, 6.5, 6, 5.5, null].map((r) => campEval(50, 45, r).gain), [3, 3, 2, 2, 1, 1, 0, 0]);
  assert.deepEqual(CAMP_MATCH_EVAL.map(([, n]) => n), [3, 2, 1]);
  assert.equal(campEval(50, 45, 9).after, 53);
  assert.equal(campEval(53, 45, 9).after, 55); // 立場45 + 10 まで
  assert.equal(campEval(60, 45, 9).after, 60); // 上限を超えていれば変わらない
  // 反映: 評価・記録・開幕
  const before = last.hero.eval, o = adv(last, 8, true);
  assert.equal(o.state.phase, 'season'); ok(o.state);
  assert.equal(o.match.report.eval.before, before);
  assert.equal(o.state.hero.eval, o.match.report.eval.after);
  assert.equal(o.state.hero.eval - before, Math.min(3, Math.max(0, ROLES[last.club.role].eval + SUB_EVAL.cap - before)));
  assert.deepEqual([o.state.subMatches.length, o.state.matches.length], [0, 0]); // サブ組・本戦の記録とは別（保存しない）
  assert.throws(() => advanceCamp(last, { ...fakeMatch(last), replay: { ...fakeMatch(last).replay, input: { ...p.input, seed: 1 } } }), /練習試合の結果/);
  // 怪我で組めない週は試合なしで開幕へ
  const oh = advanceCamp(hurt);
  assert.deepEqual([oh.match, oh.state.phase], [null, 'season']);
});
await test('最終週の練習試合: 実エンジンで1本（サブ組と同じ経路）。結果が検査を通り、評価が採点どおり', () => {
  const s = camp(52, 'tech'); s.camp.week = CAMP_WEEKS - 1; s.clock.day = 14;
  const o = advanceCamp(s), m = o.match;
  assert.ok(m && m.opponent && m.score.length === 2 && m.hero.min > 0);
  assert.equal(m.report.eval.gain, campEval(m.report.eval.before, ROLES[s.club.role].eval, m.report.rating).gain);
  ok(o.state);
  assert.deepEqual(advanceCamp(s).state, o.state); // 同じ状態からは同じ
});
await test('スタイル: 初期値は能力の傾向・標準は効きなし・旧セーブ（style が標準で adapt なし）は従来と同じ', () => {
  const counts = { std: 0, hold: 0, direct: 0 };
  for (let seed = 1; seed <= 300; seed++) counts[initialStyle(newSuccess(seed).hero)]++;
  console.log(`  初期スタイル（300人）: 標準 ${counts.std}・保持 ${counts.hold}・直接 ${counts.direct}`);
  assert.ok(counts.std > 0 && counts.hold >= 30 && counts.direct >= 30);
  const base = newSuccess(3).hero, hold = { ...base, style: 'hold' };
  assert.deepEqual([styleFit({ ...base, style: 'std' }, 'hold'), styleFit({}, 'hold'), styleFit(hold, 'hold'), styleFit(hold, 'direct'), styleFit(hold, 'std')], [0, 0, STYLE_FIT.same, STYLE_FIT.diff, STYLE_FIT.diff]);
  assert.deepEqual([styleGrowth({ style: 'direct' }, 'run_behind'), styleGrowth({ style: 'direct' }, 'body_block'), styleGrowth({ style: 'std' }, 'run_behind'), styleGrowth({}, 'one_touch')], [STYLE_FIT.growth, 1, 1, 1]);
  // 旧セーブ: adapt が無くても検査を通り、週は進み、評価は半分にならない
  const old = skipCamp(camp(53, null, null)); delete old.hero.adapt; old.hero.style = 'std';
  ok(old);
  const w = week(old);
  ok(w); assert.equal(w.hero.adapt, undefined);
});
await test('スタイルの効き: 評価の初期値 ±5（一致・不一致）・練習の成長 +10%・評価の増えが半分で3節', () => {
  // 1) 入団時の評価の初期値
  const evalAt = (style) => { const s = newSuccess(7); s.hero.style = style; const o = s.offers[0], j = joinClub(s, o.id); return [j.hero.eval - ROLES[o.role].eval, o.style]; };
  const o0 = newSuccess(7).offers[0];
  const [dStd] = evalAt('std'), [dHold, ms] = evalAt('hold');
  assert.equal(dStd, 0);
  assert.equal(dHold, ms === 'hold' ? STYLE_FIT.same : STYLE_FIT.diff);
  assert.ok(o0.style === ms);
  // 2) 練習の成長（同じ場面・同じ状態で、スタイルだけ違う）
  const g = (style, scene) => { const s = camp(54, 'tech', scene); s.hero.style = style; return practiced(s).hero.points.reduce((n, v) => n + v, 0); };
  const r = g('direct', 'run_behind') / g('std', 'run_behind');
  assert.ok(Math.abs(r - STYLE_FIT.growth) < 0.02, `成長比 ${r}`);
  assert.equal(g('direct', 'body_block'), g('std', 'body_block'));
  // 3) 評価の増えが半分（正の項目だけ・切り上げ）
  const full = evaluate(40, 45, { requestOk: true, seasonOk: true, rating: 7, fruits: 2 }), half = evaluate(40, 45, { requestOk: true, seasonOk: true, rating: 7, fruits: 2, half: true });
  assert.deepEqual([full.parts.request, full.parts.season, full.parts.rating, full.parts.fruit], [10, 3, 3, 2]);
  assert.deepEqual([half.parts.request, half.parts.season, half.parts.rating, half.parts.fruit], [5, 2, 2, 1]);
  const bad = evaluate(40, 45, { requestOk: false, seasonOk: false, rating: 5, fruits: 0, half: true });
  assert.equal(bad.parts.rating, -3); // 下がる分は半分にしない
  assert.deepEqual([evaluateSub(40, 35, { requestOk: true, rating: 7, half: true }).after, evaluateSub(40, 35, { requestOk: true, rating: 7 }).after], [44, 45]);
});
await test('スタイル調整の週: 練習なしで1週・スタイルと評価の相性が入れ替わる・直後3節だけ半分の印（adapt）・検査と保存', () => {
  const s = camp(55, 'tech', null), ms = s.manager.style, from = s.hero.style, to = ['std', 'hold', 'direct'].find((x) => x !== from && x !== 'std') ?? 'hold';
  assert.throws(() => startStyleWeek(s, from), /スタイルが不正/);
  assert.throws(() => startStyleWeek(s, 'x'), /スタイルが不正/);
  const t = startStyleWeek(setTraining(s, { scene: 'run_behind', intensity: 'normal' }), to);
  assert.deepEqual([t.plan, t.camp.style], [null, to]); ok(t);
  assert.deepEqual(deserialize(serialize(t)), t);
  const o = adv(t);
  assert.deepEqual([o.state.hero.style, o.state.hero.adapt, o.state.camp.style, o.style], [to, STYLE_FIT.rounds, undefined, to]);
  assert.equal(o.state.hero.eval - s.hero.eval, styleFit({ style: to }, ms) - styleFit({ style: from }, ms));
  ok(o.state);
  // 開幕後: 3節で adapt が 0 になる（出場がなくても数える）
  let x = through(o.state)[0];
  assert.equal(x.hero.adapt, STYLE_FIT.rounds);
  const left = [];
  for (let i = 0; i < 4; i++) { x = week(x); left.push(x.hero.adapt); }
  assert.deepEqual(left, [2, 1, 0, 0]);
  // 練習と違い、最終週に使っても練習試合は行われる
  const last = structuredClone(s); last.camp.week = CAMP_WEEKS - 1; last.clock.day = 14;
  const l = adv(startStyleWeek(last, to), 7);
  assert.ok(l.match && l.style === to && l.state.hero.style === to);
});
console.log(`successCamp: ${passed} 件通過`);
