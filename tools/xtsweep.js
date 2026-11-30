// 段階3の基準と回数の上限を変えたときの比較: node tools/xtsweep.js out.jsonl（tools/xtrun.js の出力）
// 変更前の認定（守備3人・xG0.06・上限3）に対して、各案の回数の分布と、追加で認定される崩しの中身を出す。段階3（熟成3）の試合だけ使う。
import { readFileSync } from 'node:fs';
const rows = readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse).filter((r) => r.stage === 4);
const NOW = { beaten: 3, xg: 0.06, cap: 3 };
const PLANS = [['変更前', 3, 0.06, 3], ['上限5だけ', 3, 0.06, 5], ['A 2人/.05', 2, 0.05, 5], ['B 2人/.03', 2, 0.03, 5], ['C 1人/.04', 1, 0.04, 5], ['D 1人/.03', 1, 0.03, 5], ['E 0人/.05', 0, 0.05, 5]];
const pick = (r, th) => r.list.filter((s) => s.passes >= 3 && s.oneTouch >= 1 && s.beaten >= th.beaten && s.xg >= th.xg).slice(0, th.cap);
const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);
for (const diff of [0, -2]) {
  const list = rows.filter((r) => r.diff === diff);
  console.log(`== 能力差 ${diff}（${list.length}試合）\n案 | 平均±標準誤差 | 0回 1 2 3 4 5 の試合% | 追加分: 件/試合・守備≥3 / 2 / 1以下 % ・守備の中央値・xG中央値・xG<0.05% ・得点%`);
  for (const [name, beaten, xg, cap] of PLANS) {
    const h = [0, 0, 0, 0, 0, 0], per = [], add = [];
    for (const r of list) {
      const got = pick(r, { beaten, xg, cap }), now = pick(r, NOW);
      h[got.length]++; per.push(got.length); add.push(...got.filter((s) => !now.includes(s)));
    }
    const n = list.length, mean = per.reduce((a, b) => a + b, 0) / n, se = Math.sqrt(per.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) / n), k = add.length;
    console.log(`${name} | ${mean.toFixed(2)}±${se.toFixed(2)} | ${h.map((v) => pct(v, n)).join(' ')} | ` + (k ? `${(k / n).toFixed(2)}・${pct(add.filter((s) => s.beaten >= 3).length, k)}/${pct(add.filter((s) => s.beaten === 2).length, k)}/${pct(add.filter((s) => s.beaten <= 1).length, k)}・${med(add.map((s) => s.beaten))}人・${med(add.map((s) => s.xg)).toFixed(3)}・${pct(add.filter((s) => s.xg < 0.05).length, k)}・${pct(add.filter((s) => s.goal).length, k)}` : '-'));
  }
}
