// テスト用の近道（B65。URL に ?debug=nt を付けたときだけ画面から使う）。通常のプレーはこのファイルの関数を呼ばない。
// どれも元の状態を変えず、新しい状態を返す。保存形式は変えない（書くのは能力（と上限）・hero.nt の既存の項目・怪我の解除だけ）。
import { AB } from '../../engine/abil.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { INTENSITIES } from '../training.js';
import { NT, NT_CUPS } from './consts.js';
import { ntStrength } from './ntCall.js';
import { ntCupIds } from './ntCup.js';
import { emptyNt } from './nt.js';
import { prepareNtMatch } from './ntMatch.js';
import { SCENES } from './scenes.js';
import { clubStrength } from './fixture.js';
import { simpleScore } from './league.js';
import { advanceWeek, advanceYear, prepareMatch, runMatch, setTraining, startCamp, beginOffers, joinClub, declineTransfers, setCampFocus, advanceCamp } from './state.js';

export const isDebugNt = (search) => new URLSearchParams(search).get('debug') === 'nt';

// 能力の水準: その代表の目安 + NT_STRENGTH_ADD（代表チームの強さと同じ値）。GK の専用能力は変えない
export const debugLevel = (team) => ntStrength(team);
export function debugSetAbility(state, team) {
  const next = structuredClone(state), v = debugLevel(team);
  next.hero.play.ab = next.hero.play.ab.map((a, k) => (k < AB.GKR ? v : a));
  const d = next.hero.play.development; // 保存の検査: 上限は能力以上
  if (d) d.ceiling = d.ceiling.map((c, k) => Math.max(c, next.hero.play.ab[k]));
  return next;
}
// 1週を簡易の結果で進める（エンジンを回さない。主人公の出番なし。招集済みの窓の週の代表の試合も簡易の結果）
function quickWeek(state) {
  const p = prepareMatch(state);
  if (p.simple) return advanceWeek(state, runMatch(p)).state;
  const { home, away, isHome } = p.fixture;
  const [h, a] = simpleScore(state.seed, `${state.season}:${state.round}:${home}-${away}`, clubStrength(state, home), clubStrength(state, away));
  return advanceWeek(state, { season: p.season, round: p.round, plan: p.plan, score: isHome ? [h, a] : [a, h], hero: { status: p.status, min: 0, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'debug', input: p.input, events: [] } }).state;
}
// 局面を1つ先へ。移籍オファーは残留、解雇は最初のオファーに入団
function step(state) {
  if (state.phase === 'season') return quickWeek(state);
  if (state.phase === 'seasonEnd') return advanceYear(state);
  if (state.phase === 'offer') return joinClub(state, state.offers[0].id);
  if (state.phase === 'offseason') return state.report?.dismissed ? beginOffers(state) : startCamp(state.transferOffers.length ? declineTransfers(state) : state);
  if (state.phase === 'camp') return advanceCamp(state.camp.focus ? state : setCampFocus(state, 'body')).state;
  throw new Error('引退した選手は進められません');
}
function until(state, done) {
  let s = state;
  for (let i = 0; i < 200; i++) { s = step(s); if (done(s)) return s; }
  throw new Error('目的の週まで進められませんでした');
}
const atWindow = (s) => s.phase === 'season' && NT.windows.includes(s.round);
// 次の招集の窓の週（第8・20・32節の週）まで。いま窓の週なら、その次の窓
export const debugToWindow = (state) => until(state, atWindow);
// 次のオフ（代表の大会がある）まで。いまオフなら、その次のオフ
export const debugToOffseason = (state) => until(state, (s) => s.phase === 'offseason' && !s.report?.dismissed);
// このオフの大会の ID
export const debugCupIds = (state) => (state.phase === 'offseason' && !state.report?.dismissed ? ntCupIds(state.season - 1) : []);

// 窓の週の招集を強制（窓の週でなければ次の窓まで進める）。戻り値の plan は、練習中の怪我で辞退にならない練習
export function debugForceWindow(state, team) {
  const next = structuredClone(atWindow(state) ? state : debugToWindow(state)), nt = (next.hero.nt ??= emptyNt());
  nt.next = [next.season, next.round, team, nt.n === 0 ? 1 : 0];
  next.hero.play.cond.injury = null;
  const intensities = Object.keys(INTENSITIES), scenes = next.plan ? [next.plan.scene, ...Object.keys(SCENES)] : Object.keys(SCENES);
  for (const intensity of intensities) for (const scene of scenes) {
    const plan = { scene, intensity };
    try { prepareNtMatch(setTraining(next, plan), 0); return { state: next, plan }; } catch { /* この練習だと怪我 */ }
  }
  throw new Error('怪我をしない練習が見つかりません');
}
// このオフの大会の招集を強制
export function debugForceCup(state, id) {
  if (!debugCupIds(state).includes(id)) throw new Error('このオフには、その大会はありません');
  const next = structuredClone(state), nt = (next.hero.nt ??= emptyNt());
  nt.cup = { id, season: next.season - 1, team: NT_CUPS[id].team, first: nt.n === 0 ? 1 : 0, res: [], done: 0 };
  nt.n++;
  next.hero.play.cond.injury = null;
  return next;
}
