// 通常プレーの不自然を数える（エンジンは変えない）。node tools/xaudit.js 試合数 [seed0]
//  A「コースに相手が立っているのに出した地面パス」: 蹴った瞬間、相手がコースの横1m以内（出し手から2m以上・受け手の手前2m）にいて、その相手が最初に触った
//  B「届きそうなのに動かない守備」: 相手の地面パス（蹴って0.5秒以上・高さ1m未満）が、秒速1m未満で立っている守備の 0.8〜1.5m 横を通過した（その前0.5秒もずっと1m/s未満）
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { seeAll } from '../engine/percept.js';
import { I, F_B, PHASE, TICK_HZ } from '../engine/consts.js';
const n = +process.argv[2], s0 = +(process.argv[3] || 8000);
let passes = 0, A = 0, Aany = 0, B = 0, Aseen = 0, near = 0; const exA = [], exB = [];
const clock = (t) => `${Math.floor(t / TICK_HZ / 60)}:${String(Math.floor(t / TICK_HZ) % 60).padStart(2, '0')}`;
for (let g = 0; g < n; g++) {
  const seed = s0 + g, m = createMatch(sampleInput(seed, {}));
  let kt = -1, lane = null, k = -1, seen; const still = new Int32Array(22);
  while (m.N[I.PHASE] !== PHASE.END) {
    const ax = m.F[F_B], ay = m.F[F_B + 1];
    stepMatch(m);
    const N = m.N;
    for (let i = 0; i < 22; i++) still[i] = Math.hypot(m.vx[i], m.vy[i]) < 1 ? still[i] + 1 : 0;
    if (lane && N[I.LAST] !== lane.by) { if (lane.opp.has(N[I.LAST])) { A++; if (lane.see.has(N[I.LAST])) Aseen++; if (lane.close.has(N[I.LAST])) near++; if (exA.length < 8) exA.push({ seed, tick: lane.t, time: clock(lane.t), passer: lane.by, cutter: N[I.LAST], dist: lane.D }); } lane = null; }
    if (N[I.PHASE] !== PHASE.LIVE) { lane = null; continue; }
    if (N[I.RECV] < 0 || N[I.OWN] >= 0 || N[I.SHOTK] >= 0) continue;
    const bx = m.F[F_B], by = m.F[F_B + 1], bz = m.F[F_B + 2];
    if (N[I.KICKT] !== kt) {
      kt = N[I.KICKT]; k = N[I.PASSK]; passes++; seen = new Set(); lane = null;
      const p = N[I.LAST], vx = m.F[F_B + 3], vy = m.F[F_B + 4];
      if (m.F[F_B + 5] === 0 && p >= 0) {
        const r = N[I.RECV], D = Math.hypot(m.px[r] - m.px[p], m.py[r] - m.py[p]), v = Math.hypot(vx, vy) || 1, ux = vx / v, uy = vy / v, opp = new Set();
        for (let j = (1 - k) * 11; j < (1 - k) * 11 + 11; j++) { const rx = m.px[j] - ax, ry = m.py[j] - ay, al = rx * ux + ry * uy, la = Math.abs(ry * ux - rx * uy); if (al > 2 && al < D - 2 && la < 1) opp.add(j); }
        if (opp.size) { Aany++; const aw = seeAll(m, p), see = new Set([...opp].filter((j) => aw[j] >= 0.75)), close = new Set([...opp].filter((j) => Math.hypot(m.px[j] - ax, m.py[j] - ay) < 5)); lane = { t: m.t, by: p, opp, see, close, D: Math.round(D) }; }
      }
      continue;
    }
    if (bz >= 1 || m.t - kt < TICK_HZ / 2) continue;
    const ex = bx - ax, ey = by - ay, ee = ex * ex + ey * ey;
    if (ee < 0.04) continue; // 秒速4m未満の球は数えない
    for (let j = (1 - k) * 11 + 1; j < (1 - k) * 11 + 11; j++) {
      const s = ((m.px[j] - ax) * ex + (m.py[j] - ay) * ey) / ee;
      if (s < 0 || s >= 1 || still[j] < TICK_HZ / 2 || seen.has(j)) continue; // この1tickで横を通り過ぎた
      const d = Math.hypot(ax + ex * s - m.px[j], ay + ey * s - m.py[j]);
      if (d > 0.8 && d < 1.5) { seen.add(j); B++; if (exB.length < 8) exB.push({ seed, tick: m.t, time: clock(m.t), defender: j, dist: +d.toFixed(2), ballSpeed: +(Math.sqrt(ee) * TICK_HZ).toFixed(1) }); }
    }
  }
}
console.log(JSON.stringify({ matches: n, passesPerMatch: +(passes / n).toFixed(1), laneKickPerMatch: +(Aany / n).toFixed(1), A_perMatch: +(A / n).toFixed(2),
  A_seen: +(Aseen / n).toFixed(2), A_within5m: +(near / n).toFixed(2), B_perMatch: +(B / n).toFixed(2), exA, exB }));
