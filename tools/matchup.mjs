// 戦術の相性の測定。node tools/matchup.mjs 件数 自分 相手 [力=10] [種の開始=1] [上書きJSON]
//   自分・相手: data/tacticStyles.js の id か、指示の JSON。種ごとにホーム/アウェイを入れ替えて 2×件数 試合。
//   上書きJSON: {"base":{"counter":1},"pair":{"counter>direct":2},"tac":{"counter":{...}},"mu":{"touch":0.3}}（mu は自分のつまみを直接指定。効き量の測定用）
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { I } from '../engine/consts.js';
import { TACTIC_STYLES } from '../data/tacticStyles.js';
import { MU_BASE, MU_PAIR } from '../engine/matchup.js';
import { fatigue } from '../engine/stamina.js';

const [N = '100', A = 'direct', B = 'balance', AB = '10', S0 = '1', OV = '{}'] = isMainThread ? process.argv.slice(2) : workerData;
const ov = JSON.parse(OV), P = Object.fromEntries(TACTIC_STYLES.map((s) => [s.id, s.tac]));
Object.assign(P, ov.tac || {});
Object.assign(MU_BASE.x, ov.base || {});
for (const p of MU_PAIR) { const v = (ov.pair || {})[p[0] + '>' + p[1]]; if (v !== undefined) p[2] = v; }
const tacOf = (s) => (s[0] === '{' ? JSON.parse(s) : P[s]);
function run({ seed, side }) {
  const o = { home: '4-4-2', away: '4-4-2', abilHome: +AB, abilAway: +AB };
  o[side ? 'awayTac' : 'homeTac'] = tacOf(A); o[side ? 'homeTac' : 'awayTac'] = tacOf(B);
  const m = createMatch(sampleInput(seed, o));
  if (ov.mu) { Object.assign(m.mu[side], ov.mu); for (let i = 0; i < 22; i++) fatigue(m, i); }
  while (stepMatch(m));
  const a = side, b = 1 - side;
  return [m.N[I.SCORE + a], m.N[I.SCORE + b], m.N[I.SHOTS + a], m.N[I.SHOTS + b]];
}
if (!isMainThread) parentPort.on('message', (j) => parentPort.postMessage(run(j)));
else {
  const jobs = [];
  for (let s = +S0; s < +S0 + +N; s++) for (const side of [0, 1]) jobs.push({ seed: s, side });
  const r = []; let i = 0;
  const W = +process.env.WORKERS || os.cpus().length;
  for (let k = 0; k < W; k++) {
    const w = new Worker(new URL(import.meta.url), { workerData: [N, A, B, AB, S0, OV] });
    const next = () => { if (i < jobs.length) w.postMessage(jobs[i++]); else w.terminate(); };
    w.on('message', (x) => {
      r.push(x); next();
      if (r.length < jobs.length) return;
      const n = r.length, f = (q) => (r.reduce((s, v) => s + v[q], 0) / n).toFixed(2), pt = (v) => (v[0] > v[1] ? 1 : v[0] === v[1] ? 0.5 : 0);
      console.log(`${A} 対 ${B}  n=${n} 勝点率 ${(100 * r.reduce((s, v) => s + pt(v), 0) / n).toFixed(1)} 得 ${f(0)} 失 ${f(1)} S ${f(2)} 被S ${f(3)}`);
    });
    next();
  }
}
