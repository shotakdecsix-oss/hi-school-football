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
  AGE_RATE, GROWTH, MIN_HEALTHY, FATIGUE_FREE } from './consts.js';
import { HERO_ID } from './player.js';
import { SCENES } from './scenes.js';
import { addGauge } from './practice.js';
import { squad } from './fixture.js';
import { P, rand } from './rng.js';

export const matchDay = (state) => state.clock.day + MATCH_OFFSET;
export const heroAge = (hero, day) => Math.floor((day - hero.born) / 365.25);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const keys = Object.keys(AB);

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
function practiceDay(hero, scene, intensity, day) {
  const age = heroAge(hero, day), ageRate = AGE_RATE.find(([max]) => age <= max)[1];
  const quality = trainingFatigueFactor(Math.max(0, hero.play.cond.fatigue - FATIGUE_FREE)) * moodTrainingFactor(hero, day), work = 0.5 + hero.pers.work / 100;
  // 高卒直後は youthAbility.js の高校3年の成長の型を使う
  const youth = { ...hero, grade: 3 };
  for (let k = 0; k < NAB; k++) {
    if (k >= AB.GKR) continue; // 段階1の主人公は GK ではない
    const room = clamp((abilityCeiling(hero, k) - hero.play.ab[k]) / 45, 0, 1.25);
    const weight = ((scene.weights[keys[k]] ?? 0) * GROWTH.specific + GROWTH.foundation) * INTENSITIES[intensity].gain;
    hero.points[k] += Math.round(weight * 100 * quality * work * developmentRate(youth, k) * ageRate * room * GROWTH.mult);
  }
}
// 試合の前まで（練習4日と休み1日）を進めた写し。同じ状態からは必ず同じ結果になる。
// plan が無い（まだ決めていない）ときは、場面なし・通常の強度で体を動かす。
export function practiced(state) {
  const next = structuredClone(state), players = squad(next);
  const intensity = next.plan?.intensity ?? 'normal';
  const scene = next.plan ? SCENES[next.plan.scene] : { weights: {}, load: MENUS.tactics.load };
  next.hero.points = Array(NAB).fill(0);
  let trained = false;
  for (let offset = 0; offset < MATCH_OFFSET; offset++) {
    const day = next.clock.day + offset;
    for (const p of players) {
      const cond = p.play.cond, hero = p.id === HERO_ID;
      recover(p, day);
      if (!TRAIN_DAYS.includes(offset) || injured(p, day)) cond.fatigue = clamp(cond.fatigue - REST_RECOVERY, 0, 100);
      else {
        const level = hero ? intensity : 'normal', load = hero ? scene.load : TEAM_LOAD;
        if (hero) { practiceDay(p, scene, level, day); trained = true; }
        cond.fatigue = clamp(cond.fatigue + Math.round(load * INTENSITIES[level].load * 2) - 4, 0, 100);
        const healthy = players.filter((q) => !injured(q, day));
        const keepers = healthy.filter((q) => q.play.mainPosition === 'GK').length;
        if (hero || healthy.length > MIN_HEALTHY && (p.play.mainPosition !== 'GK' || keepers > 1))
          trainingInjury(next, p, day, INTENSITIES[level].load);
      }
      moveForm(next, p, day);
    }
  }
  for (const p of players) recover(p, matchDay(next));
  if (trained && next.plan) {
    next.hero.focus = { scene: next.plan.scene, weeks: FOCUS_WEEKS };
    addGauge(next.hero, next.plan.scene, GAUGE_PRACTICE);
  }
  return next;
}
// 試合と週の残りを反映する。state は practiced の戻り値（書き換える）。played は試合の結果。
export function finishWeek(state, played) {
  const { input, events } = played.replay, day = matchDay(state), players = squad(state);
  const minutes = matchPlayerStats(input, events);
  const injuries = new Map(matchInjuries(input, events).filter((x) => x.team === 0).map((x) => [x.id, x]));
  for (const p of players) {
    const cond = p.play.cond, min = (minutes.get(p.id)?.ticks ?? 0) / 1200, out = injured(p, day);
    cond.fatigue = clamp(cond.fatigue + matchFatigueIncrease(min), 0, 100);
    const row = injuries.get(p.id);
    if (row) {
      const type = INJURIES[row.kind];
      hurt(p, row.kind, day + 1 + rand(state.seed, P.matchInjury, `${state.season}:${state.round}:${p.id}`, row.t, type.min, type.max), day);
    }
    cond.fatigue = clamp(cond.fatigue - (out ? REST_RECOVERY : min > 0 ? MATCH_PLAYED_RECOVERY : MATCH_UNUSED_RECOVERY), 0, 100);
    moveForm(state, p, day);
    cond.fatigue = clamp(cond.fatigue - REST_RECOVERY, 0, 100);
    moveForm(state, p, day + 1);
    reviewPlayerMood(p, state.clock.day + DAYS_PER_WEEK, { teamPlayed: !out, minutes: Math.round(min) });
    recover(p, state.clock.day + DAYS_PER_WEEK);
  }
  return growHero(state.hero);
}
// 貯まった点を能力にし、意識の残り週と習得を進める。戻り値: この週の主人公の変化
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
  const learned = [];
  for (const [scene, value] of Object.entries(hero.gauge)) {
    if (value < GAUGE_MAX || hero.play.traits.length >= LEARN_MAX) continue;
    hero.play.traits.push(scene);
    delete hero.gauge[scene];
    learned.push(scene);
  }
  return { gains, learned };
}
