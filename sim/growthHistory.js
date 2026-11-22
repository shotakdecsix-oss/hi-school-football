// 成長の足跡: 毎月1日に、部員一人ひとりの総合力・ランク（S〜G）・★と、チームのランク・平均を記録する。卒業後も残す（archive.growth.hist）。
// players[id] = { ent: 入学年度, pts: [[日, 総合力, ランク(0=S〜7=G), ★(0=不在・1〜5)], …] }、team = [[日, 先発の平均, ランク, 全体の平均, 人数], …]
import { calendar } from './clock.js';
import { ownPlayers, isActivePlayer, roleScore } from './players.js';
import { squadRatings, highSchoolRank } from './playerPresentation.js';

export const RANKS = 'SABCDEFG';
const r1 = x => Math.round(x * 10) / 10;

export function recordGrowthHistory(state, day = state.clock.day) {
  if (state.meta.schemaVersion < 17) return;
  const hist = state.archive.growth.hist ??= { players: {}, team: [] }, season = calendar(day).season;
  const all = ownPlayers(state).filter(p => Number.isInteger(p.grade)), rating = squadRatings(all);
  for (const p of all) {
    const rec = hist.players[p.id] ??= { ent: season - (p.grade - 1), pts: [] }, r = rating[p.id];
    const pt = [day, r1(r.score), RANKS.indexOf(r.rank), r.stars ?? 0];
    if (rec.pts.at(-1)?.[0] === day) rec.pts[rec.pts.length - 1] = pt; else rec.pts.push(pt);
  }
  const active = all.filter(isActivePlayer), top = active.map(roleScore).sort((a, b) => b - a).slice(0, 11);
  if (!active.length) return;
  const power = top.reduce((a, b) => a + b, 0) / top.length, overall = active.map(roleScore).reduce((a, b) => a + b, 0) / active.length;
  const pt = [day, r1(power), RANKS.indexOf(highSchoolRank(power)), r1(overall), active.length];
  if (hist.team.at(-1)?.[0] === day) hist.team[hist.team.length - 1] = pt; else hist.team.push(pt);
}
// 月の初日（初回は今日）に記録する。毎日呼んでよい。
export function recordGrowthHistoryDaily(state) {
  const hist = state.archive.growth.hist;
  if (calendar(state.clock.day).date === 1 || !hist || !hist.team.length) recordGrowthHistory(state);
}

// 入学年度ごとの代別の成長曲線: x = 入学（その年の4月1日）からの月数、y = その代の部員の総合力の平均。
export function cohortCurves(state) {
  const hist = state.archive.growth.hist, out = {};
  if (!hist) return out;
  const groups = {};
  for (const [id, rec] of Object.entries(hist.players)) (groups[rec.ent] ??= []).push(rec);
  for (const [ent, recs] of Object.entries(groups)) {
    const byDay = new Map();
    for (const rec of recs) for (const [day, score] of rec.pts) { const e = byDay.get(day) ?? [0, 0]; e[0] += score; e[1]++; byDay.set(day, e); }
    out[ent] = [...byDay].sort((a, b) => a[0] - b[0]).map(([day, [sum, n]]) => ({ day, n, score: r1(sum / n), rank: RANKS.indexOf(highSchoolRank(sum / n)) }));
  }
  return out;
}
export function validGrowthHistory(h) {
  return h === undefined || !!h && typeof h === 'object' && Array.isArray(h.team) && !!h.players && typeof h.players === 'object' &&
    h.team.every(p => Array.isArray(p) && p.length === 5 && p.every(Number.isFinite)) &&
    Object.values(h.players).every(r => Number.isInteger(r?.ent) && Array.isArray(r.pts) && r.pts.every(p => Array.isArray(p) && p.length === 4 && p.every(Number.isFinite)));
}
