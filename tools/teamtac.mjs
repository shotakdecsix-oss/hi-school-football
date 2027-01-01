// 収録した戦術（歴代代表・名チーム）の、標準（4-4-2・指示 0）に対する勝ち点率（勝ち+引き分け/2）。node tools/teamtac.mjs [件数=60] [ids|national|classic|all] [種の開始=100000] [力=10]
//   種ごとにホーム/アウェイを入れ替えて 2×件数 試合。入力は配置（shape）・指示・6局面の表・個人指示（instrBySlot）・役割。
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import os from 'node:os';
import { createMatch, run } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { I } from '../engine/consts.js';
import { NATIONAL_HISTORICAL_TACTICS as NA } from '../data/nationalHistoricalTactics.js';
import { CLASSIC_TEAM_TACTICS as CL } from '../data/classicTeams.js';
const ALL = [...NA, ...CL];
function play({ id, seed, side, ab }) {
  const e = ALL.find((x) => x.id === id), inp = sampleInput(seed, { home: side ? '4-4-2' : e.formation, away: side ? e.formation : '4-4-2', abilHome: ab, abilAway: ab }), t = inp.teams[side];
  t.tactics = { ...e.tactics }; t.zones = e.zones; if (e.shape) t.shape = e.shape; if (e.roles) t.roles = e.roles;
  for (const [s, v] of Object.entries(e.instrBySlot || {})) t.players[s].instr = v;
  const m = createMatch(inp); run(m);
  return { id, gf: m.N[I.SCORE + side], ga: m.N[I.SCORE + 1 - side], sf: m.N[I.SHOTS + side], sa: m.N[I.SHOTS + 1 - side] };
}
if (!isMainThread) parentPort.on('message', (j) => parentPort.postMessage(play(j)));
else {
  const [N = '60', W = 'all', S0 = '100000', AB = '10'] = process.argv.slice(2);
  const ids = W === 'all' ? ALL.map((e) => e.id) : W === 'national' ? NA.map((e) => e.id) : W === 'classic' ? CL.map((e) => e.id) : W.split(',');
  const jobs = ids.flatMap((id) => Array.from({ length: +N }, (_, q) => [0, 1].map((side) => ({ id, seed: +S0 + q, side, ab: +AB }))).flat()), R = {};
  let i = 0, d = 0;
  await new Promise((ok) => { for (let w = 0; w < os.cpus().length; w++) { const k = new Worker(new URL(import.meta.url)); const nx = () => { if (i < jobs.length) k.postMessage(jobs[i++]); else k.terminate(); }; k.on('message', (r) => { (R[r.id] ||= []).push(r); nx(); if (++d === jobs.length) ok(); }); nx(); } });
  for (const id of ids) { const a = R[id], n = a.length, s = (f) => a.reduce((x, r) => x + f(r), 0) / n; console.log(`${id} ${(100 * s((r) => (r.gf > r.ga ? 1 : r.gf === r.ga ? 0.5 : 0))).toFixed(1)}% 得点 ${s((r) => r.gf).toFixed(2)}-${s((r) => r.ga).toFixed(2)} シュート ${s((r) => r.sf).toFixed(1)}-${s((r) => r.sa).toFixed(1)} n=${n}`); }
}
