// 戦術浸透・連携の効きの確認（v38）。能力は両チーム同じ（全能力10・4-4-2・league）。チーム0 だけに入力を足し、チーム1 は従来のまま。
//   node tools/fam.js N 種類 値 [seed0]    種類: fam＝チーム0の全員の浸透度を 値(0〜1) に／link＝チーム0の全ペアの連携を 値(-1〜+1) に
//   （全員が 1・連携 0 は従来と同じ。同じ seed の対戦なので、差は入力の効きだけ。）出力: 勝ち点率（チーム0）・得点・パス成功率・保持率
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
if (isMainThread) {
  const N = +process.argv[2], kind = process.argv[3], val = +process.argv[4], s0 = +(process.argv[5] || 7000);
  const res = []; let next = 0, alive = 2;
  const ws = [0, 1].map(() => new Worker(new URL(import.meta.url), { workerData: { kind, val } }));
  for (const w of ws) { const give = () => { if (next < N) w.postMessage(s0 + next++); else { w.terminate(); if (--alive === 0) done(); } }; w.on('message', (r) => { res.push(r); give(); }); give(); }
  function done() {
    const n = res.length, sum = (q) => res.reduce((a, r) => a + r[q], 0);
    const W = res.filter((r) => r[0] > r[1]).length, D = res.filter((r) => r[0] === r[1]).length, L = n - W - D;
    const sd = Math.sqrt(res.reduce((a, r) => a + (r[0] - r[1] - (sum(0) - sum(1)) / n) ** 2, 0) / (n - 1)) / Math.sqrt(n);
    console.log(kind + '=' + val + ' n=' + n + '  勝' + W + ' 分' + D + ' 負' + L + '  勝ち点率 ' + (100 * (3 * W + D) / (3 * n)).toFixed(1) + '%  得点 ' + (sum(0) / n).toFixed(2) + '-' + (sum(1) / n).toFixed(2) + ' (差の標準誤差 ' + sd.toFixed(2) + ')  パス成功率 ' + (100 * sum(2) / sum(3)).toFixed(1) + '-' + (100 * sum(4) / sum(5)).toFixed(1) + '%  シュート ' + (sum(6) / n).toFixed(1) + '-' + (sum(7) / n).toFixed(1));
  }
} else {
  const { createMatch, run } = await import(new URL('../engine/match.js', import.meta.url).href);
  const { sampleInput } = await import(new URL('../engine/sample.js', import.meta.url).href);
  const { RULES } = await import(new URL('../data/rules.js', import.meta.url).href);
  const { EV, I, ST, ST_N } = await import(new URL('../engine/consts.js', import.meta.url).href);
  const { kind, val } = workerData;
  parentPort.on('message', (seed) => {
    const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, rules: { ...RULES.league } });
    for (const k of [0, 1]) for (const p of [...inp.teams[k].players, ...inp.teams[k].bench]) p.ab = Array.from({ length: 32 }, () => 10);
    const T = inp.teams[0];
    if (kind === 'fam') for (const p of [...T.players, ...T.bench]) p.fam = val;
    if (kind === 'link') { const ids = T.players.map((p) => p.id); T.link = []; for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) T.link.push([ids[a], ids[b], val]); }
    const m = createMatch(inp); run(m);
    const gl = [0, 0]; for (const e of m.log) if (e[1] === EV.GOAL) gl[e[2]]++;
    const st = (k, q) => m.N[I.ST + k * ST_N + q];
    parentPort.postMessage([gl[0], gl[1], st(0, ST.PASSOK), st(0, ST.PASS), st(1, ST.PASSOK), st(1, ST.PASS), m.N[I.SHOTS], m.N[I.SHOTS + 1]]);
  });
}
