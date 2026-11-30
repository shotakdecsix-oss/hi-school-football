// 認定の発生数を測る: node tools/xspotrun.js 試合数 [seed0] > out.jsonl
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { stepMatch } from '../engine/match.js';
import { I, EV, PHASE } from '../engine/consts.js';
import { STAGES, createStageMatch, createSpotter } from './xspot.js';
function run({ seed, stage }) {
  const m = createStageMatch(seed, STAGES[stage]), sp = createSpotter(0), list = [];
  while (m.N[I.PHASE] !== PHASE.END) { stepMatch(m); const s = sp.step(m); if (s) list.push(s); }
  for (const s of list) s.goal = m.log.some((e) => e[0] >= s.shot && e[0] < s.shot + 100 && e[1] === EV.GOAL && e[2] === 0) ? 1 : 0;
  return { seed, stage: STAGES[stage].id, score: [m.N[I.SCORE], m.N[I.SCORE + 1]], list };
}
if (isMainThread) {
  const N = +process.argv[2], s0 = +(process.argv[3] || 9100), jobs = [];
  for (let s = 0; s < N; s++) for (let st = 0; st < STAGES.length; st++) jobs.push({ seed: s0 + s, stage: st });
  let next = 0, alive = 2;
  for (let w = 0; w < 2; w++) { const wk = new Worker(new URL(import.meta.url)); const give = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else { wk.terminate(); if (--alive === 0) process.exit(0); } }; wk.on('message', (r) => { console.log(JSON.stringify(r)); give(); }); wk.on('error', (e) => { console.error(e); process.exit(1); }); give(); }
} else parentPort.on('message', (j) => parentPort.postMessage(run(j)));
