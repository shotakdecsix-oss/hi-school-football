// 所属リーグ: 20クラブ・総当たり38節。他クラブは強さ値だけ。結果は自前の簡易モデル。
import { J1, J2, J3 } from '../../data/destinations.js';
import { STYLES } from '../../data/styles.js';
import { TIER, THRESH, CLUB_CENTER, CLUB_SPREAD, CLUBS } from './consts.js';
import { P, rand } from './rng.js';
import { hasRealClub, realStrength } from '../realRoster.js';

export const POOLS = { [TIER.J3]: J3, [TIER.J2]: J2, [TIER.J1]: J1 };
// real: 実名の名簿で始めたセーブ。実在クラブの強さは名簿から（無ければ従来の乱数）
export function clubProfile(seed, level, name, real = false) {
  const styles = Object.keys(STYLES);
  return { name, strength: real && hasRealClub(name) ? realStrength(name) : THRESH[level] + CLUB_CENTER + rand(seed, P.clubStrength, name, 0, -CLUB_SPREAD, CLUB_SPREAD),
    style: styles[rand(seed, P.clubStyle, name, 0, 0, styles.length - 1)] };
}
// 円卓法。前半19節のあと、ホームとアウェーを入れ替えて後半19節。戻り値: [節][試合] = [ホーム番号, アウェー番号]
export function createSchedule(seed, level, n = CLUBS, season = 1) {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = rand(seed, P.fixture, season > 1 ? `${level}:${season}` : `${level}`, i, 0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const first = [];
  const ring = order.slice(1);
  for (let r = 0; r < n - 1; r++) {
    const line = [order[0], ...ring];
    first.push(Array.from({ length: n / 2 }, (_, i) => {
      const a = line[i], b = line[n - 1 - i];
      return (i === 0 ? r % 2 : i % 2) ? [b, a] : [a, b];
    }));
    ring.unshift(ring.pop());
  }
  return [...first, ...first.map((round) => round.map(([h, a]) => [a, h]))];
}
// clubs を省くと、段階の標準のクラブ表（1年目）。2年目以降は world（年度更新で動いたクラブ表）を渡す。
export function createLeague(seed, level, { clubs, season = 1 } = {}) {
  return { level, clubs: (clubs ?? POOLS[level].map((name) => clubProfile(seed, level, name))).map((c) => ({ ...c })),
    schedule: createSchedule(seed, level, CLUBS, season), results: [] };
}
// 3つのリーグのクラブ表（名前・強さ・スタイル）。年度更新で入れ替わる。
export const createWorld = (seed, real = false) => Object.fromEntries(Object.keys(POOLS).map((level) => [level, POOLS[level].map((name) => clubProfile(seed, Number(level), name, real))]));

// 簡易モデルの得点式は sim/national/score.js に移した（B65 N-5）。ここは再 export
export { goalExpectation, simpleScore } from '../national/score.js';
// 順位表。勝ち点 → 得失点差 → 総得点 → 抽選（シードで固定）。
export function standings(league, seed) {
  const table = league.clubs.map((c, i) => ({ index: i, name: c.name, played: 0, win: 0, draw: 0, loss: 0, gf: 0, ga: 0, points: 0 }));
  league.results.forEach((round, r) => round.forEach(([hg, ag], m) => {
    const [h, a] = league.schedule[r][m];
    for (const [t, f, g] of [[table[h], hg, ag], [table[a], ag, hg]]) {
      t.played++; t.gf += f; t.ga += g;
      if (f > g) { t.win++; t.points += 3; } else if (f === g) { t.draw++; t.points++; } else t.loss++;
    }
  }));
  const tie = (t) => rand(seed, P.tableTie, t.name, 0, 0, 999999);
  return table.sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || tie(a) - tie(b) || a.index - b.index)
    .map((t, i) => ({ rank: i + 1, ...t }));
}
