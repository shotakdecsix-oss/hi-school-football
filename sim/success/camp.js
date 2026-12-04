// シーズン前キャンプ（設計 docs/設計/サクセス年度またぎ.md §5）。3週の練習＋重点＋最後の「飛躍」の抽選。試合・プレースタイルは Y4-b。
// 関数は元の状態を変えない。乱数は状態を持たない rand（用途 campBreak）。エンジンは使わない。
import { AB, NAB } from '../../engine/abil.js';
import { abilityCeiling } from '../youthAbility.js';
import { CAMP_FOCUS, CAMP_WEEKS, CAMP_TRAIT_GAUGE, BREAK } from './consts.js';
import { seasonStartDay, openingDay } from './days.js';
import { practiced, finishCampWeek, campGroup, heroAge } from './week.js';
import { addGauge } from './practice.js';
import { SCENES } from './scenes.js';
import { overall } from './player.js';
import { P, rand } from './rng.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
// キャンプを始める（入団直後・オフのあと）。重点はまだ無い
export function enterCamp(state) {
  const next = structuredClone(state);
  Object.assign(next, { phase: 'camp', camp: { week: 0, focus: null }, report: null, round: 0, plan: null });
  next.clock.day = seasonStartDay(next.season);
  return next;
}
// 重点を決める（最初の週の前だけ）
export function setCampFocus(state, focus) {
  if (state.phase !== 'camp' || state.camp.week !== 0) throw new Error('重点を決められる状態ではありません');
  if (!CAMP_FOCUS.includes(focus)) throw new Error('重点が不正です');
  const next = structuredClone(state);
  next.camp.focus = focus;
  return next;
}
// 飛躍の対象にする能力: 体づくり・技術は決まった群、特性は最終週の練習の場面が伸ばす能力（場面が無ければ空）
function breakGroup(state) {
  const { focus } = state.camp;
  if (focus !== 'trait') return campGroup(focus);
  return Object.keys(SCENES[state.plan?.scene]?.weights ?? {}).map((n) => AB[n]);
}
// 飛躍の確率（%）
export function breakChance(state) {
  const hero = state.hero, age = heroAge(hero, openingDay(state.season)), cond = hero.play.cond;
  const c = BREAK.base + (age <= BREAK.youngAge ? BREAK.young : 0) + (hero.play.development?.maturity === 'late' ? BREAK.late : 0) +
    (hero.pot - overall(hero) >= BREAK.gap ? BREAK.gapAdd : 0) + (hero.pers.work >= BREAK.workMin ? BREAK.work : 0) +
    (cond.fatigue >= BREAK.tiredFatigue || cond.injury ? BREAK.tired : 0);
  return clamp(c, 0, BREAK.cap);
}
// 最終日の抽選。state は書き換える。戻り値: { focus, chance, success, gains: [[能力, 前, 後]], ovr: [前, 後] }
function breakthrough(state) {
  const hero = state.hero, group = breakGroup(state), chance = breakChance(state), before = [...hero.play.ab], ovr0 = overall(hero);
  const success = rand(state.seed, P.campBreak, `${state.season}:${hero.id}`, 0, 0, 99) < chance;
  for (const k of group) {
    const cap = abilityCeiling(hero, k), room = Math.max(0, cap - hero.play.ab[k]);
    hero.play.ab[k] += Math.min(room, success ? clamp(Math.round(BREAK.rate * room), BREAK.min, BREAK.max) : BREAK.miss);
  }
  const gains = [];
  for (let k = 0; k < NAB; k++) if (hero.play.ab[k] !== before[k]) gains.push([k, before[k], hero.play.ab[k]]);
  return { focus: state.camp.focus, chance, success, gains, ovr: [ovr0, overall(hero)] };
}
// キャンプを1週進める。重点が決まっていること。最後の週のあと、飛躍の抽選をして開幕（phase 'season'）へ。
// 戻り値: { state, week: {gains, learned}, camp: 最終週だけ breakthrough の結果 }
export function advanceCamp(state) {
  if (state.phase !== 'camp') throw new Error('キャンプ中ではありません');
  if (!state.camp.focus) throw new Error('重点を選んでください');
  const next = practiced(state);
  if (next.camp.focus === 'trait') addGauge(next.hero, next.plan?.scene, CAMP_TRAIT_GAUGE);
  const week = finishCampWeek(next);
  next.camp.week++;
  next.clock.day += 7;
  let camp = null;
  if (next.camp.week === CAMP_WEEKS) {
    camp = breakthrough(next);
    next.camp = null;
    next.phase = 'season';
    next.clock.day = openingDay(next.season);
  }
  return { state: next, week, camp };
}
