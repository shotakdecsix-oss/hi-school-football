// 自由なフォーメーション（段1）の測定。  node tools/shapecmp.js N A B [seed0=100000]
//   A・B は 'hand:<陣形>'（名前で渡す＝手書きの表）・'auto:<陣形>'（同じ位置・自動の表）・tools/shapeset.js の名前（その配置。formation は 4-4-2）。
//   全能力 10（calib.js と同じ。FLAT=0 で sampleInput の能力のまま）・league・種ごとに A と B の先攻/後攻（チーム0/1）を入れ替える。A から見た勝ち点率・得点・シュート・80分換算の合計得点・例外の数を出す。
//   環境変数 ROLES（'5=WG,8=SMF'・front・back）: A の配置だけに役割を付ける（B2′。例 ROLES=1=SMF node tools/shapecmp.js 96 2back 2back で、役割あり 対 なし）。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
if (isMainThread) {
  const N = +process.argv[2], A = process.argv[3], B = process.argv[4], s0 = +(process.argv[5] || 100000);
  const res = []; let next = 0, alive = 2;
  const ws = [0, 1].map(() => new Worker(new URL(import.meta.url), { workerData: { A, B } }));
  for (const w of ws) { const give = () => { if (next < N) w.postMessage(s0 + next++); else { w.terminate(); if (--alive === 0) done(); } }; w.on('message', (r) => { res.push(r); give(); }); give(); }
  function done() {
    const ok = res.filter((r) => !r.err), n = ok.length, sum = (f) => ok.reduce((a, r) => a + f(r), 0), sq = (f) => ok.reduce((a, r) => a + f(r) * f(r), 0);
    const W = ok.filter((r) => r.g[0] > r.g[1]).length, D = ok.filter((r) => r.g[0] === r.g[1]).length;
    const pts = (r) => (r.g[0] > r.g[1] ? 1 : r.g[0] === r.g[1] ? 1 / 3 : 0), pm = sum(pts) / n, pse = Math.sqrt(Math.max(0, sq(pts) / n - pm * pm) / n);
    const se = (f) => { const m = sum(f) / n; return Math.sqrt(Math.max(0, sq(f) / n - m * m) / n); };
    const tot = (r) => (r.g[0] + r.g[1]) * 80 / r.min;
    console.log(`${A} 対 ${B} n=${n} 例外${res.length - n}  ${A}: 勝${W} 分${D} 負${n - W - D} 勝ち点率 ${(100 * pm).toFixed(1)}%(±${(100 * pse).toFixed(1)})  得点 ${(sum((r) => r.g[0]) / n).toFixed(2)}-${(sum((r) => r.g[1]) / n).toFixed(2)}(差の標準誤差 ${se((r) => r.g[0] - r.g[1]).toFixed(2)})  シュート ${(sum((r) => r.s[0]) / n).toFixed(1)}-${(sum((r) => r.s[1]) / n).toFixed(1)}(±${se((r) => r.s[0] - r.s[1]).toFixed(1)})  合計得点 80分換算 ${(sum(tot) / n).toFixed(2)}(±${se(tot).toFixed(2)})`);
    for (const r of res) if (r.err) console.log('例外 種', r.seed, r.err);
  }
} else {
  const R = new URL('../', import.meta.url).href;
  const { createMatch, run } = await import(R + 'engine/match.js');
  const { sampleInput } = await import(R + 'engine/sample.js');
  const { RULES } = await import(R + 'data/rules.js');
  const { EV, I, TICK_HZ } = await import(R + 'engine/consts.js');
  const { applyShape, applyRoles } = await import(R + 'tools/shapeset.js');
  const { A, B } = workerData;
  const form = (x) => (x.includes(':') ? x.split(':')[1] : '4-4-2');
  const spec = (x) => (x.startsWith('hand:') ? null : x);
  parentPort.on('message', async (seed) => {
    try {
      const sw = seed & 1, X = sw ? B : A, Y = sw ? A : B;
      const inp = sampleInput(seed, { home: form(X), away: form(Y), rules: { ...RULES.league } });
      if (process.env.FLAT !== '0') for (const t of inp.teams) for (const p of [...t.players, ...t.bench]) p.ab = Array.from({ length: 32 }, () => 10);
      applyShape(inp.teams[0], spec(X)); applyShape(inp.teams[1], spec(Y));
      if (process.env.ROLES) applyRoles(inp.teams[sw], process.env.ROLES); // A の側だけ
      const m = createMatch(inp); run(m);
      const g = [0, 0]; for (const e of m.log) if (e[1] === EV.GOAL) g[e[2]]++;
      const s = [m.N[I.SHOTS], m.N[I.SHOTS + 1]];
      parentPort.postMessage({ seed, g: sw ? [g[1], g[0]] : g, s: sw ? [s[1], s[0]] : s, min: m.t / TICK_HZ / 60 });
    } catch (e) { parentPort.postMessage({ seed, err: String(e && e.message || e) }); }
  });
}
