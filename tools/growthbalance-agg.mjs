// growthbalance の結果（JSON）を集計して表にする。node tools/growthbalance-agg.mjs ディレクトリ [seed下限] [seed上限]
import { readdirSync, readFileSync } from 'node:fs';
const [dir, lo = 0, hi = 1e9] = process.argv.slice(2);
const runs = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(`${dir}/${f}`))).filter(r => r.seed >= +lo && r.seed <= +hi);
const cells = {};
for (const r of runs) (cells[`${r.level}/${r.mode}/${r.variant}`] ??= []).push(r);
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const se = a => a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - mean(a)) ** 2, 0) / (a.length - 1) / a.length) : NaN;
const f = (a, d = 2) => `${mean(a).toFixed(d)}±${se(a).toFixed(d)}`;
const RK = 'SABCDEFG', FROM = 4; // 4年目以降（部員が入れ替わった後）
const sub = (r, from = FROM) => r.yearsOut.filter(y => y.year >= from);
const perSeed = (rs, fn) => rs.map(fn);
// 上位校の年: 県の選手権予選（championship）でベスト8以上（勝ち数が回戦数-2以上）か優勝
const top = y => !!y.cupWins.national; // 全国選手権の本戦に出た年（上位校の年）
const topF = y => { const c = y.cupWins.national; return c && (c[2] || c[0] >= c[1] - 1); }; // 決勝以上
const out = [];
const keys = Object.keys(cells).sort();
out.push('## 1. 部員の S 人数（年度末・4年目以降の平均。±は種どうしの標準誤差）');
out.push('| 格/視察/案 | 種数 | S人数 平均 | S≥4の年の割合 | S≥7の年の割合 | 先発11の平均 | A以上 | 全国出場年のS | 年数 | 決勝以上の年のS | 年数 |');
out.push('|---|---|---|---|---|---|---|---|---|---|---|');
for (const k of keys) {
  const rs = cells[k], ys = rs.map(r => sub(r));
  const all = ys.flat(), topY = all.filter(top);
  out.push(`| ${k} | ${rs.length} | ${f(ys.map(a => mean(a.map(y => y.sCount))))} | ${(100 * mean(ys.map(a => mean(a.map(y => +(y.sCount >= 4)))))).toFixed(0)}% | ${(100 * mean(ys.map(a => mean(a.map(y => +(y.sCount >= 7)))))).toFixed(0)}% | ${f(ys.map(a => mean(a.map(y => y.meanTop11))), 1)} | ${f(ys.map(a => mean(a.map(y => y.cnt.S + y.cnt.A))), 1)} | ${topY.length ? mean(topY.map(y => y.sCount)).toFixed(2) : '-'} | ${topY.length} | ${all.filter(topF).length ? mean(all.filter(topF).map(y => y.sCount)).toFixed(2) : '-'} | ${all.filter(topF).length} |`);
}
out.push('\n## 2. S の人数の分布（年度末・4年目以降・全種の年の割合）');
out.push('| 格/視察/案 | 0人 | 1-3人 | 4-6人 | 7人以上 | 最大 |');
out.push('|---|---|---|---|---|---|');
for (const k of keys) { const all = cells[k].flatMap(r => sub(r)).map(y => y.sCount), n = all.length, p = (a, b) => (100 * all.filter(x => x >= a && x <= b).length / n).toFixed(0) + '%'; out.push(`| ${k} | ${p(0, 0)} | ${p(1, 3)} | ${p(4, 6)} | ${p(7, 99)} | ${Math.max(...all)} |`); }
out.push('\n## 3. 勧誘の候補・声かけ・入部のランク分布（1年あたり人数。全年・全種の平均）');
out.push('| 格/視察/案 | 候補 S/A/B/C以下 | 声かけ S/A/B/C以下 | 入部(勧誘) S/A/B/C以下 | 声かけ→入部 | 一般入部 S/A/B/C以下 |');
out.push('|---|---|---|---|---|---|');
const grp = (o, g) => g.map(ks => ks.split('').reduce((a, k) => a + (o?.[k] || 0), 0));
for (const k of keys) {
  if (k.includes('/none/')) { const ys = cells[k].flatMap(r => r.yearsOut), g = ys.map(y => grp(y.general, ['S', 'A', 'B', 'CDEFG'])); out.push(`| ${k} | - | - | - | - | ${[0, 1, 2, 3].map(i => mean(g.map(x => x[i])).toFixed(2)).join('/')} |`); continue; }
  const ys = cells[k].flatMap(r => r.yearsOut), G = ['S', 'A', 'B', 'CDEFG'], fmt = key => [0, 1, 2, 3].map(i => mean(ys.map(y => grp(y[key], G)[i])).toFixed(2)).join('/');
  out.push(`| ${k} | ${fmt('poolR')} | ${fmt('invR')} | ${fmt('joined')} | ${mean(ys.map(y => y.joinedN)).toFixed(1)}/${mean(ys.map(y => y.invitedN)).toFixed(1)} | ${fmt('general')} |`);
}
out.push('\n## 4. 成長の内訳（総合値の伸びの合計に対する割合。全部員・全年・全種）');
const LK = ['train', 'campBoost', 'match', 'brkMatch', 'brkTrain', 'brkChallenge', 'brkSpont', 'campBreak', 'bonus', 'other'];
out.push(`| 格/視察/案 | 総伸び(1人1年) | ${['練習', '合宿の日の上乗せ', '試合の加算', '飛躍:試合', '飛躍:練習', '飛躍:奮起', '飛躍:自然', '合宿の覚醒', 'ボーナス', 'その他'].join(' | ')} |`);
out.push('|' + '---|'.repeat(LK.length + 2));
for (const k of keys) { const rs = cells[k], tot = rs.map(r => LK.reduce((a, x) => a + r.ledger[x], 0)), py = rs.map(r => r.players ? r.years * 36 : 1); out.push(`| ${k} | ${f(rs.map((r, i) => tot[i] / (r.years * 36)), 1)} | ${LK.map(x => (100 * mean(rs.map((r, i) => r.ledger[x] / tot[i]))).toFixed(1) + '%').join(' | ')} |`); }
out.push('\n## 5. S の選手の素性（4年目以降の年度末の S。出身ごとの人数／入部時の平均／入部後の伸びの内訳の平均）');
out.push('| 格/視察/案 | 出身 | 年あたり人数 | 入部時の総合値 | 入部後の伸び | うち練習+試合+合宿上乗せ | うち飛躍 | うち合宿覚醒 |');
out.push('|---|---|---|---|---|---|---|---|');
for (const k of keys) {
  const rs = cells[k], nY = rs.length * (10 - FROM + 1);
  for (const o of ['initial', 'recruit', 'general']) {
    const ps = rs.flatMap(r => r.sPlayers.filter(p => p.year >= FROM && p.origin === o)); if (!ps.length) continue;
    const c = x => mean(ps.map(p => p.cum?.[x] || 0)), reg = c('train') + c('campBoost') + c('match'), brk = c('brkMatch') + c('brkTrain') + c('brkChallenge') + c('brkSpont');
    out.push(`| ${k} | ${o} | ${(ps.length / nY).toFixed(2)} | ${mean(ps.map(p => p.entry)).toFixed(1)} | ${mean(ps.map(p => p.score - p.entry)).toFixed(1)} | ${reg.toFixed(1)} | ${brk.toFixed(1)} | ${c('campBreak').toFixed(1)} |`);
  }
}
out.push('\n## 6. 年ごとの S 人数（平均）');
out.push('| 格/視察/案 | ' + [1,2,3,4,5,6,7,8,9,10].join(' | ') + ' |'); out.push('|' + '---|'.repeat(11));
for (const k of keys) out.push(`| ${k} | ${[1,2,3,4,5,6,7,8,9,10].map(y => mean(cells[k].map(r => r.yearsOut.find(z => z.year === y)?.sCount ?? 0)).toFixed(1)).join(' | ')} |`);
console.log(out.join('\n'));
