// シーズン前キャンプ（設計 docs/設計/サクセス年度またぎ.md §5）。3週の練習＋重点＋最後の「飛躍」の抽選。試合・プレースタイルは Y4-b。
// 関数は元の状態を変えない。乱数は状態を持たない rand（用途 campBreak）。エンジンは使わない。
import { AB, NAB } from '../../engine/abil.js';
import { abilityCeiling } from '../youthAbility.js';
import { STYLES } from '../../data/styles.js';
import { CAMP_FOCUS, CAMP_WEEKS, BREAK, GAUGE_FRUIT, STYLE_FIT, SUB_OPP_GAP, ROLES, EVAL_MIN, EVAL_MAX } from './consts.js';
import { seasonStartDay, openingDay } from './days.js';
import { practiced, finishCampWeek, finishWeek, matchDay, campGroup, heroAge } from './week.js';
import { runMatch } from './match.js';
import { createTeammates } from './club.js';
import { squad, ownIndex } from './fixture.js';
import { selectLineup, canLineup } from './lineup.js';
import { matchInput, inputTeam } from './matchInput.js';
import { matchRequest } from './request.js';
import { campEval } from './rating.js';
import { styleFit } from './style.js';
import { injured } from '../injuries.js';
import { addGauge, defaultInstr, checkInstr, centralSlot } from './practice.js';
import { SCENES } from './scenes.js';
import { overall, HERO_ID } from './player.js';
import { P, rand } from './rng.js';
import { clubKits } from './kits.js';
import { recordGrowth } from './growth.js';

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
// 今週をスタイル調整にあてる（練習の場面は無し）。週が終わると hero.style が変わる。camp.style は今週だけの印
export function startStyleWeek(state, style) {
  if (state.phase !== 'camp') throw new Error('キャンプ中ではありません');
  if (!Object.hasOwn(STYLES, style) || style === state.hero.style) throw new Error('スタイルが不正です');
  const next = structuredClone(state);
  next.plan = null; next.camp.style = style;
  return next;
}
// 最終週の練習試合（設計 §5。サブ組の試合と同じ形式）: 先発に主人公を入れ、別クラブのサブ組と90分。組めないとき（最終週でない・重点なし・怪我）は null。状態を変えない。
export function prepareCampMatch(state, { instr } = {}) {
  if (state.phase !== 'camp' || state.camp.week !== CAMP_WEEKS - 1 || !state.camp.focus) return null;
  const week = practiced(state), day = matchDay(state), hero = week.hero;
  if (injured(hero, day)) return null;
  const own = squad(week);
  if (!canLineup(own, day)) return null; // 負傷者が重なって先発を組めないときは、練習試合なし（進行は止めない）
  const lineup = selectLineup(own, state.manager.style, { day, forceStart: HERO_ID });
  const choices = state.league.clubs.map((_, i) => i).filter((i) => i !== ownIndex(state));
  const index = choices[rand(state.seed, P.subOpp, `${state.season}:camp`, 0, 0, choices.length - 1)], club = state.league.clubs[index];
  const other = createTeammates(state.seed, club.name, club.strength + SUB_OPP_GAP, null, { season: state.season, real: state.real, sub: true, gap: SUB_OPP_GAP });
  const opponentLineup = selectLineup(other, club.style), initial = defaultInstr(hero, opponentLineup.starters), heroInstr = instr === undefined ? initial : checkInstr(instr);
  return { sub: true, camp: true, season: state.season, round: 0, day: state.clock.day, opponent: club.name, opponentIndex: index, kits: clubKits(state, club.name),
    fixture: { round: 0, isHome: true, camp: true }, status: 'start',
    plan: structuredClone(state.plan), focus: structuredClone(hero.focus), instr: heroInstr ?? null, defaultInstr: initial ?? null,
    request: { match: matchRequest(state), season: state.manager.seasonRequest }, markSlot: heroInstr?.mark ?? centralSlot(opponentLineup.starters),
    lineups: [lineup, opponentLineup], rosters: structuredClone([own, other]),
    input: matchInput(rand(state.seed, P.subSeed, `${state.season}:camp`, 0, 0, 999999999), inputTeam(lineup, state.manager.style, heroInstr), inputTeam(opponentLineup, club.style)) };
}
// キャンプを1週進める。重点が決まっていること。最終週は練習試合（played は画面で見たあとの結果。省くとここで実行）を経て、
// 飛躍の抽選をして開幕（phase 'season'）へ。練習試合が組めない（怪我）ときは試合なし。
// 戻り値: { state, week: {gains, learned, leveled}, match: 最終週だけ練習試合の記録（保存しない）, camp: 最終週だけ飛躍の結果（保存しない）, style: 変えたスタイル }
export function advanceCamp(state, played) {
  if (state.phase !== 'camp') throw new Error('キャンプ中ではありません');
  if (!state.camp.focus) throw new Error('重点を選んでください');
  const styleWeek = state.camp.style, prepared = prepareCampMatch(state);
  const next = practiced(state);
  let week, match = null;
  if (prepared) {
    const result = played ?? runMatch(prepared);
    if (result.simple || result.replay.input.seed !== prepared.input.seed) throw new Error('キャンプの練習試合の結果ではありません');
    const judge = result.judge, hero = next.hero;
    if (hero.focus && judge.rating !== null) addGauge(hero, hero.focus.scene, judge.fruits.length * GAUGE_FRUIT);
    week = finishWeek(next, result);
    match = { opponent: prepared.opponent, score: [...result.score], hero: structuredClone(result.hero),
      report: { focus: hero.focus?.scene ?? prepared.focus?.scene ?? null, request: { ...judge.match }, rating: judge.rating, fruits: [...judge.fruits], eval: null } };
  } else week = finishCampWeek(next);
  const hero = next.hero;
  if (styleWeek) { // スタイル調整の週: 評価の初期値の相性を入れ替え、直後の数節は評価の増えが半分
    const diff = styleFit({ style: styleWeek }, next.manager.style) - styleFit(hero, next.manager.style);
    hero.style = styleWeek; hero.adapt = STYLE_FIT.rounds;
    hero.eval = Math.max(EVAL_MIN, Math.min(EVAL_MAX, hero.eval + diff));
  }
  if (match) { match.report.eval = campEval(hero.eval, ROLES[next.club.role].eval, match.report.rating); hero.eval = match.report.eval.after; }
  delete next.camp.style;
  next.camp.week++;
  next.clock.day += 7;
  let camp = null;
  if (next.camp.week === CAMP_WEEKS) {
    camp = breakthrough(next);
    next.camp = null;
    next.phase = 'season';
    next.clock.day = openingDay(next.season);
  }
  recordGrowth(next, state); // 月ごとの成長の記録（B94。表示用）
  return { state: next, week, match, camp, style: styleWeek ?? null };
}
