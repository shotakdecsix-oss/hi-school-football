import { readFileSync } from 'node:fs';
const rows = readFileSync(process.argv[2] || '/tmp/e/m.jsonl', 'utf8').split('\n').filter(Boolean).map(JSON.parse), by = {};
for (const r of rows) (by[r.p] ??= []).push(r);
const avg = (a, f) => a.reduce((s, x) => s + f(x), 0) / a.length, se = (a, f) => { const m = avg(a, f); return Math.sqrt(a.reduce((s, x) => s + (f(x) - m) ** 2, 0) / (a.length - 1) / a.length); };
const sum = (v) => v[0] + v[1] + v[2], pts = (r) => (sum(r.g[0]) > sum(r.g[1]) ? 100 : sum(r.g[0]) === sum(r.g[1]) ? 100 / 3 : 0);
console.log('組 | n | 勝-分-敗 | 勝ち点率±SE | 得点-失点 | 前半 / 後半20分 / 残り の得点-失点 | 体力60分 自-相 | 終了 自-相 | 終盤スプリントm 自-相 | シュート');
for (const [p, a] of Object.entries(by)) {
  const w = a.filter((r) => sum(r.g[0]) > sum(r.g[1])).length, d = a.filter((r) => sum(r.g[0]) === sum(r.g[1])).length;
  const b = (i) => `${avg(a, (r) => r.g[0][i]).toFixed(2)}-${avg(a, (r) => r.g[1][i]).toFixed(2)}`;
  const two = (k, f = 100) => `${(f * avg(a, (r) => r[k][0])).toFixed(0)}-${(f * avg(a, (r) => r[k][1])).toFixed(0)}`;
  console.log(`${p} | ${a.length} | ${w}-${d}-${a.length - w - d} | ${avg(a, pts).toFixed(1)}±${se(a, pts).toFixed(1)} | ${avg(a, (r) => sum(r.g[0])).toFixed(2)}-${avg(a, (r) => sum(r.g[1])).toFixed(2)} | ${b(0)} / ${b(1)} / ${b(2)} | ${two('sta60')} | ${two('staEnd')} | ${two('sprLate', 1)} | ${two('sh', 1)}`);
}
