// 診断用（本番に入れない）。node tools/stayback.mjs 件数 変種 相手 [種の開始=1]
//   変種: none(指示なし) stay(FWを後ろに残す) canRun(残るが裏へも走る) noOffset(残るが位置は下げない) noRuns(指示なし・誰も裏へ走らない) mu0(stay＋相性を無効)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { I, EV, F_STA } from '../engine/consts.js';
import { TACTIC_STYLES } from '../data/tacticStyles.js';

const [N = '100', V = 'stay', B = 'balance', S0 = '1'] = isMainThread ? process.argv.slice(2) : workerData;
const P = Object.fromEntries(TACTIC_STYLES.map((s) => [s.id, s.tac]));
const BEST = { ...P.direct, width: -0.5, attack: -1, line: 0.5, pressZone: 0.5, pressPower: 1 };
function run({ seed, side }) {
  let [v, std] = V.split('~'); const keep = v.endsWith('+stay'); if (keep) v = v.slice(0, -5);
  const all = v.endsWith('_all') || !!std; if (v.endsWith('_all')) v = v.slice(0, -4);
  globalThis.__SB = v; globalThis.__SBK = side; globalThis.__SBALL = all;
  const o = { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10 };
  o[side ? 'away' : 'home'] = '5-3-2'; o[side ? 'awayTac' : 'homeTac'] = BEST; o[side ? 'homeTac' : 'awayTac'] = P[B];
  if (std) Object.assign(o, { home: '4-4-2', away: '4-4-2', homeTac: P[B], awayTac: P[B] });
  const input = sampleInput(std ? seed + side * +N : seed, o);
  if (keep || V === 'stay' || V === 'canRun' || V === 'noOffset' || V === 'mu0') {
    const t = input.teams[side];
    for (const s of [9, 10]) t.players[s].instr = { stay: -1 };
  }
  const m = createMatch(input);
  if (V === 'mu0') for (const u of m.mu) for (const q in u) u[q] = 0;
  while (stepMatch(m));
  const a = side, b = 1 - side;
  return [m.N[I.SCORE + a], m.N[I.SCORE + b], m.N[I.SHOTS + a], m.N[I.SHOTS + b], m.log.filter((e) => e[1] === EV.OFFSIDE && e[2] === a).length, (m.F[F_STA + a * 11 + 9] + m.F[F_STA + a * 11 + 10]) / 2];
}
if (!isMainThread) parentPort.on('message', (j) => parentPort.postMessage(run(j)));
else {
  const jobs = [];
  for (let s = +S0; s < +S0 + +N; s++) for (const side of [0, 1]) jobs.push({ seed: s, side });
  const r = []; let i = 0;
  const W = +process.env.WORKERS || os.cpus().length;
  for (let k = 0; k < W; k++) {
    const w = new Worker(new URL(import.meta.url), { workerData: [N, V, B, S0] });
    const next = () => { if (i < jobs.length) w.postMessage(jobs[i++]); else w.terminate(); };
    w.on('message', (x) => {
      r.push(x); next();
      if (r.length < jobs.length) return;
      const n = r.length, f = (q) => (r.reduce((s, v) => s + v[q], 0) / n).toFixed(2), pt = (v) => (v[0] > v[1] ? 1 : v[0] === v[1] ? 0.5 : 0);
      console.log(`${V} 対 ${B}  n=${n} 勝点率 ${(100 * r.reduce((s, v) => s + pt(v), 0) / n).toFixed(1)} 得 ${f(0)} 失 ${f(1)} S ${f(2)} 被S ${f(3)} オフサイド ${f(4)} FW体力 ${f(5)}`);
    });
    next();
  }
}
