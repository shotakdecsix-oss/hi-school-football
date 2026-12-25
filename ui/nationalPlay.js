// B23 D-5: 代表戦の「遊べる試合」の準備（ui 層。サクセスの選手生成・先発選びを借りる。sim/national は借りない）。
import { BENCH_NATIONAL } from '../sim/friendly.js';
import { RULES } from '../data/rules.js';
import { CUPS } from '../sim/success/consts.js';
import { NT_KIT, NT_STYLE } from '../sim/success/consts.js';
import { nationKit } from '../data/teamKits.js';
import { createTeammates } from '../sim/success/club.js';
import { nationOpponent, nationTarget } from '../sim/national/opponent.js';
import { NATIONS } from '../data/nations.js';
import { selectLineup } from '../sim/success/lineup.js';
import { matchInput, inputTeam } from '../sim/success/matchInput.js';
import { renameForeign } from '../sim/national/ntNames.js';
import { prepareNationalMatch, nationalImportance } from '../sim/national/match.js';
import { ntStrength } from '../sim/national/call.js';
import { NT_KO_NAMES } from '../sim/national/consts.js';
import { NP, rand } from '../sim/national/rng.js';
import { shareRatio } from './strengthRatio.js';
import { squadStrength } from '../sim/national/roster.js';
import { roleAbilityAverage } from '../sim/players.js';
import { schoolView, baseTactics, teamInput } from '../sim/national/tactics.js';
import { withShirtNumbers } from '../sim/national/shirt.js';
import { activeCaptain, boostOf, withCaptain } from '../sim/national/captain.js';
import { squadPool } from '../sim/national/save.js';
import { currentStep, nextGame, runOf, ownStrength, rosterIds, seriesPlayers } from '../sim/national/cycle.js';

const KO_RULES = { ...RULES.league, ...CUPS.emperor.rules }; // 同点は延長・PK（B65 の代表の大会と同じ）
export const KIND_NAME = { friendly: '親善試合', qual: 'W杯予選', ac: 'アジアカップ', wc: 'ワールドカップ' };
// 今の試合（nextGame）の準備。名簿は招集した選手。結果は同じ入力から毎回同じ（簡易の結果とは別物）
// 名簿を高校の state の形に写す。設定が無いときの先発は代表戦と同じ自動の先発
export const ntView = (state, players) => {
  const own = withShirtNumbers(seriesPlayers(state, players));
  return schoolView(state.seed, own, state.tactics, selectLineup(own, NT_STYLE, { benchSize: BENCH_NATIONAL }));
};
// setup = 試合戦術（省略・null は、ベース戦術があればそれ、無ければ自動の先発）
export function prepareCycleMatch(state, game = nextGame(state), setup = null, extra = {}) { // extra = prepareNationalMatch への追加の引数（測定用。例 { withFoot: true }。利き足は 2026-12-18 見送り）
  const info = currentStep(state);
  if (!info || !game) throw new Error('いま戦える試合がありません');
  const byId = new Map(squadPool(state).map((p) => [p.id, p])), own = withShirtNumbers(seriesPlayers(state, rosterIds(state).map((id) => byId.get(id))));
  const day = info.i * 2 + game.k, nameKo = game.ko ? KO_RULES : RULES.league;
  const nation = NATIONS.find((n) => n.id === game.opp); // データの無い国も対戦国と同じ物差しで作る
  const generated = createTeammates(state.seed, `${game.name}代表`, nation ? nationTarget(nation.a) : ntStrength('a') + game.gap, null, { season: game.season, day: 0 });
  const opponent = nationOpponent(state.seed, game.season, game.opp, generated) ?? renameForeign(state.seed, game.season, game.opp, generated); // B23: 能力は対戦国の実データ（強さは game.gap でなくデータの値）
  const matchSeed = rand(state.seed, NP.ntGame, `cyc:${info.season}:${info.i}`, 100 + game.k + runOf(state).qual.length * 7, 0, 999999999);
  const view = setup || state.tactics ? ntView(state, own) : null;
  const ownTeam = view ? teamInput(view, setup ?? baseTactics(view)) : undefined;
  const base = prepareNationalMatch({ benchSize: BENCH_NATIONAL, ownTeam, seed: state.seed, matchSeed, day, own, opponent, opponentId: game.opp, ownStyle: NT_STYLE, rules: nameKo, importance: nationalImportance(game), ...extra },
    { selectLineup, inputTeam, matchInput, resolveInstructions: undefined });
  const boost = boostOf(activeCaptain(state.captain, own));
  if (boost) base.input.teams = [withCaptain(base.input.teams[0], boost), base.input.teams[1]];
  return { ...base, boost, season: info.season, round: 0, day, opponent: game.name, fixture: { round: 0, isHome: true, nt: true }, ko: game.ko,
    kits: [{ ...NT_KIT }, nationKit(game.opp) ?? { main: game.color[0], alt: game.color[1] }],
    cup: { id: info.kind, name: `${KIND_NAME[info.kind]}${game.stage != null ? ' ' + (NT_KO_NAMES[game.stage] ?? '') : ''}`.trim(), stage: game.stage ?? 0 } };
}
// 日本の今の先発の強さ（内部値）。ベース戦術があればその先発11人の総合力（各自の主ポジション）の平均、無ければ招集済み名簿の squadStrength（上位11人）。
// 招集前は autoCall の案（rosterIds）で計算。表示だけに使う（試合・簡易の結果は変えない）
export function ownXiStrength(state) {
  const byId = new Map(squadPool(state).map((p) => [p.id, p])), own = withShirtNumbers(seriesPlayers(state, rosterIds(state).map((id) => byId.get(id))));
  if (!own.length) return 0;
  if (!state.tactics) return squadStrength(own);
  const xi = baseTactics(ntView(state, own)).selection.slice(0, 11).map((id) => own.find((p) => p.id === id)).filter(Boolean);
  return xi.length === 11 ? Math.round(xi.reduce((n, p) => n + roleAbilityAverage(p.play.ab, p.play.mainPosition), 0) / 11 * 10) / 10 : squadStrength(own);
}
// 「戦力比較」バー。割合 = 日本の先発の強さと相手の目標総合（試合で作る相手と同じ式 nationTarget）の占有率。base=100（表示の10）・10〜90% に収める
export const RATIO_BASE = 100;
export function foeRatio(state, ng) {
  const own = ownXiStrength(state), foe = nationTarget(NATIONS.find((n) => n.id === ng.opp).a);
  return { own, foe, ratio: shareRatio(own, foe, { base: RATIO_BASE, clamp: [10, 90] }) };
}
// 試合結果（runner.result）→ applyGame に渡す記録
export const gameOfResult = (r) => ({ score: [r.score[0], r.score[1]], pk: r.pk ? [r.pk[0], r.pk[1]] : null });
export { ownStrength };
