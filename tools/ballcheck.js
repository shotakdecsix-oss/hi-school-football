// 球の描画位置（render/ballview.js）の検査。見た目だけの部品なので、エンジンは読むだけ（試合の結果に影響しない）。
// 本物の試合のコマを、試合画面と同じ細かさ（1tick を3回に分けて描く＝60コマ/秒相当）で流し、次を数える:
//  dev     保持中の、描画の球とエンジンの球の水平のずれ（上限 BV.MAX_DEV。受けた直後 0.15秒は足元へ移る間なので除く）
//  jit     保持中の、持ち主から見た球の1コマの動き（跳ね）。比較に、エンジンの球そのもの（いまの描画）も出す
//  free    保持が終わって（蹴る・離れる）0.15秒たったあとの、描画とエンジンのずれ（自由な球はエンジンの位置＝カット・ブロック・セーブ・ラインは結果どおり）
//  touch   保持中に、描画の球が相手の足元 0.4m 以内なのに、エンジンの球は 0.6m 以上離れているコマ（触っていないのに触ったように見える）
//  line    描画の球の中心がラインの外なのに、エンジンの球は内のコマ
//  step    保持中の描画の球の、1コマの移動の最大（瞬間移動がないか。置き直しは除く）
//  tap     歩調に合わせたドリブルのタッチの回数（保持1分あたり）
// 使い方: node tools/ballcheck.js [試合数=2] [最初の種=1] [tick 数=最後まで]
import { createMatch, stepMatch, frameLite } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { HL, HW, BALL_R, DT } from '../engine/consts.js';
import { createBallView, BV } from '../render/ballview.js';

const lerp = (a, b, u) => a + (b - a) * u;
const q = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

