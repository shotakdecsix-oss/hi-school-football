// 所属リーグ: 20クラブ・総当たり38節。他クラブは強さ値だけ。結果は自前の簡易モデル。
import { J1, J2, J3 } from '../../data/destinations.js';
import { STYLES } from '../../data/styles.js';
import { exp } from '../../engine/core/math.js';
import { TIER, THRESH, CLUB_CENTER, CLUB_SPREAD, CLUBS } from './consts.js';
import { P, rand } from './rng.js';

export const POOLS = { [TIER.J3]: J3, [TIER.J2]: J2, [TIER.J1]: J1 };
export function clubProfile(seed, level, name) {
  const styles = Object.keys(STYLES);
  return { name, strength: THRESH[level] + CLUB_CENTER + rand(seed, P.clubStrength, name, 0, -CLUB_SPREAD, CLUB_SPREAD),
    style: styles[rand(seed, P.clubStyle, name, 0, 0, styles.length - 1)] };
}
// 円卓法。前半19節のあと、ホームとアウェーを入れ替えて後半19節。戻り値: [節][試合] = [ホーム番号, アウェー番号]
export function createSchedule(seed, level, n = CLUBS) {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = rand(seed, P.fixture, `${level}`, i, 0, i);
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
export function createLeague(seed, level) {
  return { level, clubs: POOLS[level].map((name) => clubProfile(seed, level, name)), schedule: createSchedule(seed, level), results: [] };
}

// ── 簡易モデル ──
// 合計得点の期待値は TOTAL。強さの差 d（エンジンの能力の単位 = 総合力10 が 1）から得点比の対数を表で引き、
// 勝ち点率 (3勝+分)/(3試合) がエンジンの較正（CLAUDE.md の AB_C v49: 一律差 1・3・5 で 62.0・84.3・91.7%）に合うようにする。
// 表は合計 3.2 点のポアソンで逆算した値。同じ強さの勝ち点率は約46%（引き分けのぶん50%より低い）。ホームの有利は無い。
export const TOTAL = 3.2;
const RATIO = [[0, 0], [1, 0.48], [3, 1.44], [5, 2.18], [8, 3]];
export function goalExpectation(strengthA, strengthB) {
  const diff = (strengthA - strengthB) / 10, d = Math.min(Math.abs(diff), RATIO.at(-1)[0]);
  const i = Math.max(1, RATIO.findIndex(([x]) => x >= d));
  const [x0, y0] = RATIO[i - 1], [x1, y1] = RATIO[i];
  const q = exp((diff < 0 ? -1 : 1) * (y0 + (y1 - y0) * (d - x0) / (x1 - x0)));
  const a = TOTAL * q / (1 + q);
  return [a, TOTAL - a];
}
function poisson(mean, u) {
  let k = 0, term = exp(-mean), sum = term;
  while (u >= sum && k < 15) { term *= mean / ++k; sum += term; }
  return k;
}
export function simpleScore(seed, key, home, away) {
  return goalExpectation(home, away).map((mean, side) => poisson(mean, rand(seed, P.score, key, side, 0, 999999) / 1000000));
}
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
