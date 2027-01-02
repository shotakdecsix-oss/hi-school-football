// 週ループ: 練習（試合の前）と、試合後の更新。成長・疲労・調子・士気・怪我の式は高校モードを流用する。
// チームメイトは段階1では成長しない（調子・疲労・怪我は動く）。どちらの関数も元の状態を変えない。
import { AB, NAB } from '../../engine/abil.js';
import { MENUS, INTENSITIES, REST_RECOVERY, MATCH_PLAYED_RECOVERY, MATCH_UNUSED_RECOVERY, matchFatigueIncrease,
  trainingFatigueFactor, matchPlayerStats } from '../training.js';
import { INJURIES, injured } from '../injuries.js';
import { matchInjuries } from '../matchEvents.js';
import { nextForm } from '../condition.js';
import { moodTrainingFactor, reviewPlayerMood } from '../playerMood.js';
import { abilityCeiling, developmentRate } from '../youthAbility.js';
import { TRAIN_DAYS, MATCH_OFFSET, DAYS_PER_WEEK, FOCUS_WEEKS, GAUGE_MAX, GAUGE_PRACTICE, LEARN_MAX, TEAM_LOAD,
  LV_GAUGE, AGE_RATE, GROWTH, MIN_HEALTHY, CAMP_TRAIT_GAUGE, FATIGUE_FREE, MATCH_EXP, NT_EXP, CAMP_EFFECT, PRACTICE_RELIEF, BODY_ABILITIES, TECH_ABILITIES } from './consts.js';
import { HERO_ID } from './player.js';
import { SCENES } from './scenes.js';
import { drillTrait, traitLevel, levelable } from './practice.js';
import { squad } from './fixture.js';
import { styleGrowth } from './style.js';
import { ntWeek } from './nt.js';
import { P, rand } from './rng.js';

export const matchDay = (state) => state.clock.day + MATCH_OFFSET;
export const heroAge = (hero, day) => Math.floor((day - hero.born) / 365.25);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const keys = Object.keys(AB);
// キャンプの重点が効く能力群（能力の番号）。特性の重点は能力群を持たない
export const campGroup = (focus) => (focus === 'body' ? BODY_ABILITIES : focus === 'tech' ? TECH_ABILITIES : []).map((n) => AB[n]);

function recover(p, day) {
  if (p.play.cond.injury && p.play.cond.injury.until <= day) p.play.cond.injury = null;
}
function moveForm(state, p, day) {
  p.play.cond.form = nextForm(p.play.cond.form, rand(state.seed, P.form, `${state.season}:${p.id}`, day, -3, 3));
}
// 同じ怪我が重なっても、復帰は早めない
// from は怪我をした日。主人公は、その季の離脱日数（hero.absent）に新しく増えた日数を足す（引退の確率に使う）
function hurt(p, kind, until, from) {
  const old = p.play.cond.injury;
  if (!old || old.until < until) {
    if (p.id === HERO_ID) p.absent += until - Math.max(from, old?.until ?? 0);
    p.play.cond.injury = { kind, until };
  }
}
function trainingInjury(state, p, day, effort) {
  const risk = 5 * effort * (0.5 + p.pers.inj / 100) * (1 + 3 * (p.play.cond.fatigue / 100) ** 2);
  const roll = (offset, hi = 9999) => rand(state.seed, P.trainInjury, `${state.season}:${p.id}`, day * 3 + offset, 0, hi);
  if (roll(0) >= risk) return;
  const severity = roll(1), kind = severity < 7000 ? 'bruise' : severity < 9400 ? 'sprain' : 'strain', type = INJURIES[kind];
  hurt(p, kind, day + 1 + type.min + roll(2, type.max - type.min), day);
}
// 主人公の1日の練習で貯まる成長の点（training.js の式。学年の代わりに年齢）
export function practiceDay(hero, scene, intensity, day, boost) {
  const age = heroAge(hero, day), ageRate = AGE_RATE.find(([max]) => age <= max)[1];
  const quality = trainingFatigueFactor(Math.max(0, hero.play.cond.fatigue - FATIGUE_FREE)) * moodTrainingFactor(hero, day), work = 0.5 + hero.pers.work / 100;
  // 高卒直後は youthAbility.js の高校3年の成長の型を使う
  const youth = { ...hero, grade: 3 };
  for (let k = 0; k < NAB; k++) {
    if (k >= AB.GKR) continue; // 段階1の主人公は GK ではない
    const room = clamp((abilityCeiling(hero, k) - hero.play.ab[k]) / 45, 0, 1.25);
    const weight = ((scene.weights[keys[k]] ?? 0) * GROWTH.specific + GROWTH.foundation) * INTENSITIES[intensity].gain;
    hero.points[k] += Math.round(weight * 100 * quality * work * developmentRate(youth, k) * ageRate * room * GROWTH.mult * (boost?.[k] ?? 1) * styleGrowth(hero, scene.id));
  }
}
// 週の offset 日目に練習するか、その日の後の疲労（load は場面の負荷、level は強度、mult はキャンプの重点の係数）。practiced と画面の見込み（practiceGuide.js）が同じ式を使う。
export const practiceDayOn = (p, offset, day) => TRAIN_DAYS.includes(offset) && !injured(p, day);
export const dayFatigue = (fatigue, train, load, level, mult = 1) =>
  clamp(train ? fatigue + Math.round(load * INTENSITIES[level].load * 2 * mult) - PRACTICE_RELIEF : fatigue - REST_RECOVERY, 0, 100);
