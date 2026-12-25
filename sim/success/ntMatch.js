// 代表の親善試合（B65 N-2）: 遊べる試合の準備と、結果を hero.nt の形にする変換。
// 名簿は架空名、対戦国は国の強さ表の実名。リーグ戦と同じ規定（90分・同点は引き分け）。
// match.js の prepareMatch（{ nt: true, game }）から呼ぶ。match.js を import しない（循環を避ける）。状態を変えない。
import { nationOpponent, nationTarget } from '../national/opponent.js';
import { NATIONS } from '../../data/nations.js';
import { RULES } from '../../data/rules.js';
import { NT, NT_TEAMS, NT_KIT, NT_STYLE } from './consts.js';
import { nationKit } from '../../data/teamKits.js';
import { ntOpponents, ntStart, ntStrength } from './ntCall.js';
import { ntWeek } from './nt.js';
import { createTeammates } from './club.js';
import { renameForeign } from '../national/ntNames.js';
import { prepareNationalMatch } from '../national/match.js';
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

export { nationStyle } from '../national/match.js';

// A代表の日本は対戦国と同じ物差し（14.0相当。SHO 2026-12-25）。ntStrength('a') は招集基準・簡易計算でも使うので変えず、名簿の生成だけに足す。U-20・U-23 は変えない
const NT_A_SQUAD_ADD = 10;
const squadLevel = (team) => ntStrength(team) + (team === 'a' ? NT_A_SQUAD_ADD : 0);

// 代表チームの名簿（架空名・24人＋主人公）。同じ季・同じ代表なら同じ顔ぶれ
export function ntSquad(state, team, hero) {
  const season = state.season;
  return [...createTeammates(state.seed, `日本代表:${team}`, squadLevel(team), hero, { season, day: openingDay(season) }), hero];
}
// 親善と大会で共通の接続。サクセス側が主人公の先発・指示と選手の生成方法を決める。
export function prepareSuccessNtMatch(state, { team, hero, start, day, opponentId, opponentName, gap, matchSeed, rules, instr, weather }) {
  const { seed, season } = state;
  const own = ntSquad(state, team, hero);
  // B23: 対戦国の実データは A代表の値。U-20・U-23 の相手には使わない。A代表でデータの無い国も同じ目標総合で作る
  const nation = team === 'a' ? NATIONS.find((n) => n.id === opponentId) : null;
  const generated = createTeammates(seed, `${opponentName}代表`, nation ? nationTarget(nation.a) : squadLevel(team) + gap, null, { season, day: openingDay(season) });
  const opponent = (team === 'a' ? nationOpponent(seed, season, opponentId, generated) : null) ?? renameForeign(seed, season, opponentId, generated);
  return prepareNationalMatch({
    seed, matchSeed, day, own, opponent, opponentId, ownStyle: NT_STYLE,
    ...(start ? { forceStart: HERO_ID } : { forceBench: HERO_ID }), rules, weather,
  }, {
    selectLineup, inputTeam, matchInput,
    resolveInstructions(starters) {
      const initial = defaultInstr(hero, starters);
      return { initial, instr: instr === undefined ? initial : checkInstr(instr) };
    },
  });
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
  const { styles, lineups, rosters, input, instructions: { initial, instr: heroInstr } } = prepareSuccessNtMatch(state, {
    team: call.team, hero, start, day, opponentId: foe.code, opponentName: foe.name, gap: foe.gap,
    matchSeed: rand(state.seed, P.ntGame, `${state.season}:${call.week}`, 100 + game, 0, 999999999),
    rules: RULES.league, instr, weather: successWeather(state, day + game, `nt:${foe.code}`),
  });
  return { season: state.season, round: state.round, day: state.clock.day, opponent: foe.name, fixture: { round: state.round, isHome: true, nt: true },
    status: start ? 'start' : 'bench', nt: { ...call, game, foe: foe.code }, ntGame: game,
    kits: [{ ...NT_KIT }, nationKit(foe.code) ?? { main: foe.color[0], alt: foe.color[1] }], styles, teamName: NT_TEAMS[call.team].name,
    plan: structuredClone(state.plan), focus: structuredClone(hero.focus), instr: heroInstr ?? null, defaultInstr: initial ?? null,
    request: { match: matchRequest(state), season: state.manager.seasonRequest },
    markSlot: heroInstr?.mark ?? centralSlot(lineups[1].starters),
    lineups, rosters, input };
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