export function checkBall(seed, maxT = Infinity) {
  const m = createMatch(sampleInput(seed, {})), F = [frameLite(m)];
  while (m.t < maxT && stepMatch(m)) F.push(frameLite(m));
  const pl = Array.from({ length: 22 }, () => ({ x: 0, z: 0, spd: 0, vx: 0, vz: 0, ph: 0, strike: null, kick: 0, pose: null }));
  const team = (i) => (i < 11 ? 0 : 1), bv = createBallView({ HL, HW, BALL_R });
  // 蹴る予定（view3d の lookKick 相当）: 保持が外れた tick K（K のコマで own=-1・K-1 で保持）。表示が K−4 に来たら振りかぶり
  const kicks = []; for (let K = 1; K < F.length; K++) if (F[K - 1].own >= 0 && F[K].own < 0) kicks.push([K, F[K - 1].own]);
  const SUB = 3, dt = DT / SUB, r = { dev: [], jit: [], jitE: [], free: 0, freeN: 0, touch: 0, line: 0, step: 0, held: 0, tap: 0 };
  let ki = 0, prev = null, releaseAt = -1, freshAt = -1;
  for (let t = 1; t < F.length - 1; t++) {
    const a = F[t], b = F[t + 1];
    for (let s = 0; s < SUB; s++) {
      const u = s / SUB, tick = t + u, time = tick * DT;
      while (ki < kicks.length && kicks[ki][0] + 5 < tick) ki++;
      for (let i = 0; i < 22; i++) {
        const p = pl[i], vx = (b.xy[2 * i] - a.xy[2 * i]) / DT, vz = (b.xy[2 * i + 1] - a.xy[2 * i + 1]) / DT;
        p.x = lerp(a.xy[2 * i], b.xy[2 * i], u); p.z = lerp(a.xy[2 * i + 1], b.xy[2 * i + 1], u); p.vx = vx; p.vz = vz; p.spd = Math.hypot(vx, vz);
        p.ph += dt * p.spd / (1.05 + 0.24 * Math.min(10, p.spd)) * Math.PI * 2; p.strike = null; p.kick = 0;
      }
      for (let k = ki; k < kicks.length && kicks[k][0] - 4 <= tick; k++) { const [K, w] = kicks[k]; if (tick <= K + 5) { pl[w].strike = { time: K * DT, bx: F[K].ball[0], bz: F[K].ball[1] }; pl[w].kick = 1; } }
      const tp = Math.hypot(b.ball[0] - a.ball[0], b.ball[1] - a.ball[1]) > 45 * DT, ub = tp ? 1 : u; // 置き直しは補間しない（view3d.js と同じ）
      const ex = lerp(a.ball[0], b.ball[0], ub), ey = lerp(a.ball[1], b.ball[1], ub), eh = Math.max(BALL_R, lerp(a.ball[2], b.ball[2], ub));
      const own = b.own, o = bv.update(ex, ey, eh, b.ball[0], b.ball[1], own, pl, team, dt, time, true), jump = prev && Math.hypot(ex - prev.ex, ey - prev.ey) > BV.JUMP;
      if (o.tap >= 0) r.tap++;
      if (own >= 0 && !jump) {
        if (!prev || prev.own !== own) freshAt = tick;
        r.held++; if (tick - freshAt >= 3) r.dev.push(o.dev); // 保持のコマのエンジンの球（貼り付けの位置）からのずれ。受けた直後 0.15秒（足元へ移る間）は除く
        if (process.env.DEV && o.dev > +process.env.DEV && tick - freshAt >= 3) console.log('dev', tick.toFixed(2), 'own', own, 'dev', o.dev.toFixed(2), 'G', b.ball[0].toFixed(2), b.ball[1].toFixed(2), 'D', o.x.toFixed(2), o.y.toFixed(2), 'P', pl[own].x.toFixed(2), pl[own].z.toFixed(2), 'spd', pl[own].spd.toFixed(1), 'prevOwn', prev && prev.own, 'kick', pl[own].kick);
        const P = pl[own];
        if (prev && prev.own === own) {
          r.jit.push(Math.hypot((o.x - P.x) - prev.rx, (o.y - P.z) - prev.ry)); r.jitE.push(Math.hypot((ex - P.x) - prev.rex, (ey - P.z) - prev.rey));
          const st = Math.hypot(o.x - prev.x, o.y - prev.y); r.step = Math.max(r.step, st);
          if (process.env.DEBUG && st > +process.env.DEBUG) console.log('debug', tick.toFixed(2), 'own', own, 'step', st.toFixed(2), 'dev', o.dev.toFixed(2), 'E', ex.toFixed(2), ey.toFixed(2), 'D', o.x.toFixed(2), o.y.toFixed(2), 'P', P.x.toFixed(2), P.z.toFixed(2), 'spd', P.spd.toFixed(1));
        }
        for (let j = 0; j < 22; j++) if (team(j) !== team(own)) { const dD = Math.hypot(o.x - pl[j].x, o.y - pl[j].z), dE = Math.min(Math.hypot(ex - pl[j].x, ey - pl[j].z), Math.hypot(b.ball[0] - pl[j].x, b.ball[1] - pl[j].z)); if (dD < 0.4 && dE >= 0.6) { r.touch++; break; } }
      }
      if (prev && prev.own >= 0 && own < 0) releaseAt = tick;
      if (own < 0 && releaseAt >= 0 && tick - releaseAt >= 3 && tick - releaseAt < 3.4 && !jump) { r.freeN++; r.free = Math.max(r.free, Math.hypot(o.x - ex, o.y - ey, o.h - eh)); }
      if ((Math.abs(o.x) > HL || Math.abs(o.y) > HW) && Math.abs(ex) <= HL && Math.abs(ey) <= HW) r.line++;
      prev = { own, ex, ey, x: o.x, y: o.y, rx: own >= 0 ? o.x - pl[own].x : 0, ry: own >= 0 ? o.y - pl[own].z : 0, rex: own >= 0 ? ex - pl[own].x : 0, rey: own >= 0 ? ey - pl[own].z : 0 };
    }
  }
  const mx = (a) => a.reduce((x, y) => (y > x ? y : x), 0);
  return { held: r.held, devMax: mx(r.dev), devP99: q(r.dev, 0.99), jitP99: q(r.jit, 0.99), jitMax: mx(r.jit), jitEP99: q(r.jitE, 0.99), jitEMax: mx(r.jitE),
    freeMax: r.free, freeN: r.freeN, touch: r.touch, line: r.line, stepMax: r.step, tapPerMin: r.tap / Math.max(1, r.held / SUB / 20 / 60) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = +process.argv[2] || 2, s0 = +process.argv[3] || 1, maxT = +process.argv[4] || Infinity, f = (x) => x.toFixed(3);
  for (let s = s0; s < s0 + n; s++) {
    const r = checkBall(s, maxT);
    console.log(`種${s} 保持中のコマ ${r.held}: ずれ 最大 ${f(r.devMax)}m（99% ${f(r.devP99)}）・1コマの跳ね 99% ${f(r.jitP99)}m 最大 ${f(r.jitMax)}m（エンジンの球そのまま: 99% ${f(r.jitEP99)} 最大 ${f(r.jitEMax)}）・1コマの移動 最大 ${f(r.stepMax)}m ／ 離れて0.15秒後のずれ 最大 ${f(r.freeMax)}m（${r.freeN}回）／ 触ったように見える ${r.touch}・ラインの外 ${r.line} ／ タッチ 保持1分あたり ${r.tapPerMin.toFixed(1)}回`);
  }
}
