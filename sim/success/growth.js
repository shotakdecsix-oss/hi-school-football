// 自選手の月ごとの成長の記録（B94）。任意項目 state.growth。無いセーブはそのまま読め、記録はこれから始まる（過去の月は作らない）。
// 1行 = [季, 月, 年齢, 総合力, 能力の全部（engine/abil.js の順）]。能力のまとまりは表示のときに作る。同じ月の行は、後の週で上書き（月末の値）。
// 表示用の記録だけで、試合・成長の計算はこの項目を読まない。
import { NAB } from '../../engine/abil.js';
import { overall } from './player.js';
import { heroAge } from './week.js';
import { successMonth } from './weather.js';

const HEAD = 4;
const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
// 季の始めの月（2月）を 0 とした通算の月
export const monthIndex = (season, month) => (season - 1) * 12 + (month + 10) % 12;
// before は週を進める前の状態、next は進めた後（next を書き換える）
export function recordGrowth(next, before) {
  const season = before.season, day = before.clock.day, month = successMonth(season, day);
  const row = [season, month, heroAge(next.hero, day), Math.round(overall(next.hero) * 10) / 10, ...next.hero.play.ab];
  const rows = next.growth ??= [], last = rows.at(-1);
  if (last && last[0] === season && last[1] === month) rows[rows.length - 1] = row; else rows.push(row);
}
export const validGrowth = (rows, season) => Array.isArray(rows) && rows.every((r, i) => Array.isArray(r) && r.length === HEAD + NAB &&
  int(r[0], 1, season) && int(r[1], 1, 12) && int(r[2], 10, 60) && Number.isFinite(r[3]) && r[3] >= 0 && r[3] <= 200 && r.slice(HEAD).every((v) => int(v, 0, 200)) &&
  (!i || monthIndex(r[0], r[1]) > monthIndex(rows[i - 1][0], rows[i - 1][1])));
export const abilitiesOf = (row) => row.slice(HEAD);
