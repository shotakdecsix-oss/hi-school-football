// 再開の見せ方（render/restartview.js・ballview.place）の検査。見た目だけの部品なので、エンジンは読むだけ（試合の結果に影響しない）。
// 本物の試合のコマを、試合画面と同じ細かさ（1tick を3回に分けて描く＝60コマ/秒相当）で流し、再開ごとに次を数える:
//  ballStep   中断の始まりから蹴るまでの、描画の球の1コマの移動の最大（m。瞬間移動がないか）
//  handoff    蹴る瞬間（投げる手を離れる瞬間）の、描画の球とエンジンの球の水平のずれ（m）と高さの差
//  takerO     蹴る瞬間の、蹴る人の見た目のずらし（0 であること）・ずらしの最大（助走の長さ）
//  takerStep  蹴る人の描画の位置の1コマの移動の最大（m。ずらしで跳ばないか）・速さの最大（m/s）
//  wrongTaker 計画の蹴る人が、記録の蹴る人と違った再開の数
//  heldMax    スローイン: 球を頭の上に構えている間の、描画の球の高さの最大
// 使い方: node tools/restartcheck.js [試合数=3] [最初の種=1]
import { createMatch, stepMatch, frameLite, digestMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { HL, HW, BALL_R, DT, SP, EV } from '../engine/consts.js';
import { createBallView } from '../render/ballview.js';
import { createRestartView } from '../render/restartview.js';

const lerp = (a, b, u) => a + (b - a) * u, NAME = ['', 'throw', 'goalkick', 'corner', 'ifk', 'dfk', 'pen'];
const BR = 0.11, lift = BR - BALL_R; // 描画の球の半径（view3d.js の BR と同じ。値は確認用なので差は結果に影響しない）

export function checkRestart(seed, maxT = Infinity) {
  const m = createMatch(sampleInput(seed, {})), F = [frameLite(m)];
  while (m.t < maxT && stepMatch(m)) F.push(frameLite(m));
  const log = m.log, dig = digestMatch(m), SUB = 3, dt = DT / SUB;
  const pl = Array.from({ length: 22 }, () => ({ x: 0, z: 0, spd: 0, vx: 0, vz: 0, ph: 0, strike: null, kick: 0, pose: null, h: 0 }));
  const team = (i) => (i < 11 ? 0 : 1), bv = createBallView({ HL, HW, BALL_R }), rv = createRestartView();
  const res = {}, R = (k) => (res[k] ||= { n: 0, ballStep: 0, hoff: 0, hdh: 0, takerO: 0, takerOmax: 0, takerStep: 0, takerV: 0, wrong: 0, heldMax: 0, hoffMax: 0 });
  const actual = new Map(); for (const e of log) if (e[1] === EV.RESTART) actual.set(e[0], e); // tR → 記録
  let prev = null, cur0 = null;
  const seen = [], LA = 6; let li = 0; // 試合画面と同じ: 出来事の記録は、表示のコマの LA tick 先まで見えている
  for (let t = 1; t < F.length - 1; t++) {
    const a = F[t], b = F[t + 1];
    while (li < log.length && log[li][0] <= b.t + LA) seen.push(log[li++]);
    for (let s = 0; s < SUB; s++) {
      const u = s / SUB, tick = t + u, time = tick * DT;
      const P = rv.track(seen, b, (tt) => F[tt] || null);
      if (P && P.taker >= 0) { const k = P.taker; rv.runup(P, time, dt, lerp(a.xy[2 * k], b.xy[2 * k], u), lerp(a.xy[2 * k + 1], b.xy[2 * k + 1], u)); }
      const old = pl.map((p) => [p.x, p.z]);
      for (let i = 0; i < 22; i++) {
        const p = pl[i]; let x = lerp(a.xy[2 * i], b.xy[2 * i], u), z = lerp(a.xy[2 * i + 1], b.xy[2 * i + 1], u), vx = (b.xy[2 * i] - a.xy[2 * i]) / DT, vz = (b.xy[2 * i + 1] - a.xy[2 * i + 1]) / DT;
        if (P && (i === P.taker || i === P.fadeI)) { const o = i === P.taker ? P.O : P.fadeO; x += P.backX * o; z += P.backZ * o; if (i === P.taker) { vx += P.backX * P.dO; vz += P.backZ * P.dO; } }
        p.x = x; p.z = z; p.vx = vx; p.vz = vz; p.spd = Math.hypot(vx, vz); p.h = P && P.rx !== undefined && i === P.taker ? Math.atan2(P.ry - z, P.rx - x) : (i < 11 ? 0 : Math.PI); p.strike = null;
      }
      const tp = Math.hypot(b.ball[0] - a.ball[0], b.ball[1] - a.ball[1]) > 45 * DT, ub = tp ? 1 : u;
      const ex = lerp(a.ball[0], b.ball[0], ub), ey = lerp(a.ball[1], b.ball[1], ub), eh = Math.max(BALL_R, lerp(a.ball[2], b.ball[2], ub));
      let ro = null;
      if (P && P.taker >= 0) { const tk = pl[P.taker]; ro = rv.ball(P, time, dt, { bs: bv.state, ex, ey, tx: tk.x, tz: tk.z, th: tk.h, lift, BALL_R }); }
      const o = ro ? bv.place(ex, ey, eh, ro.x, ro.y, ro.h) : bv.update(ex, ey, eh, b.ball[0], b.ball[1], b.own, pl, team, dt, time, true);
      if (P && prev && prev.key === P.key) {
        const r = R(NAME[P.type]);
        if (ro && prev.ro && (P.tKick < 0 || time < P.tKick)) r.ballStep = Math.max(r.ballStep, Math.hypot(o.x - prev.bx, o.y - prev.by, o.h - prev.bh)); // 演出の球どうしのコマ間（普通の球の飛びは除く）
        const k = P.taker, tk = pl[k], o0 = prev.pl[k]; if (o0) { const st = Math.hypot(tk.x - o0[0], tk.z - o0[1]); r.takerStep = Math.max(r.takerStep, st); } r.takerV = Math.max(r.takerV, Math.abs(P.dO));
        r.takerOmax = Math.max(r.takerOmax, P.O);
        if (P.type === SP.THROW && P.rise >= 0 && (P.tKick < 0 || time < P.tKick)) r.heldMax = Math.max(r.heldMax, o.h);
        if (P.tKick >= 0 && prev.time < P.tKick && time >= P.tKick) { // 蹴る瞬間（この1コマで手渡し）
          r.n++; r.takerO = Math.max(r.takerO, P.O); r.hoff = Math.hypot(o.x - ex, o.y - ey); r.hoffMax = Math.max(r.hoffMax, r.hoff); r.hdh = Math.max(r.hdh, Math.abs(o.h - eh));
          const ac = actual.get(P.tR); if (ac && ac[3] !== P.taker) r.wrong++;
        }
      }
      prev = P ? { key: P.key, bx: o.x, by: o.y, bh: o.h, pl: old.map((v) => v), time, ro: !!ro } : null;
      if (prev) prev.pl = pl.map((p) => [p.x, p.z]); // 次のコマとの比較用に、いまの位置を持つ
    }
  }
  res.__digest = dig; // コマを読みながら進めた試合の最後のチェック値（読み取りだけなので、描画なしの試合と同じであること）
  return res;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = +process.argv[2] || 3, s0 = +process.argv[3] || 1, tot = {}, f = (x) => x.toFixed(2);
  let same = 0;
  for (let s = s0; s < s0 + n; s++) { const r = checkRestart(s), m = createMatch(sampleInput(s, {})); while (stepMatch(m)); if (digestMatch(m) === r.__digest) same++; else console.log(`種${s}: チェック値が違う`); delete r.__digest; for (const [k, v] of Object.entries(r)) { const t = (tot[k] ||= { n: 0, ballStep: 0, hoffMax: 0, hdh: 0, takerO: 0, takerOmax: 0, takerStep: 0, takerV: 0, wrong: 0, heldMax: 0 }); t.n += v.n; t.wrong += v.wrong; for (const q of ['ballStep', 'hoffMax', 'hdh', 'takerO', 'takerOmax', 'takerStep', 'takerV', 'heldMax']) t[q] = Math.max(t[q], v[q]); } }
  console.log(`試合のチェック値（コマを読みながら／読まずに）: ${same}/${n} 試合が同じ`);
  for (const [k, t] of Object.entries(tot)) console.log(`${k.padEnd(9)} n=${t.n} 球の1コマ最大 ${f(t.ballStep)}m ／ 手渡しのずれ 水平 ${f(t.hoffMax)}m 高さ ${f(t.hdh)}m ／ 蹴る人 ずらし 蹴る瞬間 ${f(t.takerO)}m 最大 ${f(t.takerOmax)}m・1コマ最大 ${f(t.takerStep)}m・ずらしの速さ最大 ${f(t.takerV)}m/s ／ 違う蹴る人 ${t.wrong} ／ 頭上の球の高さ 最大 ${f(t.heldMax)}m`);
}
