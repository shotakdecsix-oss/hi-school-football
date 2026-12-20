// 他校の目標表（sim/competitions.js の OPP_TARGET・ENTRY_GAIN）を、自校の実測から作り直すための集計。結果は手で貼る（自動では更新しない）。
// 使い方: node tools/growthbalance-all.mjs DIR 2 standard:daily:engine:100001-100005 strong:daily:engine:100001-100005 weak:daily:engine:100001-100005
//         （YEARS=10 を付ける） → node tools/oppdist.mjs DIR [開始年=4]
import fs from 'node:fs';
const dir = process.argv[2], from = +(process.argv[3] ?? 4), RK = 'SABCDEFG';
const own = {};
for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) { const r = JSON.parse(fs.readFileSync(`${dir}/${f}`)); (own[r.level] ??= []).push(r); }
const r2 = n => +n.toFixed(2);
console.log('export const OPP_TARGET = {');
for (const lv of ['weak', 'standard', 'strong']) {
  const rows = [1, 2, 3].map(g => {
    const m = Object.fromEntries([...RK].map(k => [k, 0])); let c = 0;
    for (const r of own[lv] ?? []) for (const y of r.yearsOut) if (y.year >= from && y.gradeRank?.[g]) { c++; for (const k of RK) m[k] += y.gradeRank[g][k]; }
    return '[' + [...RK].map(k => r2(m[k] / (c || 1))).join(', ') + ']';
  });
  console.log(`  ${lv}: [${rows.join(', ')}],`);
}
console.log('};');
const gain = lv => { const d = []; for (const r of own[lv] ?? []) for (const t of r.traj) if (t.origin !== 'initial' && t.g[0] != null) d.push(t.g[0] - t.entry); return r2(d.reduce((a, b) => a + b, 0) / (d.length || 1)); };
console.log(`export const ENTRY_GAIN = {weak: ${gain('weak')}, standard: ${gain('standard')}, strong: ${gain('strong')}};`);
