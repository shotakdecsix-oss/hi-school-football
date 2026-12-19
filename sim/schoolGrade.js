// 学校の「格」の見せ方（S〜G）。表示だけ。保存する値・試合の結果には関係しない。SHO 決定 2026-12-19。
// 自校は standingOf（rep.std 0〜100）、他校は power を同じ尺度に直す（5以下=0・7=50・9以上=100。growthReadout の弱・標準・強の境目と合う）。
import { standingOf } from './standing.js';
const LIMITS = [[90, 'A'], [75, 'B'], [60, 'C'], [45, 'D'], [30, 'E'], [15, 'F']]; // 下限。S は使わない
export const gradeOfStanding = v => Number.isFinite(v) ? (LIMITS.find(([min]) => v >= min)?.[1] ?? 'G') : null;
export const standingFromPower = p => Number.isFinite(p) && p > 0 ? Math.min(100, Math.max(0, (p - 5) / 4 * 100)) : null;
export const schoolGrade = (state, id) => !state?.schools?.[id] ? null
  : id === state.ownSchool ? gradeOfStanding(standingOf(state)) : gradeOfStanding(standingFromPower(state.schools[id].power));
// 試合画面の左上に出す2校の格 [自校側, 相手側]。学校が分からない試合（友人試合の相手など）は null（「格 ―」）。
export function matchGrades(state, session) {
  const m = state?.matches?.[session?.id], own = state?.ownSchool;
  if (!m || (m.home !== own && m.away !== own)) return [schoolGrade(state, own), null];
  return [schoolGrade(state, own), schoolGrade(state, m.home === own ? m.away : m.home)];
}
