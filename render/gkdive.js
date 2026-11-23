// GKの飛びつき（見た目だけ。エンジンの位置・判定には触らない）。
// 枠内へ向かうシュートが蹴られた瞬間（EV.SHOT）に、先のコマ（表示は 0.3 秒遅れ）から球の通り道を見積もり、
// GKが通り道の側へ体を倒して腕を伸ばす動きを作る。セーブ（手が球に届く）か失点（指先が届かず通り抜ける）かは、
// エンジンの記録（EV.SAVE・EV.GOAL。先読みで見える）が決める。記録が見えないうちは位置から見積もる。
// 純関数だけ（three・DOM に触らない）。確認: tools/gkdive_check.js。
import { HL, GOAL_HW, GOAL_H, DT } from '../engine/consts.js';

export const GD = {
  G: 9.81,
  REACH: 2.0,       // 腕を頭の上へ伸ばしたとき、足元（体を倒す軸）から指先までの長さ（m）
  SHIFT_MAX: 0.8,   // 見た目の横への踏み出し（m）。エンジンの位置は動かないので小さく抑える
  FRONT: 1.0,       // 通り道がGKの正面（横 1m 未満）なら横っ飛びしない
  SAVE_R: 1.9,      // 位置からの見積もりで「届く」範囲（エンジンの rgk≒1.2+0.05×GKR）
  GAP0: 0.45, GAP1: 0.5, // 失点のとき、指先が届かない距離 0.45〜0.95m
  T_REACT: 0.07,    // 飛び出すまでの反応（秒）
  T_HOLD: 0.9,      // 球が着いてから、倒れたままでいる時間
  T_UP: 0.9,        // 起き上がる時間
  TILT_MAX: 1.5,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// 球の通り道。a・b = [x, z, 高さ] のコマ（ta・tb は tick）。GKの手前の面 gx（GKのx）を通る時刻と位置・ゴールラインでの位置を返す。ゴールへ向かわなければ null
export function predictShot(a, b, ta, tb, gx) {
  const dt = (tb - ta) * DT; if (!(dt > 0)) return null;
  const vx = (b[0] - a[0]) / dt, vz = (b[1] - a[1]) / dt, vha = (b[2] - a[2]) / dt + 0.5 * GD.G * dt; // 高さは放物線（ta での上向きの速さ）
  if (Math.abs(vx) < 4) return null;
  const ex = vx > 0 ? 1 : -1;
  const at = (t) => ({ x: a[0] + vx * t, z: a[1] + vz * t, h: Math.max(0, a[2] + vha * t - 0.5 * GD.G * t * t) });
  const tl = (ex * HL - a[0]) / vx; // ゴールラインを越える時刻（ta から）
  if (!(tl > 0 && tl < 3)) return null;
  const L = at(tl), onTarget = Math.abs(L.z) < GOAL_HW + 0.3 && L.h < GOAL_H + 0.3;
  const tg = clamp((gx - a[0]) / vx, 0, tl), P = at(tg); // GKの前を通る点
  return { ex, vx, vz, onTarget, tl, tg, line: L, pass: P };
}

// 飛びつきの計画。lat = 通り道の横（GKの体の左右。+ が体の +z 側）・hg = その高さ・tt = 蹴ってから球が着くまで（秒）・miss = 届かない（失点）
export function planDive(lat, hg, tt, miss, seed) {
  hg = clamp(hg, 0.1, 2.6);
  const sg = lat < 0 ? -1 : 1, Lat = Math.abs(lat), gap = miss ? GD.GAP0 + GD.GAP1 * ((((seed | 0) * 7919) >>> 0) % 100) / 100 : 0;
  const p = { sg, lat, hg, tt, miss, gap, seed: seed | 0, lateral: Lat >= GD.FRONT };
  if (p.lateral) {
    // 足元の軸（横 s・高さ y0）から、指先を伸ばした先が通り道の点（届かないときは gap 手前）に着くように、踏み出し s と倒れる角 θ を決める
    let Lt = Lat, Ht = hg;
    if (gap > 0) { const dx = Lt, dy = Ht - 0.9, d = Math.hypot(dx, dy) || 1, k = Math.max(0, d - gap) / d; Lt = dx * k; Ht = 0.9 + dy * k; }
    const y0 = clamp(0.5 * (Ht - 0.7), 0.05, 0.7);
    const reach = Math.sqrt(Math.max(0.2, GD.REACH * GD.REACH - (Ht - y0) * (Ht - y0)));
    p.shift = clamp(Lt - reach, 0, GD.SHIFT_MAX);
    p.theta = clamp(Math.atan2(Math.max(0.05, Lt - p.shift), Math.max(0.2, Ht - y0)), 0.3, GD.TILT_MAX);
    p.y0 = y0; p.phi = 2.8; p.jump = 0;
  } else { // 正面: 横へは飛ばず、その場で球の高さへ手を出す（届かないときは、少し高い・低い所へ出して通り抜ける）
    let Ht = hg; if (gap > 0) Ht = hg > 1.1 ? hg - gap : hg + gap;
    p.shift = clamp(0.4 * Lat, 0, 0.3); p.theta = 0; p.phi = Math.acos(clamp((1.435 - Ht) / 0.6, -1, 1)); p.y0 = 0; p.jump = hg > 1.8 ? 0.2 : 0;
  }
  p.dur = tt + GD.T_HOLD + GD.T_UP + 0.1;
  return p;
}

// 飛びつきの動きの度合い a（0=普通・1=最大）。t = 蹴ってからの秒
export function diveA(p, t) {
  const t0 = Math.min(GD.T_REACT, 0.25 * p.tt), t1 = Math.max(t0 + 0.12, p.tt - 0.03);
  const hold = p.lateral ? p.tt + GD.T_HOLD : p.tt + 0.45, up = p.lateral ? GD.T_UP : 0.5;
  if (t < t0) return 0;
  if (t < t1) return sm((t - t0) / (t1 - t0));
  if (t < hold) return 1;
  return Math.max(0, 1 - sm((t - hold) / up));
}

// リグへ渡す値（a を掛けたもの）。shift は GKの体の +z 方向の踏み出し（m）・tilt は body.rotation.x・y は root の高さ・arm は腕の角（rotation.z）
export function diveVals(p, t) {
  const a = diveA(p, t);
  return { a, shift: p.sg * p.shift * a, tilt: p.sg * p.theta * a, y: (p.lateral ? p.y0 : p.jump) * a, arm: p.phi, leg: p.lateral ? 0.4 : 0.15, knee: p.lateral ? -0.5 : -0.25 };
}

// 位置からの見積もり: 通り道の点（GKからの横 lat・高さ hg）が、GKの届く範囲（SAVE_R）の外なら届かない
export function guessMiss(lat, hg) { return Math.hypot(lat, hg - 1.0) > GD.SAVE_R; }

// 横へ飛びついたときの手の位置（世界の x・高さ・z）。v = diveVals の値・(gx, gz, h) = GKの位置と向き。足元の軸から腕を伸ばした先
export function handPos(v, gx, gz, h) {
  const lat = v.shift + GD.REACH * Math.sin(v.tilt), up = v.y + GD.REACH * Math.cos(v.tilt);
  return [gx - Math.sin(h) * lat, Math.max(0.1, up), gz + Math.cos(h) * lat];
}
