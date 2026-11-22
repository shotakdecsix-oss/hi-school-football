// 学校の格（0〜100。school.rep.std）。新入部員の質（勧誘候補・一般入部）が連動する。方針は SHO の指示（2026-11-22）。
// 開始時は 弱小 0・標準 50・強豪 100。毎年度末に、その年の大会の成績へ向けて少しずつ動く（上がるのは遅く、下がるのはもっと遅い）。
import { seasonCompetitions } from './competitions.js';

import { STANDING_ANCHOR } from './startConditions.js';
export { STANDING_ANCHOR };
const TIERS = { 0: [28, 86, 98, 99.8], 50: [12, 65, 95, 99.5], 100: [3, 22, 83, 98.5] }; // 経験者の層の境目（youthAbility.js の弱小・標準・強豪と同じ）
export const POOL_BONUS = 25; // 勧誘候補は、格がこれだけ高い学校の一般入部と同じ質（県内の候補から選べるぶん）
export const SHIFT_MAX = 38;  // 格 0 の学校の入部者の能力の下げ幅。開始時の弱小の部員（startConditions）と同じ。格 50 以上は 0
export const UP = 0.25, DOWN = 0.15;

export const standingOf = state => {
  const v = state.schools?.[state.ownSchool]?.rep?.std;
  return Number.isFinite(v) ? v : STANDING_ANCHOR[state.meta?.start?.level] ?? 0;
};
// 新方式（入部者の能力を格で下げる）は、このしるしがある新しいゲームだけ。古い保存は従来の分布のまま（層の境目だけ格で変わる）。
export const lowStartOn = state => state.schools?.[state.ownSchool]?.rep?.sh === 1;

// 入部者の生成条件。kind: 'general'（一般入部）| 'pool'（勧誘候補）。返す thr は層の境目、shift は能力の下げ幅。
export function intakeOf(state, kind) {
  const x = Math.min(100, Math.max(0, standingOf(state) + (kind === 'pool' ? POOL_BONUS : 0)));
  const [a, b, w] = x <= 50 ? [TIERS[0], TIERS[50], x / 50] : [TIERS[50], TIERS[100], (x - 50) / 50];
  return { thr: a.map((v, i) => +(v + (b[i] - v) * w).toFixed(3)), shift: lowStartOn(state) ? +(SHIFT_MAX * Math.max(0, 1 - x / 50)).toFixed(2) : 0 };
}

// その年度の自校の成績（0〜100）。カップ: 勝ち上がった回戦／全回戦（優勝は 100）、リーグ: 順位。参加した大会の平均。
export function seasonScore(state, year) {
  const own = state.ownSchool, vals = [];
  for (const c of seasonCompetitions(state, year)) {
    if (!c.teams.includes(own)) continue;
    if (c.kind === 'league') { const n = c.table.length, i = c.table.findIndex(r => r[0] === own); if (i >= 0 && n > 1) vals.push(100 * (1 - i / (n - 1))); continue; }
    if (c.champion === own) { vals.push(100); continue; }
    const total = Math.max(1, Math.ceil(Math.log2(Math.max(2, c.teams.length)))), won = Object.values(state.matches)
      .filter(m => m.comp === c.id && m.res && (m.home === own || m.away === own) && (m.home === own ? m.res.h > m.res.a || (m.res.h === m.res.a && m.res.pk && m.res.pk[0] > m.res.pk[1]) : m.res.a > m.res.h || (m.res.h === m.res.a && m.res.pk && m.res.pk[1] > m.res.pk[0]))).length;
    vals.push(Math.min(99, 100 * won / total));
  }
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}
// 年度末に格を更新する（state を直接書く。呼ぶ側が複製している）。
export function updateStanding(state, year) {
  const rep = state.schools[state.ownSchool].rep, s = seasonScore(state, year), cur = standingOf(state);
  rep.std = s === null ? cur : +Math.min(100, Math.max(0, cur + (s - cur) * (s > cur ? UP : DOWN))).toFixed(1);
  return rep.std;
}