// キャンプの重点の効きと、この週の能力ごとの成長の倍率
export function weekBoost(state) {
  const camp = CAMP_EFFECT[state.camp?.focus] ?? null, boost0 = camp?.growth ? Array.from({ length: NAB }, (_, k) => (campGroup(state.camp.focus).includes(k) ? camp.growth : 1)) : null;
  const ntBoost = ntWeek(state) && !injured(state.hero, state.clock.day) ? NT_EXP.camp : 1; // 代表の窓の週は合宿の重点継続（B65 N-4）
  return { camp, boost: ntBoost === 1 ? boost0 : Array.from({ length: NAB }, (_, k) => (boost0?.[k] ?? 1) * ntBoost) };
}
// 試合の前まで（練習4日と休み1日）を進めた写し。同じ状態からは必ず同じ結果になる。
// plan が無い（まだ決めていない）ときは、場面なし・通常の強度で体を動かす。
export function practiced(state) {
  const next = structuredClone(state), players = squad(next);
  const intensity = next.plan?.intensity ?? 'normal';
  const scene = next.plan ? SCENES[next.plan.scene] : { weights: {}, load: MENUS.tactics.load };
  next.hero.points = Array(NAB).fill(0);
  const { camp, boost } = weekBoost(next);
  let trained = false;
  for (let offset = 0; offset < MATCH_OFFSET; offset++) {
    const day = next.clock.day + offset;
    for (const p of players) {
      const cond = p.play.cond, hero = p.id === HERO_ID;
      recover(p, day);
      if (!practiceDayOn(p, offset, day)) cond.fatigue = dayFatigue(cond.fatigue, false);
      else {
        const level = hero ? intensity : 'normal', load = hero ? scene.load : TEAM_LOAD;
        if (hero) { practiceDay(p, scene, level, day, boost); trained = true; }
        cond.fatigue = dayFatigue(cond.fatigue, true, load, level, hero ? camp?.fatigue ?? 1 : 1);
        const healthy = players.filter((q) => !injured(q, day));
        const keepers = healthy.filter((q) => q.play.mainPosition === 'GK').length;
        if (hero || healthy.length > MIN_HEALTHY && (p.play.mainPosition !== 'GK' || keepers > 1))
          trainingInjury(next, p, day, INTENSITIES[level].load * (hero ? camp?.injury ?? 1 : 1));
      }
      moveForm(next, p, day);
    }
  }
  for (const p of players) recover(p, matchDay(next));
  if (trained && next.plan) {
    next.hero.focus = { scene: next.plan.scene, weeks: FOCUS_WEEKS };
  }
  // 特性のゲージ: 練習ぶんと、キャンプの重点=特性の上乗せ（離脱で練習できなくても入る）をまとめて1回の抽選にする
  const campTrait = next.phase === 'camp' && next.camp?.focus === 'trait' ? CAMP_TRAIT_GAUGE : 0;
  if (next.plan) drillTrait(next.hero, next.seed, next.plan.scene, (trained ? GAUGE_PRACTICE : 0) + campTrait);
  return next;
}
// 試合（本戦またはサブ組）で、チームの選手ごとの出場 tick。簡易モデルの試合は先発の90分扱い
function ticksOf(played) {
  if (played.simple) return new Map(Object.entries(played.minutes).map(([id, min]) => [id, min * 1200]));
  return new Map([...matchPlayerStats(played.replay.input, played.replay.events)].map(([id, row]) => [id, row.ticks]));
}
const injuriesOf = (played) => (played.replay ? matchInjuries(played.replay.input, played.replay.events).filter((x) => x.team === 0) : []);
// 試合経験（設計 §2.1）: 出場時間ぶん、その週の練習1日と同じ式の成長の点（hero.points）を MATCH_EXP 倍で足す。式そのものは変えない。
// 練習の場面は今週の予定（無ければ土台だけ）・強度は通常。疲労は試合の前の値で見る。
function matchExperience(state, minutes, day, mult = 1) {
  if (minutes <= 0) return;
  const scene = state.plan ? SCENES[state.plan.scene] : { weights: {} }, temp = { ...state.hero, points: Array(NAB).fill(0) };
  practiceDay(temp, scene, 'normal', day);
  for (let k = 0; k < NAB; k++) state.hero.points[k] += Math.round(temp.points[k] * MATCH_EXP * mult * Math.min(1, minutes / 90));
}
// 試合と週の残りを反映する。state は practiced の戻り値（書き換える）。played は本戦の結果、sub はサブ組の試合の結果（無ければ null）。
// 出場時間・怪我は、本戦・サブ組・カップ戦（その週にあれば）を合わせる（疲労・調子・士気・試合経験の式は本戦と同じ）。
// nt: 代表の窓の週の ntPlay の結果（B65）。主人公の疲労は代表の出場分を足して同じ式で見る。出場機会の不満（面談の minutes）は、この週を分母から除く（チームが試合をした週に数えない）。試合経験・怪我は N-4
export function finishWeek(state, played, sub = null, cup = null, nt = null) {
  const day = matchDay(state), players = squad(state);
  const ticks = ticksOf(played), subTicks = sub ? ticksOf(sub) : new Map(), cupTicks = cup ? ticksOf(cup) : new Map();
  const total = (id) => ((ticks.get(id) ?? 0) + (subTicks.get(id) ?? 0) + (cupTicks.get(id) ?? 0)) / 1200;
  const injuries = [['', injuriesOf(played)], ...(sub ? [['sub:', injuriesOf(sub)]] : []), ...(cup ? [['cup:', injuriesOf(cup)]] : [])];
  matchExperience(state, total(HERO_ID), day);
  if (nt) for (const g of nt.games) matchExperience(state, g.min, day, NT_EXP.match); // 代表の試合の経験（B65 N-4）
  for (const p of players) {
    const cond = p.play.cond, min = total(p.id), out = injured(p, day), away = !!nt && p.id === HERO_ID, played90 = away ? min + nt.min : min;
    cond.fatigue = clamp(cond.fatigue + matchFatigueIncrease(played90), 0, 100);
    if (away) cond.fatigue = clamp(cond.fatigue + NT_EXP.travel, 0, 100); // 遠征の疲労（B65 N-4）
    for (const [tag, rows] of injuries) {
      const row = rows.find((x) => x.id === p.id);
      if (!row) continue;
      const type = INJURIES[row.kind];
      hurt(p, row.kind, day + 1 + rand(state.seed, P.matchInjury, `${state.season}:${state.round}:${tag}${p.id}`, row.t, type.min, type.max), day);
    }
    cond.fatigue = clamp(cond.fatigue - (out ? REST_RECOVERY : played90 > 0 ? MATCH_PLAYED_RECOVERY : MATCH_UNUSED_RECOVERY), 0, 100);
    moveForm(state, p, day);
    cond.fatigue = clamp(cond.fatigue - REST_RECOVERY, 0, 100);
    moveForm(state, p, day + 1);
    reviewPlayerMood(p, state.clock.day + DAYS_PER_WEEK, { teamPlayed: !out && !away, minutes: Math.round(min) });
    recover(p, state.clock.day + DAYS_PER_WEEK);
  }
  return growHero(state.hero);
}
// キャンプの1週の残り（試合の代わりに休み2日）と、成長の反映。state は practiced の戻り値（書き換える）。試合も士気の見直しも無い
export function finishCampWeek(state) {
  const day = matchDay(state);
  for (const p of squad(state)) {
    const cond = p.play.cond;
    cond.fatigue = clamp(cond.fatigue - 2 * REST_RECOVERY, 0, 100);
    moveForm(state, p, day);
    moveForm(state, p, day + 1);
    recover(p, state.clock.day + DAYS_PER_WEEK);
  }
  return growHero(state.hero);
}
// 貯まった点を能力にし、意識の残り週・習得・特性のレベルを進める。戻り値: この週の主人公の変化
function growHero(hero) {
  const gains = [];
  for (let k = 0; k < NAB; k++) {
    hero.bank[k] += hero.points[k] * 6; // 1,000,000 で能力の 1（表示 0.1）
    const before = hero.play.ab[k];
    hero.play.ab[k] = Math.min(abilityCeiling(hero, k), before + Math.floor(hero.bank[k] / 1000000));
    hero.bank[k] %= 1000000;
    if (hero.play.ab[k] !== before) gains.push([k, before, hero.play.ab[k]]);
  }
  delete hero.points;
  if (hero.focus && --hero.focus.weeks === 0) hero.focus = null;
  // レベル: 習得より先に見る（この週に習得した特性は、次の週から）
  const leveled = [];
  for (const [scene, value] of Object.entries(hero.lvGauge ?? {})) {
    if (!levelable(hero, scene) || value < LV_GAUGE[traitLevel(hero, scene) - 1]) continue;
    const lv = traitLevel(hero, scene) + 1;
    (hero.traitLv ??= {})[scene] = lv;
    delete hero.lvGauge[scene];
    leveled.push({ id: scene, lv });
  }
  const learned = [];
  for (const [scene, value] of Object.entries(hero.gauge)) {
    if (value < GAUGE_MAX || hero.play.traits.length >= LEARN_MAX) continue;
    hero.play.traits.push(scene);
    delete hero.gauge[scene];
    learned.push(scene);
  }
  return { gains, learned, leveled };
}

