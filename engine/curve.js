// E3-b: カーブのキック（特性「カーブ」を持つ選手だけ）。回転を与え、同じ ball.js の物理（stepBall）で狙いの角度を補正して終点を目標に合わせる。
// 見込みの式 = 実行の式: 補正の計算も、飛んでいる球の予測（brain.js predictBall）も、実際に球を動かす stepBall。特性なしの選手は回転 0（従来と同じ）。
import { stepBall } from './ball.js';
import { DT, BALL_R } from './consts.js';
import { atan2, cos, sin, clamp } from './core/math.js';
const sqrt = Math.sqrt;

export const K_CURVE = 1;       // 0 で従来に戻る（回転をかけない）
export const CV_W0 = 60;        // 回転の基準（rad/s。能力 10・利き足のとき。約10回転/秒）。秒速25mで横に約8m/s²（終点を合わせるため、途中で 1〜2m 弧を描く）
export const CV_MIN_D = 12;     // これより近い蹴りは曲げない（m）
export const CV_NOISE = 0.06;   // 回転量の誤差（相対。逆足は weak が低いほど大きく）
const CV = new Float64Array(10); // 作業用（状態ではない）

// 回転 ws で、(bx,by,bz) から目標 (dx,dy) へ水平 v0・鉛直 vz で蹴ったとき、終点が目標に着くように狙いを回す角（rad）
export function curveAim(bx, by, bz, dx, dy, v0, vz, ws) {
  const ex = dx - bx, ey = dy - by, D = sqrt(ex * ex + ey * ey), ux = ex / D, uy = ey / D, a0 = atan2(ey, ex);
  let psi = 0;
  for (let it = 0; it < 4; it++) {
    const a = a0 + psi;
    CV[0] = bx; CV[1] = by; CV[2] = bz; CV[3] = cos(a) * v0; CV[4] = sin(a) * v0; CV[5] = vz; CV[6] = bx; CV[7] = by; CV[8] = ws; CV[9] = 0;
    let lat = 0;
    for (let n = 0; n < 240; n++) {
      stepBall(CV, 0, DT);
      const s = (CV[0] - bx) * ux + (CV[1] - by) * uy;
      lat = -(CV[0] - bx) * uy + (CV[1] - by) * ux;
      if (s >= D || (n > 3 && CV[2] <= BALL_R + 1e-6)) break;
    }
    psi -= lat / D;
  }
  return clamp(psi, -0.6, 0.6);
}
