// 学年×ランクの人数（年度末・4年目以降の平均）を、SHO の目標（2026-12-19）と並べる。
// 使い方: node tools/growthbalance-grade.mjs ディレクトリ [種の下限] [種の上限] [絞り込み文字列]
import { readdirSync, readFileSync } from 'node:fs';
const [dir, lo = 0, hi = 1e9, only = ''] = process.argv.slice(2);
const runs = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(`${dir}/${f}`))).filter(r => r.seed >= +lo && r.seed <= +hi);
const RK = 'SABCDEFG';
const T = { // 1年/2年/3年
  standard: { S: [0, 0, 0], A: [.05, .05, .2], B: [.3, .6, 1], C: [1.2, 2, 2.6], D: [2.8, 3.5, 3.8], E: [3.5, 3.3, 2.8], F: [3, 2, 1.4], G: [1.2, .5, .2] },
  strong: { S: [.05, .15, .4], A: [.4, .7, 1], B: [1.3, 1.7, 2], C: [3.2, 3.6, 3.8], D: [3.5, 3.2, 2.9], E: [2.5, 2, 1.5], F: [1, .6, .4], G: [.05, .05, 0] },
  weak: { S: [0, 0, 0], A: [0, 0, 0], B: [.05, .1, .2], C: [.4, .8, 1.2], D: [1.8, 2.6, 3.2], E: [3.5, 3.7, 3.6], F: [4, 3.3, 2.9], G: [2.25, 1.5, .9] }
};
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const se = a => a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - mean(a)) ** 2, 0) / (a.length - 1) / a.length) : NaN;
const cells = {};
for (const r of runs) (cells[`${r.level}/${r.mode}/${r.variant}`] ??= []).push(r);
const out = [];
for (const k of Object.keys(cells).sort().filter(k => k.includes(only))) {
  const rs = cells[k], lv = rs[0].level, ys = rs.map(r => r.yearsOut.filter(y => y.year >= 4)), n = ys.flat().length;
  out.push(`### ${k}（${rs.length}種・${n}年）　実測 / 目標（${lv}・勧誘毎日の目標）`);
  out.push('| ランク | 1年 | 2年 | 3年 |'); out.push('|---|---|---|---|');
  for (const r of RK) out.push(`| ${r} | ` + [1, 2, 3].map(g => `${mean(ys.map(a => mean(a.map(y => y.gradeRank[g][r])))).toFixed(2)} / ${T[lv][r][g - 1]}`).join(' | ') + ' |');
  const s3 = ys.map(a => mean(a.map(y => y.gradeRank[3].S + y.gradeRank[3].A)));
  const tr = rs.flatMap(r => r.traj), A = tr.filter(t => t.rank === 'A' && t.g[1] !== null), B = tr.filter(t => t.rank === 'B' && t.g[1] !== null);
  const d = (L, i) => L.length ? mean(L.map(t => t.g[i] - t.entry)).toFixed(1) : '-';
  out.push(`- 先発11の平均 ${mean(ys.map(a => mean(a.map(y => y.meanTop11)))).toFixed(1)}±${se(ys.map(a => mean(a.map(y => y.meanTop11)))).toFixed(1)}／全国出場の年 ${(100 * mean(ys.map(a => mean(a.map(y => +!!y.cupWins.national))))).toFixed(0)}%／3年の S+A ${mean(s3).toFixed(2)}／S人数(全学年) ${mean(ys.map(a => mean(a.map(y => y.sCount)))).toFixed(2)}±${se(ys.map(a => mean(a.map(y => y.sCount)))).toFixed(2)}`);
  out.push(`- 入部時 A（${A.length}人）の伸び: 1年後 ${d(A, 0)}／2年後 ${d(A, 1)}／3年後 ${d(A, 2)}　入部時 B（${B.length}人）: ${d(B, 0)}／${d(B, 1)}／${d(B, 2)}`);
  out.push(`- 1年目の伸び（開始時の部員の平均、1年後）: ${mean(rs.map(r => r.yearsOut[0].initDelta)).toFixed(1)}\n`);
}
console.log(out.join('\n'));
