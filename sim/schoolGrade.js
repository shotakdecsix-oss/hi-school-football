// 試合画面の「ランク」（S〜G）。ホームの校名の横と同じく、部員の強さから出す（SHO 2026-12-27: ホームと試合画面で違うと指摘）。
// 表示だけ。学校の評判（standing.js の格）とは別で、試合の結果には関係しない。
import { powerOf } from './competitions.js';
import { highSchoolRank } from './playerPresentation.js';

export const schoolGrade = (state, id) => {
  if (!state?.schools?.[id]) return null;
  const power = powerOf(state, id);
  return Number.isFinite(power) && power > 0 ? highSchoolRank(power * 10) : null;
};
// 試合画面の左上に出す2校 [自校側, 相手側]。学校が分からない試合（友人試合の相手など）は null（「―」）。
export function matchGrades(state, session) {
  const m = state?.matches?.[session?.id], own = state?.ownSchool;
  if (!m || (m.home !== own && m.away !== own)) return [schoolGrade(state, own), null];
  return [schoolGrade(state, own), schoolGrade(state, m.home === own ? m.away : m.home)];
}
