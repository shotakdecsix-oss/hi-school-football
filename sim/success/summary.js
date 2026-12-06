// シーズン総括のデータ（設計書 5章の7）。シーズンの途中でも呼べる。状態を変えない。
import { SEASON_MET, ROLES } from './consts.js';
import { standings } from './league.js';
import { cupResults } from './cup.js';

export function seasonSummary(state) {
  const records = state.matches.filter((m) => m.season === state.season);
  const count = (f) => records.reduce((n, m) => n + f(m), 0);
  const status = { start: 0, bench: 0, out: 0, injured: 0, nt: 0 };
  for (const m of records) status[m.hero.status]++;
  const rated = records.filter((m) => m.report?.rating != null);
  const judged = records.filter((m) => m.report?.season);
  const met = judged.filter((m) => m.report.season.met).length;
  const table = standings(state.league, state.seed);
  const own = table.find((t) => t.name === state.club.name);
  return { season: state.season, rounds: state.round, status,
    apps: count((m) => (m.hero.min > 0 ? 1 : 0)), min: Math.round(count((m) => m.hero.min)),
    goals: count((m) => m.hero.stats?.goals ?? 0), assists: count((m) => m.hero.stats?.ast ?? 0),
    rating: rated.length ? Math.round(rated.reduce((n, m) => n + m.report.rating, 0) / rated.length * 100) / 100 : null,
    // 評価の推移: [節, その節のあとの評価]
    eval: { start: ROLES[state.club.role].eval, now: state.hero.eval, rounds: records.filter((m) => m.report).map((m) => [m.round, m.report.eval.after]) },
    request: { match: { met: records.filter((m) => m.report?.request?.met).length, judged: records.filter((m) => m.report?.request).length },
      season: { id: state.manager.seasonRequest, met, judged: judged.length, achieved: judged.length > 0 && met >= judged.length * SEASON_MET } },
    // カップ戦（ルヴァン杯・天皇杯）の成績と、カップ戦での出場・得点。リーグ戦の出場・得点の数には入れない
    cup: { results: cupResults(state), apps: state.cupMatches.filter((m) => m.hero.min > 0).length, min: Math.round(state.cupMatches.reduce((n, m) => n + m.hero.min, 0)), goals: state.cupMatches.reduce((n, m) => n + (m.hero.stats?.goals ?? 0), 0) },
    // サブ組の試合（出場30分未満の週）。本戦の記録とは別
    sub: { games: state.subMatches.length, min: Math.round(state.subMatches.reduce((n, m) => n + m.hero.min, 0)), met: state.subMatches.filter((m) => m.report.request.met).length },
    fruits: count((m) => m.report?.fruits.length ?? 0),
    learned: records.flatMap((m) => (m.report?.learned ?? []).map((id) => [m.round, id])),
    traits: [...state.hero.play.traits], table: own };
}