// 代表の大会（オフ。B65 N-4）の1試合の効き。hero は書き換える。経験は週の成長と同じ式（土台だけ）を bank へ直接
export function ntCupExperience(hero, minutes, day) {
  if (minutes <= 0) return;
  const temp = { ...hero, points: Array(NAB).fill(0) };
  practiceDay(temp, { weights: {} }, 'normal', day);
  for (let k = 0; k < NAB; k++) {
    hero.bank[k] += Math.round(temp.points[k] * MATCH_EXP * NT_EXP.match * Math.min(1, minutes / 90)) * 6;
    // 1,000,000 を超えたぶんはここで能力にする（続けて試合をすると超えて、保存の検査に落ちる）
    if (hero.bank[k] >= 1000000) { hero.play.ab[k] = Math.min(abilityCeiling(hero, k), hero.play.ab[k] + Math.floor(hero.bank[k] / 1000000)); hero.bank[k] %= 1000000; }
  }
}
export function ntCupFatigue(hero, minutes, travel) {
  const cond = hero.play.cond;
  cond.fatigue = clamp(cond.fatigue + matchFatigueIncrease(minutes) + (travel ? NT_EXP.travel : 0), 0, 100);
}
// 試合中の負傷（matchInjuries の行）を主人公に反映。戻り値: 離脱の終わりの日
export function ntCupHurt(state, hero, row, key, day) {
  const type = INJURIES[row.kind];
  hurt(hero, row.kind, day + 1 + rand(state.seed, P.matchInjury, key, row.t, type.min, type.max), day);
}
