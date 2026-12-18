import { NP, rand } from './rng.js';
import { footInput } from '../friendly.js';

const STYLE_IDS = ['std', 'hold', 'direct'];

// 国のIDから対戦相手の戦い方を決める。
export const nationStyle = (seed, code) => STYLE_IDS[rand(seed, NP.ntGame, `style:${code}`, 0, 0, STYLE_IDS.length - 1)];

// 日本代表戦の「試合の重さ」（engine の input.importance。0.5 以下は気質の特性「大舞台に強い/弱い」が効かない・1 で最大）。
// 親善は渡さない（undefined＝従来と同じ）。控えめにするため、元の値 raw を 0.5 から NT_IMP_SCALE 倍だけ上へ寄せる（SHO 2026-12-18: 重さ最大は効きすぎ）。
export const NT_IMP_SCALE = 0.5;
const NT_IMP_RAW = { qual: 0.6, group: 0.7, ko: 0.8, 'ラウンド32': 0.8, 'ラウンド16': 0.8, '準々決勝': 0.85, '準決勝': 0.9, '決勝': 1 };
export function nationalImportance(game, scale = NT_IMP_SCALE) {
  if (!game || game.label === 'friendly') return undefined;
  const raw = game.label === 'qual' ? NT_IMP_RAW.qual : game.ko ? (NT_IMP_RAW[game.stage] ?? NT_IMP_RAW.ko) : NT_IMP_RAW.group;
  return +(0.5 + scale * (raw - 0.5)).toFixed(3);
}

// 名簿から先発・控えとエンジン入力を作る。選手の形や指示、天候はモード側から渡す。
export function prepareNationalMatch(
  { seed, matchSeed, day, own, opponent, opponentId, ownStyle, forceStart, forceBench, rules, weather, ownTeam, benchSize, importance, withFoot }, // benchSize = 控えの人数。省くとサクセスの 7。importance = 試合の重さ・withFoot = 利き足を入力に入れる（どちらも省くと従来と同じ）
  { selectLineup, inputTeam, matchInput, resolveInstructions },
) {
  const available = forceBench ? own.filter((p) => p.id !== forceBench) : own;
  // ownTeam（日本代表監督モードの戦術設定。tactics.js の teamInput）があれば、自チームの先発と入力はそれを使う
  const byId = new Map(own.map((p) => [p.id, p]));
  const lineup = ownTeam ? { formation: ownTeam.team.formation, starters: ownTeam.ids.starters.map((id) => byId.get(id)), bench: ownTeam.ids.bench.map((id) => byId.get(id)) }
    : selectLineup(available, ownStyle, { day, benchSize, ...(forceStart ? { forceStart } : {}) });
  if (forceBench && !ownTeam) lineup.bench[lineup.bench.length - 1] = own.find((p) => p.id === forceBench);
  const style = nationStyle(seed, opponentId);
  const opponentLineup = selectLineup(opponent, style, { benchSize });
  const instructions = resolveInstructions?.(opponentLineup.starters);
  const input = {
    ...matchInput(matchSeed, ownTeam ? ownTeam.team : inputTeam(lineup, ownStyle, instructions?.instr), inputTeam(opponentLineup, style), rules),
    ...weather,
  };
  if (importance !== undefined) input.importance = importance;
  // 戦術未設定（ownTeam なし）の代表戦: 選手の利き足・逆足精度を入れて、特性「カーブ」の回転を効かせる。利き足の無い選手は何も足さない（従来と同じ）
  if (withFoot && !ownTeam) [lineup, opponentLineup].forEach((l, k) => [...l.starters, ...l.bench].forEach((p, i) => { if (p) Object.assign(input.teams[k][i < l.starters.length ? 'players' : 'bench'][i < l.starters.length ? i : i - l.starters.length], footInput(p)); }));
  return {
    styles: [ownStyle, style],
    lineups: [lineup, opponentLineup],
    rosters: structuredClone([own, opponent]),
    instructions,
    input,
  };
}
