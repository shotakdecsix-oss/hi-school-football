// 天候・風での、全部入り高プレス（line・pressZone・pressPower・onLose=+1）対 標準の勝ち点率。  node tools/wxpress.js [種の数=48] [最初の種=1]
//   環境変数 WEATHER=1（雨）・WIND=x,y（風 m/s）。左右入れ替えで 2×種の数 試合（既定 96）。目標 ≲60%（CLAUDE.md の合格の目安）。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { I } from '../engine/consts.js';
const HP = { line: 1, pressZone: 1, pressPower: 1, onLose: 1 };
function one(seed, side) {
  const o = { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10 };
  o[side === 0 ? 'homeTac' : 'awayTac'] = HP; o[side === 0 ? 'awayTac' : 'homeTac'] = {};
  const inp = sampleInput(seed, o);
  if (process.env.WEATHER) inp.weather = +process.env.WEATHER;
  if (process.env.WIND) inp.wind = process.env.WIND.split(',').map(Number);
  const m = createMatch(inp); while (stepMatch(m));
  const a = m.N[I.SCORE + side], b = m.N[I.SCORE + 1 - side];
  return [a > b ? 1 : a === b ? 0.5 : 0, a, b];
}
if (!isMainThread) parentPort.postMessage(workerData.map(([s, d]) => one(s, d)));
else {
  const n = +process.argv[2] || 48, s0 = +process.argv[3] || 1, W = os.cpus().length, tasks = [];
  for (let s = s0; s < s0 + n; s++) for (const d of [0, 1]) tasks.push([s, d]);
  const parts = Array.from({ length: W }, (_, i) => tasks.filter((_, j) => j % W === i));
  const all = (await Promise.all(parts.map((p) => new Promise((res, rej) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: p }); w.on('message', res); w.on('error', rej); })))).flat();
  const pts = all.reduce((a, r) => a + r[0], 0) / all.length * 100, se = Math.sqrt(all.reduce((a, r) => a + (r[0] - pts / 100) ** 2, 0) / (all.length - 1) / all.length) * 100;
  const gf = all.reduce((a, r) => a + r[1], 0) / all.length, ga = all.reduce((a, r) => a + r[2], 0) / all.length;
  console.log(`高プレス対標準 ${all.length}試合 ${process.env.WEATHER ? '雨 ' : ''}${process.env.WIND ? '風' + process.env.WIND : ''}  勝ち点率 ${pts.toFixed(1)}% (±${se.toFixed(1)})  得点 ${gf.toFixed(2)}-${ga.toFixed(2)}`);
}
