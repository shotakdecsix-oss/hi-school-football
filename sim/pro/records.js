// B109 P5: クラブの記録（歴代）と卒業生の演出。保存は history の任意項目 `grads` だけ（版1のまま。無いセーブは 0 として読む）。
// 実名寄り: クラブ名は実在、ロゴ・実在選手は使わない。カップ戦の得点・出場はリーグの成績（season）に数えない。
import { schoolKit, validKit } from '../../data/kits.js';

// 卒業生（高校のセーブから来た選手）のその季の合計。季末の summary に入れる
export function seasonGrads(players) {
  const g = players.filter((p) => p.origin);
  return { n: g.length, g: g.reduce((s, p) => s + p.play.season.g, 0), a: g.reduce((s, p) => s + p.play.season.a, 0) };
}
// 出身校の色（保存した色。無い・古いセーブは校名から決まる色）
export const originKit = (p) => (validKit(p.origin?.kit) ? p.origin.kit : schoolKit(null, p.origin?.school ?? ''));
// 卒業生の出身校（名簿の「？」用。重複なし・人数の多い順）
export function schoolsOf(players) {
  const n = new Map();
  for (const p of players) if (p.origin) n.set(p.origin.school, (n.get(p.origin.school) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([school, count]) => ({ school, count, kit: originKit(players.find((p) => p.origin?.school === school)) }));
}
// ホームの一言: 直近のリーグ戦で得点した卒業生（名前で照合。同名が複数いれば出さない）。無ければ null
export function gradGoal(state) {
  const last = state.matches.at(-1);
  if (!last) return null;
  for (const [, side, name, own] of last.goals) {
    if (side !== 0 || own) continue;
    const hit = state.players.filter((p) => p.origin && p.name.join(' ') === name);
    if (hit.length === 1) return { name, school: hit[0].origin.school, kit: originKit(hit[0]), season: hit[0].play.season.g };
  }
  return null;
}
// 歴代の記録（終わった季の history から。1人の通算は持たない）
export function clubRecords(history = []) {
  const best = (f) => history.reduce((b, h) => (b === null || f(h) > f(b) ? h : b), null);
  const top = best((h) => h.level * 100 - h.rank), pts = best((h) => h.points), gf = best((h) => h.gf), sc = best((h) => h.scorer?.[1] ?? 0);
  return {
    seasons: history.length,
    rank: top && { season: top.season, level: top.level, rank: top.rank },
    points: pts && { season: pts.season, value: pts.points },
    goals: gf && { season: gf.season, value: gf.gf },
    scorer: sc?.scorer ? { season: sc.season, name: sc.scorer[0], value: sc.scorer[1] } : null,
    titles: history.filter((h) => h.rank === 1).length,
    cupTitles: history.reduce((n, h) => n + (h.cups ?? []).filter((c) => c.status === '優勝').length, 0),
    promoted: history.filter((h) => h.to > h.level).length,
    gradGoals: history.reduce((n, h) => n + (h.grads?.g ?? 0), 0),
  };
}
