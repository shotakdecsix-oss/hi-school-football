// tools/xtrun.js の出力に基準を当てて表にする: node tools/xtsum.js out.jsonl [特性の入れ方 mix|none|3] [基準 now|flat（段階を上げても基準・上限をゆるめない）]
// 特性は未取得なので仮定で当てる（外野10人それぞれ、組に使う特性を 0・1・2個 = 20・45・35%。400通りの平均）。none = 組なし。
import { readFileSync } from 'node:fs';
import { XT_BASE, XT_TIERS, XT_CAP, XT_MIN_PASS, XT_MIN_OT } from '../engine/extreme.js';
import { COMBOS } from '../data/combos.js';
const [file, mode = 'mix', th = 'now'] = process.argv.slice(2);
const rows = readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse);
const IDS = [...new Set(COMBOS.flatMap((c) => [c.a, c.b]))];
let st = 12345; const rnd = () => (st = (Math.imul(st, 1664525) + 1013904223) >>> 0) / 4294967296;
const draws = [];
for (let r = 0; r < (mode === 'none' ? 1 : 400); r++) {
  const T = Array.from({ length: 11 }, () => new Set());
  if (mode === 'mix') for (let s = 1; s < 11; s++) { const u = rnd(), n = u < 0.2 ? 0 : u < 0.65 ? 1 : 2; while (T[s].size < n) T[s].add(IDS[Math.floor(rnd() * IDS.length)]); }
  draws.push(T);
}
const combo = (T, seats) => COMBOS.some((c) => seats.some((i) => T[i].has(c.a) && seats.some((j) => j !== i && T[j].has(c.b))));
const groups = new Map();
for (const r of rows) { const k = `${r.diff} ${r.stage}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
console.log('能力差 段階 試合 | 認定/試合 (±標準誤差) | T / C / T+C | 0回 1 2 3 4 5 の試合% | 得点/認定% | 勝ち点率%');
for (const [key, list] of [...groups].sort((a, b) => b[0].split(' ')[0] - a[0].split(' ')[0] || a[0].split(' ')[1] - b[0].split(' ')[1])) {
  const sum = { T: 0, C: 0, TC: 0 }, hist = [0, 0, 0, 0, 0, 0], per = []; let goals = 0, pts = 0;
  for (const r of list) {
    let tot = 0;
    for (const T of draws) {
      let n = 0;
      for (const s of r.list) {
        if (s.passes < XT_MIN_PASS || s.oneTouch < XT_MIN_OT) continue;
        const t = s.tier ? (th === 'flat' ? XT_BASE : XT_TIERS[s.tier - 1]) : XT_BASE;
        if (s.beaten < t.beaten || s.xg < t.xg) continue;
        if (n >= (th === 'flat' ? XT_CAP : t.cap ?? XT_CAP)) continue;
        const c = combo(T, s.seats); if (!s.tier && !c) continue;
        n++; sum[s.tier ? (c ? 'TC' : 'T') : 'C'] += 1 / draws.length; goals += s.goal / draws.length;
      }
      hist[n] += 1 / draws.length; tot += n / draws.length;
    }
    per.push(tot); pts += r.score[0] > r.score[1] ? 1 : r.score[0] === r.score[1] ? 0.5 : 0;
  }
  const n = list.length, mean = per.reduce((a, b) => a + b, 0) / n, se = Math.sqrt(per.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) / n);
  const all = sum.T + sum.C + sum.TC, f = (v) => (v / n).toFixed(2), [d, stage] = key.split(' ');
  console.log(`${d} ${stage} ${n} | ${mean.toFixed(2)} ±${se.toFixed(2)} | ${f(sum.T)} / ${f(sum.C)} / ${f(sum.TC)} | ${hist.map((v) => Math.round(100 * v / n)).join(' ')} | ${all ? Math.round(100 * goals / all) : '-'} | ${(100 * pts / n).toFixed(0)}`);
}
