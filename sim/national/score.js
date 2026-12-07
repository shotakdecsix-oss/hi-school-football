// 簡易モデルの得点（B65 N-5 で sim/success/league.js から移した。式は変えていない）。リーグの試合・代表の試合・大会で共有する。
import { exp } from '../../engine/core/math.js';
import { NP, rand } from './rng.js';

// ── 簡易モデル ──
// 強さの差 d（エンジンの能力の単位 = 総合力10 が 1）から、合計得点の期待値と得点比の対数を表で引く。
// 勝ち点率 (3勝+分)/(3試合) はエンジンの較正（CLAUDE.md の AB_C v49: 一律差 1・3・5 で 62.0・84.3・91.7%）に合わせ、
// 合計得点は生成した25人どうしをエンジンで戦わせた実測（v51・570試合: 差 0・1・3・5 で約 4.0・3.8・4.5・5.7点）に合わせる。
// 得点比は合計得点のポアソンで逆算した値。同じ強さの勝ち点率は約46.5%。ホームの有利は無い。
const TOTAL = [[0, 3.9], [1, 3.9], [3, 4.5], [5, 5.6], [8, 5.6]];
const RATIO = [[0, 0], [1, 0.42], [3, 1.13], [5, 1.39], [8, 1.9]];
function lookup(table, d) {
  const x = Math.min(d, table.at(-1)[0]), i = Math.max(1, table.findIndex(([v]) => v >= x));
  const [x0, y0] = table[i - 1], [x1, y1] = table[i];
  return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
}
export function goalExpectation(strengthA, strengthB) {
  const diff = (strengthA - strengthB) / 10, d = Math.abs(diff);
  const q = exp((diff < 0 ? -1 : 1) * lookup(RATIO, d)), total = lookup(TOTAL, d);
  const a = total * q / (1 + q);
  return [a, total - a];
}
function poisson(mean, u) {
  let k = 0, term = exp(-mean), sum = term;
  while (u >= sum && k < 20) { term *= mean / ++k; sum += term; }
  return k;
}
export function simpleScore(seed, key, home, away) {
  return goalExpectation(home, away).map((mean, side) => poisson(mean, rand(seed, NP.score, key, side, 0, 999999) / 1000000));
}
