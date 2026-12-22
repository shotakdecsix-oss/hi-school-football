// 水準ごとの試合の量（得点・シュート・パス・走行距離・空中戦・速さ）を同じ種で並べる（読み取り・測定のみ）。
//   node tools/lvstats.mjs N seed G[,G…]   環境変数 LVB_ROOT=比べるエンジンの場所（既定はこのリポジトリ）
// 走行距離は「フル出場の外野手」の平均（90分相当に換算した値も出す）。最高速度は全試合の外野手の最大（瞬間値）。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';
import { resolve, sep } from 'node:path';
const KEYS = ['shots', 'sot', 'goals', 'xg', 'pas', 'pasOk', 'air', 'cross', 'tkl', 'int', 'clr', 'hsr', 'spr', 'nspr', 'dist', 'fouls', 'corners'];
if (isMainThread) {
  const [n, seed] = process.argv.slice(2, 4).map(Number), levels = (process.argv[4] || '10').split(',').map(Number);
  for (const level of levels) {
    const parts = await Promise.all([0, 1].map((w) => new Promise((res, rej) => { const k = new Worker(new URL(import.meta.url), { workerData: { n, seed, level, w } }); k.once('message', res); k.once('error', rej); })));
    const a = parts.flat(), G = a.length, s = (k) => a.reduce((x, r) => x + r[k], 0), per = (k, d = 1) => +(s(k) / G / 2).toFixed(d);
    const g = a.map((r) => r.goals), mg = s('goals') / G, se = Math.sqrt(g.reduce((x, v) => x + (v - mg) ** 2, 0) / (G - 1) / G);
    const pd = s('full') / s('fullN') / 1000, mn = s('min') / G;
    console.log(JSON.stringify({ G: level, n, seed, 得点計: +mg.toFixed(3), 誤差: +se.toFixed(3), シュート: per('shots', 2), 決定率: +(100 * s('goals') / s('shots')).toFixed(1), パス: per('pas', 0), 成功: +(100 * s('pasOk') / s('pas')).toFixed(2), 空中戦計: per('air'), クロス: per('cross'), タックル: per('tkl'), 奪取: per('int'), 選手km: +pd.toFixed(2), 選手km90分: +(pd * 90 / mn).toFixed(2), チームkm: +(s('dist') / G / 2000).toFixed(1), 高速走km: +(s('hsr') / G / 2000).toFixed(1), スプリント回: per('nspr', 0), 分: +mn.toFixed(1), 最高: +Math.max(...a.map((r) => r.top)).toFixed(2) }));
  }
} else {
  const root = process.env.LVB_ROOT ? pathToFileURL(resolve(process.env.LVB_ROOT) + sep).href : new URL('../', import.meta.url).href;
  const { createMatch, run } = await import(root + 'engine/match.js'), { sampleInput } = await import(root + 'engine/sample.js'), { enableStats, getStats } = await import(root + 'engine/stats.js');
  const { I } = await import(root + 'engine/consts.js');
  const { n, seed, level, w } = workerData, out = [];
  for (let j = w; j < n; j += 2) {
    const m = createMatch(sampleInput(seed + j, { abilHome: level, abilAway: level })); enableStats(m); run(m);
    const r = Object.fromEntries([...KEYS, 'full', 'fullN', 'top', 'min'].map((k) => [k, 0])); r.min = m.t / 1200;
    const { tot, n: cnt, off, c } = m.stats, S = await import(root + 'engine/stats.js'), K = S.STAT_KEYS, NK = K.length, ix = (k) => K.indexOf(k);
    for (let p = 0; p < tot; p++) {
      for (const k of KEYS) r[k] += c[p * NK + ix(k)];
      const gk = p === off[0] || p === off[1];
      if (gk) continue;
      r.top = Math.max(r.top, c[p * NK + ix('top')]);
      if (c[p * NK + ix('tick')] > 0.98 * m.t) { r.full += c[p * NK + ix('dist')]; r.fullN++; }
    }
    r.goals = m.N[I.SCORE] + m.N[I.SCORE + 1]; // オウンゴールも含む得点（levelB.mjs と同じ）
    out.push(r);
  }
  parentPort.postMessage(out);
}
