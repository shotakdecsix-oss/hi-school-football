// 日本代表（B65 N-1）: サクセスの状態への反映。招集の判定・窓の週の扱い・通知・保存の検査。
// 点数式・簡易の試合は ntCall.js（純関数）。ここは hero.nt（任意の項目。無ければ代表なし = 旧セーブと同じ）と週の進行のつなぎだけ。
// hero.nt = { next: [季, 窓の節, 代表, 初招集1/0] | null（判定済みの招集。窓の週が来るまで）, n: 応じた回数, out: 怪我で辞退した回数, apps: 出た試合, goals, rated: 採点のついた試合, rsum: 採点×2の合計,
//   last: [季, 窓の節, 代表] | null（直近の招集）, bonus: 評価を足した最後の季, log: [{ season, week, team, opp, score: [日本, 相手], min, goals, rating }…最大 NT.logMax 件] }
import { NT, NT_TEAMS, NT_CUPS, NT_CUP_RESULT, NT_CUP_LOG, ROLES, SUB_EVAL, EVAL_MAX, ROUNDS } from './consts.js';
import { overall } from './player.js';
import { heroAge } from './week.js';
import { injured } from '../injuries.js';
import { pickCall, callOdds, ntGames, recentForm } from './ntCall.js';

const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const emptyNt = () => ({ next: null, n: 0, out: 0, apps: 0, goals: 0, rated: 0, rsum: 0, last: null, bonus: 0, log: [] });
const ntCodes = (c) => Object.hasOwn(NT_TEAMS, c);

// 今週が代表の窓の週で、判定済みの招集があれば { season, week, team, first }。無ければ null
export function ntWeek(state) {
  const next = state.hero.nt?.next;
  return state.phase === 'season' && next && next[0] === state.season && next[1] === state.round ? { season: next[0], week: next[1], team: next[2], first: next[3] === 1 } : null;
}
// 招集の判定の入力（年齢・段階・総合力・今季の直近の活躍。代表の週は除く）。怪我で離脱中なら null（候補外）
function ntInput(state) {
  const hero = state.hero;
  if (injured(hero, state.clock.day)) return null;
  const recent = recentForm(state.matches.filter((m) => m.season === state.season && m.hero.status !== 'nt')
    .map((m) => ({ min: m.hero.min, rating: m.report?.rating ?? null, goals: m.hero.stats?.goals ?? 0, assists: m.hero.stats?.ast ?? 0 })));
  return { age: heroAge(hero, state.clock.day), level: state.club.level, overall: overall(hero), recent };
}
// いまの状態での、資格のある代表と招集率（測定用。状態を変えない）
export const ntOdds = (state) => { const input = ntInput(state); return input ? callOdds(input) : []; };
// 招集の判定（窓の NT.notice 週前）。advanceWeek の週の更新のあと、state.round がその週になったときに1回だけ呼ぶ。state を書き換える。
// 怪我で離脱中の週は候補外。活躍は今季の直近の節（代表の週は除く）から見る
export function ntJudge(state) {
  if (state.phase !== 'season') return;
  const window = NT.windows.find((w) => w - NT.notice === state.round);
  if (window === undefined) return;
  const input = ntInput(state);
  if (!input) return;
  const pick = pickCall({ seed: state.seed, season: state.season, window, ...input });
  if (!pick) return;
  const nt = (state.hero.nt ??= emptyNt());
  nt.next = [state.season, window, pick.team, nt.n === 0 ? 1 : 0];
}
// 窓の週の代表の試合（簡易）。hero は今週の練習のあとの主人公。戻り値: { team, first, week, games, min, goals, apps }
export function ntPlay(state, call, hero) {
  const games = ntGames({ seed: state.seed, season: state.season, window: call.week, team: call.team, first: call.first, overall: overall(hero), position: hero.play.mainPosition });
  return { team: call.team, first: call.first, week: call.week, games, min: games.reduce((n, g) => n + g.min, 0), goals: games.reduce((n, g) => n + g.goals, 0), apps: games.filter((g) => g.min > 0).length };
}
// 窓の週の反映（週の更新のあと）。run が null なら、怪我で辞退（招集は済んだものとして外す）。report はその週の試合後レポート（書き足す）。state は書き換える
export function ntApply(state, call, run, report) {
  const hero = state.hero, nt = (hero.nt ??= emptyNt());
  nt.next = null;
  if (!run) { nt.out++; report.nt = { team: call.team, out: true }; return; }
  nt.n++;
  nt.last = [state.season, call.week, call.team];
  nt.apps += run.apps; nt.goals += run.goals;
  for (const g of run.games) {
    if (g.rating !== null) { nt.rated++; nt.rsum += g.rating * 2; }
    nt.log.push({ season: state.season, week: call.week, team: call.team, opp: g.opp, score: [...g.score], min: g.min, goals: g.goals, rating: g.rating });
  }
  if (nt.log.length > NT.logMax) nt.log.splice(0, nt.log.length - NT.logMax);
  // クラブの評価: 初招集 +evalFirst・以後は +evalNext・年1回まで。上がるのは「立場の初期値 + SUB_EVAL.cap」まで（下がらない）
  const before = hero.eval, base = ROLES[state.club.role].eval, cap = Math.min(EVAL_MAX, base + SUB_EVAL.cap);
  const gain = nt.bonus === state.season ? 0 : call.first ? NT.evalFirst : NT.evalNext;
  nt.bonus = state.season;
  const after = gain ? Math.max(before, Math.min(before + gain, cap)) : before;
  hero.eval = after;
  if (after !== before) report.eval = { before: report.eval.before, after, parts: { ...(report.eval.parts ?? {}), nt: after - before } };
  report.nt = { team: call.team, first: call.first, games: run.games.map((g) => ({ ...g, score: [...g.score] })), eval: after - before };
}
// 代表の予定・知らせ（今週の画面に出す）。kind: 'call' 招集の発表 / 'away' 今週は代表の週 / 'next' 次の窓。state を変えない
export function ntNotices(state) {
  if (state.phase !== 'season') return [];
  const out = [], next = state.hero.nt?.next, week = ntWeek(state);
  if (week) out.push({ kind: 'away', team: week.team, text: `今週は${NT_TEAMS[week.team].name}の親善試合（${NT.games}試合）。クラブの試合には出ません。` });
  else if (next) out.push({ kind: 'call', team: next[2], text: `${NT_TEAMS[next[2]].name}に${next[3] ? '追加' : ''}招集されました。第${next[1] + 1}節の週（あと${next[1] - state.round}週）はクラブの試合に出ません。` });
  else {
    const window = NT.windows.find((w) => w >= state.round);
    if (window !== undefined && state.round >= window - NT.notice) out.push({ kind: 'next', text: `第${window + 1}節の週は代表の窓です。今回は招集されていません。` });
  }
  return out;
}
// 代表の通算（選手画面用）。nt が無ければ null
export function ntSummary(hero) {
  const nt = hero.nt;
  return nt ? { n: nt.n, out: nt.out, apps: nt.apps, goals: nt.goals, rating: nt.rated ? Math.round(nt.rsum / nt.rated * 50) / 100 : null, last: nt.last, log: nt.log } : null;
}
// 大会の日本の1試合の記録の検査（hero.nt.cup.res）
const validCupGame = (g) => obj(g) && Array.isArray(g.score) && g.score.length === 2 && g.score.every((v) => int(v, 0, 99)) && (g.pk === null || (Array.isArray(g.pk) && g.pk.length === 2 && g.pk.every((v) => int(v, 0, 30)) && g.pk[0] !== g.pk[1] && g.score[0] === g.score[1])) &&
  int(g.min, 0, 120) && int(g.goals, 0, 9) && (g.rating === null ? g.min === 0 && g.goals === 0 : g.min > 0 && g.rating >= 4 && g.rating <= 10 && Number.isInteger(g.rating * 2));
