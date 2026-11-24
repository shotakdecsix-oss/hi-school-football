// 相手校の陣形・型の偏りの測定（追G）。能力は両チーム同じ（全能力10・league）。チーム0＝標準 4-4-2・標準の指示、チーム1＝指定の陣形と型。
//   node tools/schoolTactics.js N 陣形 [型 std|hold|direct] [seed0]   例: node tools/schoolTactics.js 40 3-4-3 std
//   出力: チーム1（指定側）の勝ち点率・得点。標準に近い陣形は 48〜55%（エンジン担当の過去の測定）。極端に外れる陣形は sim/schoolTactics.js の FORMATION_EXCLUDE へ。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
if (isMainThread) {
  const N = +process.argv[2], fm = process.argv[3] || '4-4-2', style = process.argv[4] || 'std', s0 = +(process.argv[5] || 9000);
  const res = []; let next = 0, alive = 3;
  const ws = [0, 1, 2].map(() => new Worker(new URL(import.meta.url), { workerData: { fm, style } }));
  for (const w of ws) { const give = () => { if (next < N) w.postMessage(s0 + next++); else { w.terminate(); if (--alive === 0) done(); } }; w.on('message', (r) => { res.push(r); give(); }); give(); }
  function done() {
    const n = res.length, W = res.filter((r) => r[1] > r[0]).length, D = res.filter((r) => r[0] === r[1]).length, L = n - W - D;
    const g0 = res.reduce((a, r) => a + r[0], 0) / n, g1 = res.reduce((a, r) => a + r[1], 0) / n;
    const pts = res.map((r) => (r[1] > r[0] ? 1 : r[1] === r[0] ? 1 / 3 : 0)), mean = pts.reduce((a, b) => a + b, 0) / n, se = Math.sqrt(pts.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) / n);
    console.log(`${fm} ${style} n=${n} 勝${W} 分${D} 負${L} 勝ち点率 ${(100 * mean).toFixed(1)}%（±${(100 * se).toFixed(1)}） 得点 ${g1.toFixed(2)}-${g0.toFixed(2)}`);
  }
} else {
  const { createMatch, stepMatch } = await import(new URL('../engine/match.js', import.meta.url).href);
  const { sampleInput } = await import(new URL('../engine/sample.js', import.meta.url).href);
  const { RULES } = await import(new URL('../data/rules.js', import.meta.url).href);
  const { EV } = await import(new URL('../engine/consts.js', import.meta.url).href);
  const { STYLES } = await import(new URL('../data/styles.js', import.meta.url).href);
  const { fm, style } = workerData;
  parentPort.on('message', (seed) => {
    const inp = sampleInput(seed, { home: '4-4-2', away: fm, abilHome: 10, abilAway: 10, rules: { ...RULES.league } });
    for (const k of [0, 1]) for (const p of [...inp.teams[k].players, ...inp.teams[k].bench]) p.ab = Array.from({ length: 32 }, () => 10);
    inp.teams[1].tactics = { ...STYLES[style].tac };
    const m = createMatch(inp); while (stepMatch(m)) {}
    const gl = [0, 0]; for (const e of m.log) if (e[1] === EV.GOAL) gl[e[2]]++;
    parentPort.postMessage(gl);
  });
}
