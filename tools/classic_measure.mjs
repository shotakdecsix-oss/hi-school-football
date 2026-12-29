// 名チームの測定（measure ブランチ専用。PR には入れない）。 node tools/classic_measure.mjs id,id 4-4-2,4-3-3 [試合数=96] [種の開始=100001]
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import os from 'node:os';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { I, ENGINE_VERSION } from '../engine/consts.js';
import { CLASSIC_TEAM_TACTICS, CLASSIC_TEAM_NAMES } from '../data/classicTeams.js';
import { shapeNearest } from '../sim/friendly.js';

function run({ id, opp, seed, side }) {
  const e = CLASSIC_TEAM_TACTICS.find((x) => x.id === id);
  const f = e.shape ? shapeNearest(e.shape).name : e.formation;
  const o = { home: side ? opp : f, away: side ? f : opp };
  o[side ? 'awayTac' : 'homeTac'] = e.tactics;
  const input = sampleInput(seed, o), T = input.teams[side];
  T.zones = structuredClone(e.zones);
  if (e.shape) T.shape = structuredClone(e.shape);
  if (e.roles) T.roles = structuredClone(e.roles);
  if (process.env.INSTR === '1') for (const [s, v] of Object.entries(e.instrBySlot || {})) T.players[+s].instr = { ...v };
  const m = createMatch(input);
  let own = 0, all = 0;
  while (stepMatch(m)) { const p = m.N[I.POSS]; if (p === 0 || p === 1) { all++; if (p === side) own++; } }
  return { gf: m.N[I.SCORE + side], ga: m.N[I.SCORE + 1 - side], pos: own / all };
}
if (!isMainThread) parentPort.on('message', (j) => parentPort.postMessage({ j, r: run(j) }));
else {
  const [ids, opps, N = '96', S0 = '100001'] = process.argv.slice(2);
  const jobs = [];
  for (const id of ids.split(',')) for (const opp of opps.split(',')) for (let s = 0; s < +N / 2; s++) for (const side of [0, 1]) jobs.push({ id, opp, seed: +S0 + s, side });
  const res = new Map();
  let i = 0, done = 0;
  const W = +process.env.WORKERS || os.cpus().length;
  for (let k = 0; k < W; k++) {
    const w = new Worker(new URL(import.meta.url));
    const next = () => { if (i < jobs.length) w.postMessage(jobs[i++]); else w.terminate(); };
    w.on('message', ({ j, r }) => {
      const key = j.id + '\t' + j.opp;
      if (!res.has(key)) res.set(key, []);
      res.get(key).push(r); next();
      if (++done < jobs.length) return;
      console.log(`engine v${ENGINE_VERSION} 種 ${S0}〜 INSTR=${process.env.INSTR || 0}`);
      for (const key of [...res.keys()].sort()) {
        const a = res.get(key), n = a.length, pts = a.map((x) => (x.gf > x.ga ? 1 : x.gf === x.ga ? 0.5 : 0));
        const mean = (v) => v.reduce((s, x) => s + x, 0) / n, p = mean(pts);
        const se = Math.sqrt(mean(pts.map((x) => (x - p) * (x - p))) / n);
        const [id2, opp] = key.split('\t');
        console.log([id2, CLASSIC_TEAM_NAMES[id2].name, opp, n, (100 * p).toFixed(1), (100 * se).toFixed(1), mean(a.map((x) => x.gf)).toFixed(2), mean(a.map((x) => x.ga)).toFixed(2), (100 * mean(a.map((x) => x.pos))).toFixed(0)].join('\t'));
      }
    });
    next();
  }
}
