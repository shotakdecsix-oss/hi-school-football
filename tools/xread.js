// 試作の測定（main にマージしない）: node tools/xread.js 試合数 能力差 [seed0] [--per 局面数/試合]
// 本体は tools/xcore.js（T・候補を絞る版）。環境変数 XR・XB・XK・XQ・XP（最少パス本数）
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createMatch, stepMatch } from '../engine/match.js';
import { I, F_B, PHASE, dirOf } from '../engine/consts.js';
import { findPlan, outcome, load, eligible, HZ } from './xcore.js';
import { diffInput } from './xinput.js';

export function study(seed, diff, per) {
  const k = seed & 1, m = createMatch(diffInput(seed, diff, k));
  // 対象の局面: 味方が持ち替えた直後（10秒以上あける）
  const sit = []; let prevO = -1, last = -1e9;
  while (m.N[I.PHASE] !== PHASE.END) {
    stepMatch(m);
    if (m.t - last >= 10 * HZ && eligible(m, k, prevO)) { sit.push({ t: m.t, F: m.F.slice(), N: m.N.slice(), log: m.log.length }); last = m.t; }
    if (m.N[I.OWN] >= 0) prevO = m.N[I.OWN];
  }
  const all = m.log.slice(), n = Math.min(per, sit.length), out = [];
  for (let p = 0; p < n; p++) {
    const s = sit[Math.floor((p + 0.5) * sit.length / n)];
    m.log = all.slice(0, s.log); const base = s.log, S0 = { t: s.t, F: s.F, N: s.N, tail: [] };
    const qs = Array.from({ length: 8 }, (_, r) => (seed * 7919 + 3 * 100003 + r * 101 + s.t) >>> 0);
    const sum = (a) => { const o = { n: a.length }; for (const key of ['shot', 'full', 'xg', 'lost', 'through', 'passes']) o[key] = a.reduce((x, r) => x + (r[key] || 0), 0); return o; };
    const normal = sum(qs.map((q) => outcome(m, k, S0, base, q))), normalReal = outcome(m, k, S0, base, seed);
    load(m, S0, base);
    const t0 = performance.now(), f = findPlan(m, k, seed), ms = Math.round(performance.now() - t0);
    const res = { ms, found: 0 };
    if (f) Object.assign(res, { found: 1, plan: sum(qs.map((q) => outcome(m, k, S0, base, q, f.steps))), real: outcome(m, k, S0, base, seed, f.steps), steps: f.steps.map((c) => c.bt) });
    out.push({ seed, t: s.t, x: Math.round(m.F[F_B] * dirOf(m.N, k)), sits: sit.length, normal, normalReal, ax: { T: res } });
    m.seed = seed;
  }
  return out;
}

if (isMainThread && process.argv[1] && process.argv[1].endsWith('xread.js')) {
  const args = process.argv.slice(2), i = args.indexOf('--per'), per = i >= 0 ? +args[i + 1] : 8;
  const N = +args[0], diff = +args[1], s0 = +(args[2] && !args[2].startsWith('--') ? args[2] : 8000);
  let next = 0, alive = 2;
  for (let w = 0; w < 2; w++) {
    const wk = new Worker(new URL(import.meta.url), { workerData: { diff, per } });
    const give = () => { if (next < N) wk.postMessage(s0 + next++); else { wk.terminate(); if (--alive === 0) process.exit(0); } };
    wk.on('message', (rows) => { for (const r of rows) console.log(JSON.stringify({ diff, ...r })); give(); });
    wk.on('error', (e) => { console.error(e); process.exit(1); });
    give();
  }
} else if (!isMainThread) {
  const { diff, per } = workerData;
  parentPort.on('message', (seed) => parentPort.postMessage(study(seed, diff, per)));
}
