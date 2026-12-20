// 県大会（総体県予選・選手権県予選）の到達割合と、同じ水準どうしの勝率（月別）。
// 使い方: node tools/stagesum.mjs 出力ディレクトリ   （growthbalance の engine 変種の結果）
import fs from 'node:fs';
const dir = process.argv[2];
for (const lv of ['standard', 'strong', 'weak']) {
  const files = fs.readdirSync(dir).filter(x => x.startsWith(lv) && x.endsWith('.json')), L = [];
  let years = 0; const c = { sf: 0, final: 0, champ: 0, nat: 0 }, seeds = files.length;
  for (const f of files) {
    const r = JSON.parse(fs.readFileSync(`${dir}/${f}`)); L.push(...r.matchLog);
    for (const y of r.yearsOut) {
      years++;
      let best = -99, champ = false;
      for (const code of ['interhigh', 'championship']) { const st = y.stage?.[code]; if (!st) continue; const [k, R] = st; best = Math.max(best, k - (R - 1)); if (y.cupWins?.[code]?.[2]) champ = true; }
      // best: 0=決勝まで進んだ（決勝の試合がある）, -1=準決勝で敗退, 負が大きいほど早い
      if (best >= -1) c.sf++; if (best >= 0) c.final++; if (champ) c.champ++; if (y.cupWins?.national) c.nat++;
    }
  }
  const pc = n => (100 * n / years).toFixed(0) + `%(${n}/${years})`;
  const wr = ms => { const a = L.filter(m => m.lv === lv && ms.includes(m.month)); return a.length ? (100 * a.reduce((s, m) => s + m.w, 0) / a.length).toFixed(0) + `%(${a.length})` : '-'; };
  console.log(`${lv}（${seeds}種）県大会 準決勝以上 ${pc(c.sf)}／決勝以上 ${pc(c.final)}／県優勝 ${pc(c.champ)}／全国出場 ${pc(c.nat)}`);
  console.log(`   同水準との勝率 4-6月 ${wr([4, 5, 6])} 7-9月 ${wr([7, 8, 9])} 10-12月 ${wr([10, 11, 12])} 全体 ${wr([1,2,3,4,5,6,7,8,9,10,11,12])}`);
}
