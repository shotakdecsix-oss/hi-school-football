// 特性・個人指示の効きの確認（v38）。能力は両チーム同じ（全能力10・4-4-2・league）。チーム0 の外野手10人 全員に設定を足し、チーム1 は従来のまま。
//   node tools/trait.js N 設定 [seed0]    設定: imp:1（試合の重さ）／ trait:long_shot ／ instr:shoot=1 ／ instr:stay=-1 ／ （複数は + でつなぐ: trait:one_touch+instr:shoot=0.5）
//   出力（チーム0 対 チーム1）: 勝ち点率・得点・シュート（うち 20m 超）・パス本数と成功率・ワンタッチ・攻撃中の最前線までの平均 x ・走る役の割合
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
if (isMainThread) {
  const N = +process.argv[2], spec = process.argv[3] || '', s0 = +(process.argv[4] || 7000);
  const res = []; let next = 0, alive = 2;
  const ws = [0, 1].map(() => new Worker(new URL(import.meta.url), { workerData: { spec } }));
  for (const w of ws) { const give = () => { if (next < N) w.postMessage(s0 + next++); else { w.terminate(); if (--alive === 0) done(); } }; w.on('message', (r) => { res.push(r); give(); }); give(); }
  function done() {
    const n = res.length, sum = (q) => res.reduce((a, r) => a + r[q], 0), f = (q, d = 1) => (sum(q) / n).toFixed(d);
    const W = res.filter((r) => r[0] > r[1]).length, D = res.filter((r) => r[0] === r[1]).length, L = n - W - D;
    const sd = Math.sqrt(res.reduce((a, r) => a + (r[0] - r[1] - (sum(0) - sum(1)) / n) ** 2, 0) / (n - 1)) / Math.sqrt(n);
    console.log(spec + ' n=' + n + '  勝' + W + ' 分' + D + ' 負' + L + ' 勝ち点率 ' + (100 * (3 * W + D) / (3 * n)).toFixed(1) + '%  得点 ' + f(0, 2) + '-' + f(1, 2) + '(差の誤差 ' + sd.toFixed(2) + ')  シュート ' + f(2) + '-' + f(3) + ' (20m超 ' + f(4) + '-' + f(5) + ')  パス ' + f(6, 0) + '-' + f(7, 0) + ' 成功 ' + (100 * sum(8) / sum(6)).toFixed(1) + '-' + (100 * sum(9) / sum(7)).toFixed(1) + '%  ワンタッチ ' + f(10) + '-' + f(11) + '  攻撃中の前線x ' + f(12) + '-' + f(13) + '  走る役 ' + (100 * sum(14) / n / 1).toFixed(2) + '-' + (100 * sum(15) / n).toFixed(2) + '%  スロー ' + f(16) + '-' + f(17));
  }
} else {
  const { createMatch, stepMatch } = await import(new URL('../engine/match.js', import.meta.url).href);
  const { sampleInput } = await import(new URL('../engine/sample.js', import.meta.url).href);
  const { RULES } = await import(new URL('../data/rules.js', import.meta.url).href);
  const { EV, I, ST, ST_N, ACT, HL, F_B, dirOf } = await import(new URL('../engine/consts.js', import.meta.url).href);
  const { spec } = workerData;
  parentPort.on('message', (seed) => {
    const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, rules: { ...RULES.league } });
    for (const k of [0, 1]) for (const p of [...inp.teams[k].players, ...inp.teams[k].bench]) p.ab = Array.from({ length: 32 }, () => 10);
    const T = inp.teams[0];
    for (const part of spec.split('+').filter(Boolean)) {
      const [kind, val] = part.split(':');
      if (kind === 'imp') { inp.importance = +val; continue; } // 試合の重さ（両チーム共通。気質の特性用。例 imp:1+trait:big_stage）
      for (const arr of [T.players.slice(1), T.bench.slice(1)]) for (const [pi, p] of arr.entries()) {
        if (kind === 'trait') p.traits = [...(p.traits || []), val];
        else if (kind === 'instr') { let [key, v] = val.split('='); if (key.includes('@')) { const [kk, sl] = key.split('@'); if (pi + 1 !== +sl) continue; key = kk; } p.instr = { ...(p.instr || {}), [key]: v === 'same' ? pi + 1 : +v }; }
      }
    }
    const m = createMatch(inp); const { N } = m;
    const sy = [0, 0], sn = [0, 0], far = [0, 0], fx = [0, 0], fn = [0, 0], run = [0, 0]; let prev = [0, 0], ticks = 0;
    while (stepMatch(m)) {
      for (let k = 0; k < 2; k++) {
        const c = N[I.SHOTS + k];
        if (c > prev[k]) { const d = HL - Math.abs(m.F[F_B]); if (d > 20) far[k] += c - prev[k]; sy[k] += Math.abs(m.F[F_B + 1]); sn[k]++; prev[k] = c; }
        if (N[I.OWN] >= 0 && m.team[N[I.OWN]] === k) { // 攻撃中: 外野手の最前線までの平均（攻める向きの x）と走る役の数
          const dir = dirOf(N, k); let mx = -1e9; for (let s = 1; s < 11; s++) { const x = m.px[k * 11 + s] * dir; if (x > mx) mx = x; if (m.act[k * 11 + s] === ACT.RUN) run[k]++; }
          fx[k] += mx; fn[k]++;
        }
      }
      ticks++;
    }
    const gl = [0, 0]; for (const e of m.log) if (e[1] === EV.GOAL) gl[e[2]]++;
    const st = (k, q) => N[I.ST + k * ST_N + q];
    parentPort.postMessage([gl[0], gl[1], N[I.SHOTS], N[I.SHOTS + 1], far[0], far[1], st(0, ST.PASS), st(1, ST.PASS), st(0, ST.PASSOK), st(1, ST.PASSOK), st(0, ST.OT), st(1, ST.OT), fn[0] ? fx[0] / fn[0] : 0, fn[1] ? fx[1] / fn[1] : 0, run[0] / ticks, run[1] / ticks, st(0, ST.THROW), st(1, ST.THROW), sn[0] ? sy[0] / sn[0] : 0, sn[1] ? sy[1] / sn[1] : 0]);
  });
}
