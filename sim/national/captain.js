// B23 主将（SHO 2026-12-13・案A）: 効果は高校の主将と同じ式（全員のやる気の下駄 0〜+4 → 判断・冷静など）。実際に戦う試合だけ。簡易の結果は変えない。
// 指名は選手ID（版1の任意項目 captain）。その試合の名簿にいなければ「主将なし」（指名は残す）。任命・解任の一時的な士気は入れない（代表に士気の保存が無い）。
import { NAB } from '../../engine/abil.js';
import { captainBoost, moodAffectsAbility, moodMatchFactor } from '../playerMood.js';

// 主将の下駄の点（0〜4）。player = プールの選手（null なら 0）
export const boostOf = (player) => (player ? captainBoost({ ...player, status: 'student' }) : 0);
// その試合の主将（名簿にいる指名の選手）。いなければ null
export const activeCaptain = (captain, players) => players.find((p) => p.id === captain) ?? null;
// エンジンの入力の自チームに下駄を足す。下駄 0 なら同じものをそのまま返す（主将なしの入力は今までと同じ）
export function boostAb(ab, boost) {
  if (!boost) return ab;
  const factor = moodMatchFactor({ play: { cond: { morale: 50 } } }, boost);
  return ab.map((v, i) => (moodAffectsAbility(i % NAB) ? Math.min(20, Math.round(v * factor * 1000) / 1000) : v));
}
export function withCaptain(team, boost) {
  if (!boost) return team;
  const up = (ab) => boostAb(ab, boost);
  const one = (p) => ({ ...p, ab: up(p.ab), ...(p.bySlot ? { bySlot: p.bySlot.map(up) } : {}) });
  return { ...team, players: team.players.map(one), bench: team.bench.map(one) };
}
