// 試作: 探索は別スレッド（画面を止めない）。受け取った状態から通常どおり試合を進め、手順が見つかった局面を返す
import { createMatch, stepMatch, restore } from '../engine/match.js';
import { I, PHASE } from '../engine/consts.js';
import { findPlan, outcome, eligible, HZ } from './xcore.js';
import { diffInput } from './xinput.js';

const K = 0; // 仕掛ける側は赤
const pack = (m) => ({ t: m.t, F: m.F.slice(), N: m.N.slice(), log: m.log.map((e) => e.slice()) });

onmessage = ({ data }) => {
  const { seed, diff, state, at } = data;
  const m = createMatch(diffInput(seed, diff, K));
  if (state) restore(m, state);
  const side = createMatch(diffInput(seed, diff, K)); // 探索は別の試合で行う（本筋の状態に触れない）
  const ring = [pack(m)];
  let prevO = m.N[I.OWN], last = -1e9, tried = 0, total = 0, shownAt = 0;
  const start = m.t;
  while (m.N[I.PHASE] !== PHASE.END) {
    stepMatch(m);
    if (m.t % HZ === 0) { ring.push(pack(m)); if (ring.length > 6) ring.shift(); }
    const ok = at ? m.t === at : m.t - last >= 10 * HZ && m.t - start >= 3 * HZ && eligible(m, K, prevO); // at: 例の局面を指定
    if (m.N[I.OWN] >= 0) prevO = m.N[I.OWN];
    if (!ok) continue;
    last = m.t; tried++;
    const S0 = pack(m), t0 = performance.now(), f = (restore(side, S0), findPlan(side, K, seed)), ms = performance.now() - t0;
    total += ms;
    if (!f) { postMessage({ type: 'progress', tried, total, t: S0.t }); if (at) break; continue; }
    // 同じ状態・本番の乱数で、手順ありと通常の両方を先に計算する（画面はその再生）
    const run = (steps) => { restore(side, S0); const r = outcome(side, K, { t: S0.t, F: S0.F, N: S0.N, tail: [] }, S0.log.length, seed, steps); return { r, end: pack(side) }; };
    const plan = run(f.steps), normal = run(null);
    const pre = [...ring].reverse().find((x) => x.t <= S0.t - 4 * HZ) || ring[0];
    postMessage({ type: 'found', tried, total, ms, pre, S0, steps: f.steps, val: f.val, plan, normal });
    return;
  }
  postMessage({ type: 'none', tried, total });
};
