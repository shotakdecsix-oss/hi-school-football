// ポスト・バー（v55 B8）の測定。node tools/post.js [試合数=48] [種の開始=1]
// 同じ種・同じ入力で post:2（従来の動きのまま、枠に当たる数だけ数える）と post:1（跳ね返る）を回し、
// 当たった数・当たった直後（2秒後）のボールの向き・直後 5秒の得点・1試合の得点とシュートを比べる。標準どうし（両チーム同じ能力）。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';

if (isMainThread) {
  const n = +(process.argv[2] || 48), s0 = +(process.argv[3] || 1);
  const modes = [2, 1], res = {};
  for (const mode of modes) {
    const nw = Math.min(os.cpus().length, 4), jobs = Array.from({ length: n }, (_, i) => s0 + i), parts = Array.from({ length: nw }, () => []);
    jobs.forEach((s, i) => parts[i % nw].push(s));
    const outs = await Promise.all(parts.map((seeds) => new Promise((ok, ng) => { const w = new Worker(new URL(import.meta.url), { workerData: { seeds, mode } }); w.on('message', ok); w.on('error', ng); })));
    const A = { n, goals: 0, shots: 0, post: 0, bar: 0, backIn: 0, goalAfter: 0, outAfter: 0, hitGoal: 0, hitOut: 0 };
    A.g = []; for (const o of outs) { for (const k of Object.keys(o)) if (k !== 'g') A[k] = (A[k] || 0) + o[k]; A.g.push(...o.g); }
    A.g.sort((a, b) => a[0] - b[0]);
    res[mode] = A;
  }
  const f = (v, d = 2) => (v / n).toFixed(d);
  { const d = res[1].g.map((x, i) => x[1] - res[2].g[i][1]), mu = d.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(d.reduce((a, b) => a + (b - mu) ** 2, 0) / (n - 1)); console.log(`得点の差（跳ね返る − 従来、同じ種の組）: 1試合 ${mu.toFixed(2)} ± ${(sd / Math.sqrt(n)).toFixed(2)}（標準誤差）。80分規定`); }
  for (const mode of modes) {
    const A = res[mode], hits = A.post + A.bar;
    console.log(`post:${mode} ${mode === 2 ? '(従来の動き・数えるだけ)' : '(跳ね返る)'}  1試合: 得点 ${f(A.goals)}・シュート ${f(A.shots)}・ポスト ${f(A.post)}・バー ${f(A.bar)}  当たり計 ${hits}`
      + `／当たりの直後5秒に得点 ${hits ? (100 * A.goalAfter / hits).toFixed(1) : 0}%・2秒後にフィールド内で枠から遠ざかる ${hits ? (100 * A.backIn / hits).toFixed(1) : 0}%・5秒以内に場外 ${hits ? (100 * A.outAfter / hits).toFixed(1) : 0}%`);
  }
} else {
  const { createMatch, stepMatch } = await import(new URL('../engine/match.js', import.meta.url).href);
  const { sampleInput } = await import(new URL('../engine/sample.js', import.meta.url).href);
  const { RULES } = await import(new URL('../data/rules.js', import.meta.url).href);
  const { EV, F_B, I } = await import(new URL('../engine/consts.js', import.meta.url).href);
  const { seeds, mode } = workerData;
  const o = { g: [], goals: 0, shots: 0, post: 0, bar: 0, backIn: 0, goalAfter: 0, outAfter: 0 };
  for (const seed of seeds) {
    const inp = sampleInput(seed, { rules: RULES.sensyuken }); inp.post = mode;
    const m = createMatch(inp), hitsT = [], chk = [];
    let prev = 0;
    while (stepMatch(m)) {
      const h = m.bh[0] + m.bh[1];
      if (h !== prev) { prev = h; hitsT.push(m.t); chk.push({ t: m.t, gx: m.F[F_B] > 0 ? 1 : -1, back: null }); }
      for (const c of chk) if (c.back === null && m.t >= c.t + 40) c.back = Math.abs(m.F[F_B]) < 52.5 && Math.abs(m.F[F_B]) < 52.5 - 3 ? 1 : 0; // 2秒後に、ゴールラインから3m以上離れたフィールド内
    }
    o.post += m.bh[0]; o.bar += m.bh[1]; o.g.push([seed, m.log.filter((e) => e[1] === EV.GOAL).length]);
    for (const e of m.log) { if (e[1] === EV.GOAL) o.goals++; if (e[1] === EV.SHOT) o.shots++; }
    for (const c of chk) {
      if (c.back) o.backIn++;
      if (m.log.some((e) => e[1] === EV.GOAL && e[0] > c.t && e[0] <= c.t + 100)) o.goalAfter++;
      else if (m.log.some((e) => (e[1] === EV.OUT || e[1] === EV.MISS) && e[0] > c.t && e[0] <= c.t + 100)) o.outAfter++;
    }
  }
  parentPort.postMessage(o);
}
