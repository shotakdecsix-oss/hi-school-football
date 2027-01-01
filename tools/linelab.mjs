// 測定の共通: 場面を集めて選び直す
import { createMatch, run, stepMatch, snapshot, restore, setChoiceStops, setChoice, choiceEval } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { I, PHASE, HL, HW, EV, dirOf, NP } from '../engine/consts.js';
import { LN, lineBad, LINE_MAX } from '../engine/line.js';
import { AB, NAB } from '../engine/abil.js';
export { LN, I, PHASE, HL, HW, EV, dirOf, NP, AB, NAB, lineBad, LINE_MAX, createMatch, run, stepMatch, snapshot, restore, setChoiceStops, setChoice, choiceEval, sampleInput };
const FS = ['4-4-2', '4-3-3'];
export const HERO = [10, 7, 9, 6];
export function inp(seed, ab) { const o = { home: '4-4-2', away: '4-3-3', abilHome: 11, abilAway: 11 }, x = sampleInput(seed, o), sl = HERO[seed % 4]; if (ab) { const a = x.teams[0].players[sl].ab; for (let q = 0; q < a.length; q++) a[q] = ab; } return { x, sl }; }
// 場面: 主人公が判断する直前。seed ごとに最大 per 個
export function* scenes(s0, n, ab, per = 6, o = {}) {
  let c = 0;
  for (let seed = s0; c < n; seed++) {
    const { x, sl } = inp(seed, ab), m = createMatch(x), NX = { k: 0, slot: sl, max: 0, next: true };
    let u = 0, from = 300 + seed % 7 * 40;
    while (u < per && c < n && m.N[I.PHASE] !== PHASE.END) {
      setChoiceStops(m, null); run(m, from); setChoiceStops(m, NX); let sn = snapshot(m), g = 0;
      while (!m.hold && m.N[I.PHASE] !== PHASE.END) { if (++g % 20 === 0) sn = snapshot(m); stepMatch(m); }
      if (!m.hold) break;
      const h = m.hold, t = m.t; restore(m, sn); setChoiceStops(m, null); run(m, t); const at = snapshot(m); from = t + 300;
      if (o.dist && h.dist > o.dist) { from = t + 40; continue; }
      u++; c++;
      yield { m, seed, sl, i: sl, t, h, dir: dirOf(m.N, 0), at, redo(rep = 0) { m.seed = seed; m.input.changes = []; m.cchg.length = 0; restore(m, at); setChoiceStops(m, NX); stepMatch(m); m.seed = seed + rep * 1000003; return m.hold; } };
      m.seed = seed; m.input.changes = []; m.cchg.length = 0; restore(m, at);
    }
  }
}
// 線の形: 攻める向き（撃つ側の左右 sgn）に対する相対の点 → 0.1m 整数の path（LINE_MAX で切る）。外へ出るなら null
export function mk(h, pts, a = 0, max = LINE_MAX) {
  const ca = Math.cos(a), sa = Math.sin(a), P = [[h.x, h.y]]; let len = 0;
  for (let q = 1; q < pts.length; q++) { let [u, v] = pts[q]; const X = h.x + u * ca - v * sa, Y = h.y + u * sa + v * ca, l = P[P.length - 1], d = Math.hypot(X - l[0], Y - l[1]); const lim = max - 0.15 - len; if (d > lim) { if (lim > 0.5) P.push([l[0] + (X - l[0]) * lim / d, l[1] + (Y - l[1]) * lim / d]); break; } P.push([X, Y]); len += d; }
  const p = P.flat().map((v) => Math.round(v * 10)); if (P.some((q) => Math.abs(q[0]) > HL - 1.5 || Math.abs(q[1]) > HW - 1.5)) return null;
  const e = lineBad('dribble', { path: p }, h.x, h.y); if (e) throw new Error(e + p); return p;
}
const S = []; for (let q = 0; q <= 10; q++) S.push([q * 1.2, 2.0 * Math.sin(q / 10 * 2 * Math.PI)]);
export const SH = { l6: [[0, 0], [6, 0]], l12: [[0, 0], [12, 0]], s: S, r: [[0, 0], [6, 0], [6, 6]] };
export const segD = (p, x, y) => { let b = 1e9; for (let q = 2; q < p.length; q += 2) { const ax = p[q - 2] / 10, ay = p[q - 1] / 10, ex = p[q] / 10 - ax, ey = p[q + 1] / 10 - ay, u = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey))); b = Math.min(b, Math.hypot(ax + ex * u - x, ay + ey * u - y)); } return b; };
// 1回運ぶ。戻り { end:'done'|'lost'|'other', dev(平均), e(終点までの距離), wp(各点に寄った最小距離・順序), sec }
export function carry(m, i, p) {
  setChoice(m, { act: 'dribble', line: { path: p } }); const t0 = m.t; setChoiceStops(m, null); stepMatch(m);
  const n = p.length / 2, wp = new Array(n).fill(1e9); let d = 0, c = 0, nx = 1, trk = [];
  for (;;) {
    const x = m.px[i], y = m.py[i]; trk.push([x, y]);
    for (let q = nx; q < n; q++) wp[q] = Math.min(wp[q], Math.hypot(p[2 * q] / 10 - x, p[2 * q + 1] / 10 - y));
    d += segD(p, x, y); c++;
    const T0 = m.tgt[i]; stepMatch(m);
    if (m.N[I.OWN] !== i || m.N[I.GOT] > t0 || m.N[I.PHASE] !== PHASE.LIVE) { // 着いた tick にそのまま蹴ったか
      if (m.tgt[i] === -1 && T0 >= 0 && m.N[I.KICKT] === m.t - 1 && m.N[I.LAST] === i && m.N[I.PHASE] === PHASE.LIVE) return fin('done'); 
      return fin(m.N[I.PHASE] === PHASE.LIVE ? 'lost' : 'other'); }
    if (m.tgt[i] < 0) return fin('done');
  }
  function fin(end) { const x = m.px[i], y = m.py[i]; for (let q = 1; q < n; q++) wp[q] = Math.min(wp[q], Math.hypot(p[2 * q] / 10 - x, p[2 * q + 1] / 10 - y)); return { end, dev: d / c, e: Math.hypot(p[2 * n - 2] / 10 - x, p[2 * n - 1] / 10 - y), wp: Math.max(...wp.slice(1)), sec: (m.t - t0) / 20, trk, to: m.t - t0 > LN.TMAX }; }
}
