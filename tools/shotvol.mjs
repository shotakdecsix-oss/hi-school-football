// シュート・走行・パスの量を、能力の組み合わせごとに同じ種で並べる（読み取り・測定のみ。B132・B184）。
//   node tools/shotvol.mjs N seed A:B[,A:B…]   A・B は両チームの基準能力（試合ごとに A を home/away で入れ替える）
//   環境変数 LVB_ROOT=比べるエンジンの場所（既定はこのリポジトリ）・J=並列数（既定 2）
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';
import { resolve, sep } from 'node:path';
const KEYS = ['shots', 'goals', 'xg', 'pas', 'pasOk', 'air', 'cross', 'nspr', 'dist', 'tkl', 'int'];
const BINS = [6, 11, 16.5, 22, 28, 99];
if (isMainThread) {
  const [n, seed] = process.argv.slice(2, 4).map(Number), pairs = (process.argv[4] || '10:10').split(',').map((s) => s.split(':').map(Number));
  const J = +(process.env.J || 2);
  for (const [A, B] of pairs) {
    const parts = await Promise.all(Array.from({ length: J }, (_, w) => new Promise((res, rej) => { const k = new Worker(new URL(import.meta.url), { workerData: { n, seed, A, B, w, J } }); k.once('message', res); k.once('error', rej); })));
    const R = parts.flat(), G = R.length, mean = (f) => R.reduce((x, r) => x + f(r), 0) / G;
    const side = (s) => {
      const sh = R.map((r) => r.t[s].shots).sort((a, b) => a - b), m = (k) => mean((r) => r.t[s][k]);
      return { シュート: +m('shots').toFixed(1), p95: sh[Math.floor(0.95 * (G - 1))], 最大: sh[G - 1], '20超%': +(100 * sh.filter((v) => v > 20).length / G).toFixed(0), 得点: +m('goals').toFixed(2), xG: +m('xg').toFixed(2), パス: Math.round(m('pas')), 成功: +(100 * m('pasOk') / m('pas')).toFixed(1), チームkm: +(m('dist') / 1000).toFixed(1), 空中戦: +m('air').toFixed(1), クロス: +m('cross').toFixed(1), スプリント: Math.round(m('nspr')), 奪取: Math.round(m('int')) };
    };
    const gt = mean((r) => r.t[0].goals + r.t[1].goals), se = Math.sqrt(R.reduce((x, r) => x + (r.t[0].goals + r.t[1].goals - gt) ** 2, 0) / (G - 1) / G);
    const pts = mean((r) => (r.t[0].goals > r.t[1].goals ? 1 : r.t[0].goals === r.t[1].goals ? 1 / 3 : 0));
    const bins = BINS.map((_, b) => +(mean((r) => r.d[b]) / 2).toFixed(2));
    const out = { pair: A + ':' + B, n: G, seed, 最高時速: +mean((r) => r.kmh).toFixed(1), 得点計: +gt.toFixed(3), 誤差: +se.toFixed(3), A勝点率: +(100 * pts).toFixed(1), A: side(0), 距離帯: bins.join('/') };
    if (A !== B) out.B = side(1);
    else { const b = side(1), a = out.A; for (const k of Object.keys(a)) a[k] = k === '最大' || k === 'p95' ? Math.max(a[k], b[k]) : +((a[k] + b[k]) / 2).toFixed(2); }
    console.log(JSON.stringify(out));
  }
} else {
  const root = process.env.LVB_ROOT ? pathToFileURL(resolve(process.env.LVB_ROOT) + sep).href : new URL('../', import.meta.url).href;
  const { createMatch, stepMatch } = await import(root + 'engine/match.js'), { sampleInput } = await import(root + 'engine/sample.js');
  const S = await import(root + 'engine/stats.js'), { EV, HL } = await import(root + 'engine/consts.js');
  const { n, seed, A, B, w, J } = workerData, out = [];
  for (let j = w; j < n; j += J) {
    const h = j & 1; // A の側（0=home・1=away）
    const m = createMatch(sampleInput(seed + j, { abilHome: h ? B : A, abilAway: h ? A : B })); S.enableStats(m);
    let v2 = 0; // 試合で出た最高速度（時速）
    while (stepMatch(m)) for (let i = 0; i < 22; i++) { const v = m.vx[i] * m.vx[i] + m.vy[i] * m.vy[i]; if (v > v2) v2 = v; }
    const t = [0, 1].map(() => Object.fromEntries(KEYS.map((k) => [k, 0])));
    const st = S.getStats(m);
    for (let s = 0; s < 2; s++) {
      const a = st.teams[s].stats, d = t[s ^ h];
      d.shots = a.shots; d.goals = a.goals; d.xg = a.xg; d.pas = a.passes; d.pasOk = a.passOk; d.tkl = a.tkl; d.int = a.int;
      for (const k of ['air', 'cross', 'nspr', 'dist']) d[k] = a[k] || 0;
    }
    const dd = BINS.map(() => 0);
    for (const e of m.log) if (e[1] === EV.SHOT && e[7] !== 2) { const x = e[5], y = e[6], d = Math.hypot(HL - Math.abs(x), y); dd[BINS.findIndex((b) => d <= b)]++; }
    out.push({ t, d: dd, kmh: Math.sqrt(v2) * 3.6 });
  }
  parentPort.postMessage(out);
}
