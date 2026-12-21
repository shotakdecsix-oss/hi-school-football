// 学校の格（0〜100。school.rep.std）。新入部員の質（勧誘候補・一般入部）が連動する。方針は SHO の指示（2026-11-22）。
// 開始時は 弱小 0・標準 50・強豪 100。毎年度末に、その年の大会の成績へ向けて少しずつ動く（上がるのは遅く、下がるのはもっと遅い）。
import { seasonCompetitions } from './competitions.js';
import { profileOfState } from './seasonProfile.js';

import { STANDING_ANCHOR, ENTRY_DROP } from './startConditions.js';
export { ENTRY_DROP };
import { poolBonus } from './legacy.js';
import { randomInt, PURPOSE } from './rng.js';
export { STANDING_ANCHOR };
const TIERS = { 0: [28, 86, 98, 99.8], 50: [12, 65, 95, 99.5], 100: [12, 42, 76, 88] }; // 経験者の層の境目（youthAbility.js の弱小・標準・強豪と同じ）
export const POOL_BONUS = 0; // 勧誘候補は、格がこれだけ高い学校の一般入部と同じ質（県内の候補から選べるぶん）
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
  const x = Math.min(100, Math.max(0, standingOf(state) + (kind === 'pool' ? POOL_BONUS + poolBonus(state) : 0))); // 候補は過去の実績・OB でも少し上がる（B56。記録が空なら 0）
  const [a, b, w] = x <= 50 ? [TIERS[0], TIERS[50], x / 50] : [TIERS[50], TIERS[100], (x - 50) / 50];
  return { thr: a.map((v, i) => +(v + (b[i] - v) * w).toFixed(3)), shift: +((lowStartOn(state) ? SHIFT_MAX * Math.max(0, 1 - x / 50) : 0) + ENTRY_DROP).toFixed(2) };
}

// 勧誘候補の一部は、経験者の層に応じて学校の格による下げ幅を軽くする。
// 一般入部・開始時の部員・格による下げ幅がない学校には影響しない。
export function poolShiftOf(state, intake, id) {
  const schoolDrop = intake.shift - ENTRY_DROP;
  if (!lowStartOn(state) || schoolDrop <= 0) return intake.shift;
  const seed = state.meta.seed;
  const tierRoll = randomInt(seed, PURPOSE.youthProfile, id, 0, 0, 9999) / 100;
  if (tierRoll < intake.thr[1]) return intake.shift;
  const chance = tierRoll < intake.thr[2] ? 0.85 : 1;
  const roll = randomInt(seed, PURPOSE.youthProfile, id, 900, 0, 9999) / 10000;
  if (roll >= chance) return intake.shift;
  const relief = 0.55 + 0.45 * roll / chance;
  return +(intake.shift - schoolDrop * relief).toFixed(2);
}

// その年度の自校の成績（0〜100）。v2（2026-11-29 SHO決定 C案）:
//  リーグ（重み 0.7）: 段（K1〜K6）を通した順位。K1 首位 100〜最下段の最下位 0 を段ごとに等間隔（段のあるリーグだけ。無ければ従来の組内順位）
//  カップ（重み 0.3）: 勝ち上がった回戦／全回戦の平方根（優勝は 100）。参加したカップの平均
//  どちらか片方だけ参加ならその点。昔の式（等分の平均）は 50 の学校が昇格して 2 位でも下がっていた（docs/design/gd-observe-2026-11-29.md）。
export const W_LEAGUE = 0.7;
export function leagueScore(c, own, tiers) {
  const n = c.table.length, i = c.table.findIndex(r => r[0] === own);
  if (i < 0 || n < 2) return null;
  const pos = i / (n - 1);
  return Number.isInteger(c.tier) && tiers > 1 ? 100 * (1 - (c.tier + pos) / tiers) : 100 * (1 - pos);
}
// その大会で自校が勝った試合数（PK 勝ちを含む）。部費の増額（clubIncome.js）も同じ数え方。
export const cupWins = (state, c) => {
  const own = state.ownSchool;
  return Object.values(state.matches)
    .filter(m => m.comp === c.id && m.res && (m.home === own || m.away === own) && (m.home === own ? m.res.h > m.res.a || (m.res.h === m.res.a && m.res.pk && m.res.pk[0] > m.res.pk[1]) : m.res.a > m.res.h || (m.res.h === m.res.a && m.res.pk && m.res.pk[1] > m.res.pk[0]))).length;
};
export const cupScore = (won, total) => Math.min(99, 100 * Math.sqrt(Math.max(0, won) / Math.max(1, total)));
export function seasonScore(state, year) {
  const own = state.ownSchool, lg = [], cups = [], tiers = profileOfState(state)?.tiers?.length || 0;
  for (const c of seasonCompetitions(state, year)) {
    if (!c.teams.includes(own)) continue;
    if (c.kind === 'league') { const v = leagueScore(c, own, tiers); if (v !== null) lg.push(v); continue; }
    if (c.champion === own) { cups.push(100); continue; }
    const total = Math.max(1, Math.ceil(Math.log2(Math.max(2, c.teams.length))));
    cups.push(cupScore(cupWins(state, c), total));
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  if (lg.length && cups.length) return W_LEAGUE * avg(lg) + (1 - W_LEAGUE) * avg(cups);
  return lg.length ? avg(lg) : cups.length ? avg(cups) : null;
}
// 年度末に格を更新する（state を直接書く。呼ぶ側が複製している）。
export function updateStanding(state, year) {
  const rep = state.schools[state.ownSchool].rep, s = seasonScore(state, year), cur = standingOf(state);
  rep.std = s === null ? cur : +Math.min(100, Math.max(0, cur + (s - cur) * (s > cur ? UP : DOWN))).toFixed(1);
  return rep.std;
}
