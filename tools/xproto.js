// 試作の測定。node tools/xproto.js 試合数 能力差 'JSON' [seed0]
//   JSON = xproto（team は自動: seed の偶奇で席を入れ替え、窓を持つ側の全能力を 10−能力差）。{} のみ（axis なし）なら窓なし。link:1 で窓の側の全ペア連携 +1。結果は JSON 1行
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
if (isMainThread) {
  const N = +process.argv[2], diff = +process.argv[3], spec = JSON.parse(process.argv[4]), s0 = +(process.argv[5] || 8000);
  const res = []; let next = 0, alive = 2;
  const ws = [0, 1].map(() => new Worker(new URL(import.meta.url), { workerData: { diff, spec } }));
  for (const w of ws) { const give = () => { if (next < N) w.postMessage(s0 + next++); else { w.terminate(); if (--alive === 0) done(); } }; w.on('message', (r) => { res.push(r); give(); }); give(); }
  function done() {
    res.sort((a, b) => a.seed - b.seed); const n = res.length, av = (f) => res.reduce((a, r) => a + f(r), 0) / n;
    const pts = res.map((r) => (r.g[0] > r.g[1] ? 1 : r.g[0] === r.g[1] ? 1 / 3 : 0)), p = av((r) => (r.g[0] > r.g[1] ? 1 : r.g[0] === r.g[1] ? 1 / 3 : 0));
    const se = Math.sqrt(pts.reduce((a, v) => a + (v - p) ** 2, 0) / (n - 1) / n);
    const W = res.flatMap((r) => r.win), nw = W.length || 1, wa = (f) => W.reduce((a, r) => a + f(r), 0) / nw, r1 = (v, d = 1) => +v.toFixed(d);
    console.log(JSON.stringify({ n, diff, spec, pr: r1(100 * p), se: r1(100 * se), gf: r1(av((r) => r.g[0]), 2), ga: r1(av((r) => r.g[1]), 2), sf: r1(av((r) => r.sh[0])), sa: r1(av((r) => r.sh[1])),
      share: r1(100 * av((r) => r.used / r.len), 2), nwin: r1(av((r) => r.win.length), 2), W: W.length, sec: r1(wa((x) => x.dur)), reach: r1(100 * wa((x) => (x.shot ? 1 : 0))), xg: r1(wa((x) => x.xg), 3), goal: r1(100 * wa((x) => x.goal)), adv: r1(wa((x) => x.adv)), end: r1(wa((x) => x.end)),
      why: [1, 3, 4, 5, 6, 7].map((c) => r1(100 * wa((x) => (x.why === c ? 1 : 0)))), dg: res.map((r) => (r.g[0] > r.g[1] ? 3 : r.g[0] === r.g[1] ? 1 : 0)).join('') }));
  }
} else {
  const { createMatch, run, digestMatch } = await import(new URL('../engine/match.js', import.meta.url).href);
  const { sampleInput } = await import(new URL('../engine/sample.js', import.meta.url).href);
  const { RULES } = await import(new URL('../data/rules.js', import.meta.url).href);
  const { EV, I } = await import(new URL('../engine/consts.js', import.meta.url).href);
  const { XEV, xpUsed } = await import(new URL('../engine/xproto.js', import.meta.url).href);
  const { diff, spec } = workerData;
  parentPort.on('message', (seed) => {
    const k = seed & 1, o = 1 - k;
    const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, rules: { ...RULES.league } });
    for (const q of [0, 1]) for (const p of [...inp.teams[q].players, ...inp.teams[q].bench]) p.ab = Array.from({ length: 32 }, () => (q === k ? 10 - diff : 10));
    const { link, ...x } = spec;
    if (link) { const T = inp.teams[k], ids = [...T.players, ...T.bench].map((p) => p.id); T.link = []; for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) T.link.push([ids[a], ids[b], link]); }
    if (x.axis) inp.xproto = { ...x, team: k };
    const m = createMatch(inp); run(m);
    const g = [0, 0], win = [];
    for (const e of m.log) if (e[1] === EV.GOAL) g[e[2] === k ? 0 : 1]++;
    for (const e of m.log) if (e[1] === XEV) {
      const [t1, , , t0, why, , adv, end] = e;
      let xg = 0, shot = 0, goal = 0;
      for (const q of m.log) { if (q[1] === EV.SHOT && q[2] === k && q[0] >= t0 && q[0] <= t1) { shot = 1; xg += q[4]; } if (q[1] === EV.GOAL && q[2] === k && q[0] >= t0 && q[0] <= t1 + (why === 1 ? 80 : 0)) goal = 1; }
      win.push({ why, dur: (t1 - t0) / 20, shot, xg, goal, adv: adv / 100, end: end / 100 });
    }
    parentPort.postMessage({ seed, g, sh: [m.N[I.SHOTS + k], m.N[I.SHOTS + o]], win, used: x.axis ? xpUsed(m) : 0, len: m.t });
  });
}
