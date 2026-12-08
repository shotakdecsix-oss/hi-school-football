// 代表の親善試合（B65 N-2）: 遊べる試合の準備と、結果を hero.nt の形にする変換。
// 名簿は架空名（createTeammates。相手国は ntNames.js で国の言語圏の名前に差し替え）、対戦国は国の強さ表の実名。リーグ戦と同じ規定（90分・同点は引き分け）。
// match.js の prepareMatch（{ nt: true, game }）から呼ぶ。match.js を import しない（循環を避ける）。状態を変えない。
import { RULES } from '../../data/rules.js';
import { NT, NT_TEAMS, NT_KIT, NT_STYLE } from './consts.js';
import { ntOpponents, ntStart, ntStrength } from './ntCall.js';
import { ntWeek } from './nt.js';
import { createTeammates } from './club.js';
import { renameForeign } from './ntNames.js';
import { openingDay } from './days.js';
import { selectLineup } from './lineup.js';
import { matchInput, inputTeam } from './matchInput.js';
import { defaultInstr, checkInstr, centralSlot } from './practice.js';
import { matchRequest } from './request.js';
import { HERO_ID, overall } from './player.js';
import { practiced, matchDay } from './week.js';
import { injured } from '../injuries.js';
import { successWeather } from './weather.js';
import { P, rand } from './rng.js';

const STYLE_IDS = ['std', 'hold', 'direct'];
// 国ごとの戦い方（表には無いので、国のIDから決める。同じ国は同じ戦い方）
export const nationStyle = (seed, code) => STYLE_IDS[rand(seed, P.ntGame, `style:${code}`, 0, 0, STYLE_IDS.length - 1)];

// 代表チームの名簿（架空名・24人＋主人公）。同じ季・同じ代表なら同じ顔ぶれ
export function ntSquad(state, team, hero) {
  const season = state.season;
  return [...createTeammates(state.seed, `日本代表:${team}`, ntStrength(team), hero, { season, day: openingDay(season) }), hero];
}
// 初招集（ベンチ）: 先発に主人公を入れず、控えの最後の枠に置く
function benchLineup(all, style, day) {
  const lineup = selectLineup(all.filter((p) => p.id !== HERO_ID), style, { day }), hero = all.find((p) => p.id === HERO_ID);
  lineup.bench[lineup.bench.length - 1] = hero;
  return lineup;
}
// 窓の週の game 本目（0 始め）の代表の試合。招集済みで怪我をしていない週だけ作れる
export function prepareNtMatch(state, game = 0, { instr } = {}) {
  const call = ntWeek(state);
  if (!call) throw new Error('今週は代表の試合がありません');
  if (!Number.isInteger(game) || game < 0 || game >= NT.games) throw new Error('代表の試合の番号が不正です');
  const week = practiced(state), day = matchDay(state), hero = week.hero;
  if (injured(hero, day)) throw new Error('怪我のため代表の試合に出られません');
  const foe = ntOpponents({ seed: state.seed, season: state.season, window: call.week, team: call.team })[game];
  const start = ntStart({ seed: state.seed, season: state.season, window: call.week, game, team: call.team, first: call.first, overall: overall(hero) });
  const own = ntSquad(state, call.team, hero), other = renameForeign(state.seed, state.season, foe.code, createTeammates(state.seed, `${foe.name}代表`, ntStrength(call.team) + foe.gap, null, { season: state.season, day: openingDay(state.season) }));
  const lineup = start ? selectLineup(own, NT_STYLE, { day, forceStart: HERO_ID }) : benchLineup(own, NT_STYLE, day);
  const style = nationStyle(state.seed, foe.code), opponentLineup = selectLineup(other, style);
  const initial = defaultInstr(hero, opponentLineup.starters), heroInstr = instr === undefined ? initial : checkInstr(instr);
  const seed = rand(state.seed, P.ntGame, `${state.season}:${call.week}`, 100 + game, 0, 999999999);
  return { season: state.season, round: state.round, day: state.clock.day, opponent: foe.name, fixture: { round: state.round, isHome: true, nt: true },
    status: start ? 'start' : 'bench', nt: { ...call, game, foe: foe.code }, ntGame: game,
    kits: [{ ...NT_KIT }, { main: foe.color[0], alt: foe.color[1] }], styles: [NT_STYLE, style], teamName: NT_TEAMS[call.team].name,
    plan: structuredClone(state.plan), focus: structuredClone(hero.focus), instr: heroInstr ?? null, defaultInstr: initial ?? null,
    request: { match: matchRequest(state), season: state.manager.seasonRequest },
    markSlot: heroInstr?.mark ?? centralSlot(opponentLineup.starters),
    lineups: [lineup, opponentLineup], rosters: structuredClone([own, other]),
    input: { ...matchInput(seed, inputTeam(lineup, NT_STYLE, heroInstr), inputTeam(opponentLineup, style), RULES.league), ...successWeather(state, day + game, `nt:${foe.code}`) } };
}
// 窓の週の全試合（advanceWeek が結果の検査に使う）
export const prepareNtMatches = (state) => Array.from({ length: NT.games }, (_, g) => prepareNtMatch(state, g));

// 試合の結果（runMatch・runner.result）→ hero.nt の1試合の記録 { opp, score: [日本, 相手], min, goals, rating }
export function ntGameOf(prepared, result) {
  const min = Math.max(0, Math.min(120, Math.round(result.hero.min))), goals = Math.min(9, result.hero.stats?.goals ?? 0);
  return { opp: prepared.opponent, score: [Math.min(99, result.score[0]), Math.min(99, result.score[1])], min, goals: min > 0 ? goals : 0, rating: min > 0 ? (result.judge?.rating ?? 6) : null };
}
// 結果の組から ntApply に渡す run を作る。results は NT.games 本ぶん（準備した試合と同じ順・同じ入力のもの）。違えば例外
export function ntRunFromResults(state, call, results) {
  const prepared = prepareNtMatches(state);
  if (!Array.isArray(results) || results.length !== NT.games) throw new Error('代表の試合の結果の数が違います');
  const games = results.map((r, g) => {
    if (!r || r.simple || r.season !== state.season || r.round !== state.round || r.replay?.input?.seed !== prepared[g].input.seed) throw new Error('この代表の試合の結果ではありません');
    return ntGameOf(prepared[g], r);
  });
  const fruits = results.reduce((n, r) => n + (r.judge?.rating != null ? (r.judge.fruits?.length ?? 0) : 0), 0); // 練習の成果（特性ゲージ。B65 N-4）
  return { team: call.team, first: call.first, week: call.week, games, fruits, min: games.reduce((n, g) => n + g.min, 0), goals: games.reduce((n, g) => n + g.goals, 0), apps: games.filter((g) => g.min > 0).length };
}
