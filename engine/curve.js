// E3-b: カーブのキック（特性「カーブ」を持つ選手だけ）。回転を与え、同じ ball.js の物理（stepBall）で狙いの角度を補正して終点を目標に合わせる。
// 見込みの式 = 実行の式: 補正の計算も、飛んでいる球の予測（brain.js predictBall）も、実際に球を動かす stepBall。特性なしの選手は回転 0（従来と同じ）。
import { stepBall } from './ball.js';
import { DT, BALL_R, F_B, dirOf } from './consts.js';
import { TRAIT_BIT } from '../data/traits.js';
import { atan2, cos, sin, clamp } from './core/math.js';
const sqrt = Math.sqrt;

export const K_CURVE = 1;       // 0 で従来に戻る（回転をかけない）
export const CV_W0 = 60;        // 回転の基準（rad/s。能力 10・利き足のとき。約10回転/秒）。秒速25mで横に約8m/s²（終点を合わせるため、途中で 1〜2m 弧を描く）
export const CV_MIN_D = 12;     // これより近い蹴りは曲げない（m）
export const CV_SIG = 0.55;     // E3-b2: 特性ありの利き足のカーブは、狙いの散らばり（角度・速さ）がこの倍率に小さくなる（0 以外。1 で効かない）。逆足は 1+1.5(1−weak) 倍悪くなる
export const CV_GKD = 14;        // E3-b2: 回転のある球（|ws|>10）への GK の反応の遅れに足す tick（曲がる球は読みにくい。0 で従来）
export const CV_AIM = 0.4;      // E3-b2: 特性ありの直接FKは、ポストからの狙いの余裕（普通は 0.35〜1.7m）がこの倍率になる（1 で従来）
export const CV_NOISE = 0.06;   // 回転量の誤差（相対。逆足は weak が低いほど大きく）
const CV = new Float64Array(10); // 作業用（状態ではない）

// 回転 ws で、(bx,by,bz) から目標 (dx,dy) へ水平 v0・鉛直 vz で蹴ったとき、終点が目標に着くように狙いを回す角（rad）
export function curveAim(bx, by, bz, dx, dy, v0, vz, ws, wd = null) { // wd: 風（E3-f。bx,by と同じ座標系の [wx, wy]。null は無風）
  const ex = dx - bx, ey = dy - by, D = sqrt(ex * ex + ey * ey), ux = ex / D, uy = ey / D, a0 = atan2(ey, ex);
  let psi = 0;
  for (let it = 0; it < 4; it++) {
    const a = a0 + psi;
    CV[0] = bx; CV[1] = by; CV[2] = bz; CV[3] = cos(a) * v0; CV[4] = sin(a) * v0; CV[5] = vz; CV[6] = bx; CV[7] = by; CV[8] = ws; CV[9] = 0;
    let lat = 0;
    for (let n = 0; n < 240; n++) {
      stepBall(CV, 0, DT, false, false, null, undefined, wd);
      const s = (CV[0] - bx) * ux + (CV[1] - by) * uy;
      lat = -(CV[0] - bx) * uy + (CV[1] - by) * ux;
      if (s >= D || (n > 3 && CV[2] <= BALL_R + 1e-6)) break;
    }
    psi -= lat / D;
  }
  return clamp(psi, -0.6, 0.6);
}

// 蹴る前の見込み = 実行の式（E3-b2）。特性ありの選手（利き足あり・D≥CV_MIN_D）が (tx,ty) へ蹴るときの、回転 W・狙いの回転角 psi・散らばりの倍率 sig を返す（使えないなら null）。
// 回転の向きは「ゴール中心へ向かう向き」（中央付近は利き足の自然な向き）。利き足と同じ向きなら全量、逆の向きは逆足で weak に応じて量が減り散らばりが増える。
// v0・vz は蹴りの水平初速・鉛直初速（浮き球は lobPlan）。memo=true なら (D, W) で終点の補正角をキャッシュする（純粋関数。浮き球の見込みで何度も呼ぶため）。
const CP = { W: 0, psi: 0, sig: 1, nat: true };
const psiMemo = new Map();
const WL = new Float64Array(2); // 作業用（風を蹴る向きの座標に直した値。使う直前に毎回書く）
export function curvePlan(m, i, bx, by, tx, ty, q, v0, vz, memo) {
  if (!(K_CURVE > 0) || !(m.trt[i] & TRAIT_BIT.curve) || m.foot[i] === 0) return null;
  const ex = tx - bx, ey = ty - by, D = Math.sqrt(ex * ex + ey * ey);
  if (D < CV_MIN_D) return null;
  const dir = dirOf(m.N, m.team[i]), want = Math.abs(by) > 2 ? (by > 0 ? -dir : dir) : m.foot[i];
  const nat = want === m.foot[i], w = nat ? 1 : m.weakF[i];
  const W = K_CURVE * CV_W0 * clamp(0.7 + 0.03 * (q - 10), 0.45, 1.25) * (nat ? 1 : 0.5 + 0.5 * w) * want;
  let psi;
  if (memo) {
    let wk = 0, wl = null; // 風のある試合（E3-f）: 蹴る向きに沿う風・左向きの風（0.25m/s 刻み）も覚える鍵に入れる（風なしは従来の鍵と同じ）
    if (m.wd) { const ux = ex / D, uy = ey / D, wa = Math.round((m.wd[0] * ux + m.wd[1] * uy) * 4), wc = Math.round((-m.wd[0] * uy + m.wd[1] * ux) * 4); wk = (wa + 256) * 512 + wc + 256 + 1; WL[0] = wa / 4; WL[1] = wc / 4; wl = WL; }
    const key = wk * 1048576 + Math.round(D * 2) * 1024 + Math.round(W) + 512; psi = psiMemo.get(key);
    if (psi === undefined) { psi = curveAim(0, 0, BALL_R, Math.round(D * 2) / 2, 0, v0, vz, Math.round(W), wl); psiMemo.set(key, psi); }
  }
  else psi = curveAim(bx, by, m.F[F_B + 2], tx, ty, v0, vz, W, m.wd);
  CP.W = W; CP.psi = psi; CP.nat = nat; CP.sig = nat ? CV_SIG : CV_SIG * (1 + 1.5 * (1 - w));
  return CP;
}
