import { NP, rand } from './rng.js';
import { BENCH_NATIONAL } from '../friendly.js';

const STYLE_IDS = ['std', 'hold', 'direct'];

// 国のIDから対戦相手の戦い方を決める。
export const nationStyle = (seed, code) => STYLE_IDS[rand(seed, NP.ntGame, `style:${code}`, 0, 0, STYLE_IDS.length - 1)];

// 名簿から先発・控えとエンジン入力を作る。選手の形や指示、天候はモード側から渡す。
export function prepareNationalMatch(
  { seed, matchSeed, day, own, opponent, opponentId, ownStyle, forceStart, forceBench, rules, weather, ownTeam },
  { selectLineup, inputTeam, matchInput, resolveInstructions },
) {
  const available = forceBench ? own.filter((p) => p.id !== forceBench) : own;
  // ownTeam（日本代表監督モードの戦術設定。tactics.js の teamInput）があれば、自チームの先発と入力はそれを使う
  const byId = new Map(own.map((p) => [p.id, p]));
  const lineup = ownTeam ? { formation: ownTeam.team.formation, starters: ownTeam.ids.starters.map((id) => byId.get(id)), bench: ownTeam.ids.bench.map((id) => byId.get(id)) }
    : selectLineup(available, ownStyle, { day, benchSize: BENCH_NATIONAL, ...(forceStart ? { forceStart } : {}) });
  if (forceBench && !ownTeam) lineup.bench[lineup.bench.length - 1] = own.find((p) => p.id === forceBench);
  const style = nationStyle(seed, opponentId);
  const opponentLineup = selectLineup(opponent, style, { benchSize: BENCH_NATIONAL });
  const instructions = resolveInstructions?.(opponentLineup.starters);
  return {
    styles: [ownStyle, style],
    lineups: [lineup, opponentLineup],
    rosters: structuredClone([own, opponent]),
    instructions,
    input: {
      ...matchInput(matchSeed, ownTeam ? ownTeam.team : inputTeam(lineup, ownStyle, instructions?.instr), inputTeam(opponentLineup, style), rules),
      ...weather,
    },
  };
}