// 大会の記録（B65 N-3）。cup: 呼ばれた大会の途中・結果。cups: 終わった大会の成績
function validCups(nt, s) {
  const c = nt.cup;
  if (c !== undefined && !(obj(c) && Object.hasOwn(NT_CUPS, c.id) && int(c.season, 1, s.season) && c.team === NT_CUPS[c.id].team && (c.first === 0 || c.first === 1) && (c.done === 0 || c.done === 1) && (c.hurt === undefined || c.hurt === 1) &&
    Array.isArray(c.res) && c.res.length <= 8 && c.res.every(validCupGame))) return false;
  const l = nt.cups;
  return l === undefined || (Array.isArray(l) && l.length <= NT_CUP_LOG && l.every((e) => obj(e) && Object.hasOwn(NT_CUPS, e.id) && int(e.season, 1, s.season) && e.team === NT_CUPS[e.id].team && int(e.r, 0, NT_CUP_RESULT.length - 1) && (e.h === undefined || e.h === 1) && int(e.apps, 0, 8) && int(e.goals, 0, 99)));
}
// 保存の検査（check.js から）。無ければ従来（代表なし）で通る
export function validNt(nt, s) {
  if (nt === undefined) return true;
  if (!obj(nt) || !int(nt.n, 0, 999) || !int(nt.out, 0, 999) || !int(nt.apps, 0, 9999) || !int(nt.goals, 0, 9999) || !int(nt.rated, 0, nt.apps) || !int(nt.rsum, nt.rated * 8, nt.rated * 20) || !int(nt.bonus, 0, s.season)) return false;
  if (!validCups(nt, s)) return false;
  const next = nt.next;
  if (next !== null && !(Array.isArray(next) && next.length === 4 && s.phase === 'season' && next[0] === s.season && NT.windows.includes(next[1]) && ntCodes(next[2]) && (next[3] === 0 || next[3] === 1) &&
    s.round >= next[1] - NT.notice && s.round <= next[1])) return false;
  const last = nt.last;
  if (last !== null && !(Array.isArray(last) && last.length === 3 && int(last[0], 1, s.season) && NT.windows.includes(last[1]) && ntCodes(last[2]))) return false;
  return Array.isArray(nt.log) && nt.log.length <= NT.logMax && nt.log.every((e) => obj(e) && int(e.season, 1, s.season) && NT.windows.includes(e.week) && (e.season < s.season || e.week < s.round || s.round === ROUNDS) &&
    ntCodes(e.team) && typeof e.opp === 'string' && Array.isArray(e.score) && e.score.length === 2 && e.score.every((v) => int(v, 0, 99)) && int(e.min, 0, 120) && int(e.goals, 0, 9) &&
    (e.rating === null ? e.min === 0 : e.min > 0 && e.rating >= 4 && e.rating <= 10 && Number.isInteger(e.rating * 2)));
}
