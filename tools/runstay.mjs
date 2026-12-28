// FWの「裏へ走る」と指示「残る」の比較（v69 の確認）。node tools/runstay.mjs 件数 run|stay [種の開始=1]
//   5-3-2×縦に速い改 対 4-4-2 balance（能力一律10）。種ごとに両サイド＝試合数は2倍。stay は自分のFW2人に指示「残る」。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { I, ST, ST_N, F_STA } from '../engine/consts.js';
import { TACTIC_STYLES } from '../data/tacticStyles.js';

const P = Object.fromEntries(TACTIC_STYLES.map((s) => [s.id, s.tac]));
const BEST = { ...P.direct, width: -0.5, attack: -1, line: 0.5, pressZone: 0.5, pressPower: 1 };
function run({ V, seed, side }) {
  const a = side, b = 1 - side, o = { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10 };
  o[side ? 'away' : 'home'] = '5-3-2'; o[side ? 'awayTac' : 'homeTac'] = BEST; o[side ? 'homeTac' : 'awayTac'] = P.balance;
  const input = sampleInput(seed, o);
  if (V === 'stay') for (const s of [9, 10]) input.teams[side].players[s].instr = { stay: -1 };
  const m = createMatch(input);
  while (stepMatch(m));
  const N = m.N, g = N[I.SCORE + a], h = N[I.SCORE + b];
  return { pt: g > h ? 100 : g === h ? 50 : 0, g, ga: h, sh: N[I.SHOTS + a], osh: N[I.SHOTS + b], pass: N[I.ST + a * ST_N + ST.PASS], sta: (m.F[F_STA + a * 11 + 9] + m.F[F_STA + a * 11 + 10]) / 2 };
}
if (!isMainThread) parentPort.on('message', (j) => parentPort.postMessage(run(j)));
else {
  const [n = '10', V = 'run', s0 = '1'] = process.argv.slice(2), jobs = [], res = [];
  for (let s = +s0; s < +s0 + +n; s++) for (const side of [0, 1]) jobs.push({ V, seed: s, side });
  let i = 0;
  await new Promise((ok, ng) => {
    for (let k = 0; k < Math.min(jobs.length, os.cpus().length); k++) {
      const w = new Worker(new URL(import.meta.url), { workerData: {} }), next = () => { if (i < jobs.length) w.postMessage(jobs[i++]); else w.terminate(); };
      w.on('error', ng);
      w.on('message', (r) => { res.push(r); next(); if (res.length === jobs.length) ok(); });
      next();
    }
  });
  const f = (q) => (res.reduce((s, v) => s + v[q], 0) / res.length).toFixed(2);
  console.log(`${V} n=${res.length} 勝点率 ${f('pt')} 得 ${f('g')} 失 ${f('ga')} S ${f('sh')} 被S ${f('osh')} パス ${f('pass')} FW体力 ${f('sta')}`);
}
