// ボール物理（メートル・秒）。重力・空気抵抗・バウンド・転がり抵抗。ゴール／場外の判定もここで行う。
import { BALL_R, HL, HW, GOAL_HW, GOAL_H } from './consts.js';

const G = 9.80665; // 重力 (m/s²)
const C_AIR = 0.0135; // 空気抵抗の係数 (1/m)。加速度 = -C·|v|·v
export const K_ROLL = 0.5; // 転がり抵抗 (1/s)。芝の上を20m/sで転がすと約40mで止まる
const E_BOUNCE = 0.6; // バウンドの反発
const BOUNCE_H = 0.75; // バウンドのとき水平の速さが残る割合（芝との摩擦。v19: 0.9→0.75）
// 回転（E3-a）。マグヌス効果: 加速度 = K_MG × (ω × v)。ω = 横回転 ws（鉛直軸）＋ 縦回転 wt（水平で進行方向に直角な軸。+ = トップスピン＝下へ落ちる）。
// K_MG = ρ·A·r / (2m) ≒ 0.0058（空気 1.2・ボール半径 0.11m・質量 0.43kg）。秒速 25m・回転 60rad/s（約10回転/秒）で横 約 8.7m/s²（1秒で 約4m 曲がる）。
// 回転は空中で K_SPIN_DEC（1/s）ずつ減る。地面に着く（バウンド）と SPIN_BOUNCE 倍・転がり出したら 0。回転が 0 の球は従来と同じ計算（このブロックを通らない）
export const K_MG = 0.0058, K_SPIN_DEC = 0.15, SPIN_BOUNCE = 0.5;
const SUB = 4; // 1tickを何分割して積分するか（高速のボールが選手をすり抜けないように）
// ゴールの枠（v55 B8）: 2本のポストとクロスバーを、半径 POST_RAD の棒として、ボールの中心との距離が BALL_R + POST_RAD 以下で当たる（連続で調べる＝速いシュートがすり抜けない）。
// 当たると、枠の法線方向は POST_E 倍で跳ね返り、接線方向は POST_T 倍に落ちる。GOAL_HW・GOAL_H はゴールの内側の幅・高さ（ポストの内面）なので、棒の中心はその外側 POST_RAD。
const POST_RAD = 0.06, POST_E = 0.6, POST_T = 0.9, POST_Y = GOAL_HW + POST_RAD, BAR_Z = GOAL_H + POST_RAD, POST_RR = BALL_R + POST_RAD;
// 平面の点 (ax, ay) → (bx, by) を動くボール（半径 POST_RR の円）が、点 (cx, cy) の棒に最初に当たる位置の割合 u（0〜1）。当たらない・離れていく動きなら -1
function sweep(ax, ay, bx, by, cx, cy) {
  const dx = bx - ax, dy = by - ay, fx = ax - cx, fy = ay - cy;
  const a = dx * dx + dy * dy, c = fx * fx + fy * fy - POST_RR * POST_RR;
  if (a < 1e-12) return -1;
  const b = fx * dx + fy * dy;
  if (c <= 0) return b < 0 ? 0 : -1; // すでに触れている: 向かっているときだけ当たり
  const disc = b * b - a * c;
  if (b >= 0 || disc < 0) return -1;
  const u = (-b - Math.sqrt(disc)) / a;
  return u >= 0 && u <= 1 ? u : -1;
}

// stepBall の戻り値
export const BALL_EV = { NONE: 0, GOAL_PX: 1, GOAL_NX: 2, OUT_PX: 3, OUT_NX: 4, OUT_PY: 5, OUT_NY: 6 };

// F[o..o+5] = x, y, z, vx, vy, vz を h 秒ぶん進める。ラインを越えたらそこで止めて種類を返す。
// dead=true（v39）: 外へ出たあとの転がり。ゴールライン・タッチラインの判定をせず、広告板（ゴールラインの外 5m・タッチラインの外 3m）で止める。
// 外れたシュートがラインの上で止まって入ったように見えるのを防ぐ（ボールが外へ転がっていく）
const DEAD_BX = 5, DEAD_BY = 3;
// post が 1 のとき、ゴールの枠（ポスト・バー）に当たって跳ね返る（v55）。hits（Int32Array(2) 任意）には当たった数を足す [0]=ポスト [1]=バー（計測用。状態ではない）
// kr（E3-e）: 転がり抵抗の係数。省略は K_ROLL（晴れ）。雨の試合は m.kr（geom.js K_WET_ROLL）
// wd（E3-f）: 風 [wx, wy]（m/s。Float64Array(2)）。空気抵抗は「球の速度 − 風」で計算する。null は無風（従来と同じ。0 の風も同じ値）。風は水平のみ・空中のみ（転がる球は受けない）
export function stepBall(F, o, h, dead = false, post = false, hits = null, kr = K_ROLL, wd = null) {
  let x = F[o], y = F[o + 1], z = F[o + 2], vx = F[o + 3], vy = F[o + 4], vz = F[o + 5];
  let ws = F[o + 8] || 0, wt = F[o + 9] || 0; // 回転（短い作業用の配列では 0）
  const dt = h / SUB, wx = wd ? wd[0] : 0, wy = wd ? wd[1] : 0;
  let ev = BALL_EV.NONE;
  for (let s = 0; s < SUB; s++) {
    const x0 = x, y0 = y, z0 = z;
    if (z <= BALL_R + 1e-9 && vz <= 0) {
      // 地面を転がる
      const f = 1 - kr * dt;
      vx *= f; vy *= f; vz = 0; z = BALL_R; ws = 0; wt = 0;
      if (vx * vx + vy * vy < 0.0004) { vx = 0; vy = 0; }
    } else {
      // 空中
      const rx = vx - wx, ry = vy - wy;
      const k = C_AIR * Math.sqrt(rx * rx + ry * ry + vz * vz);
      vx -= k * rx * dt;
      vy -= k * ry * dt;
      vz -= (G + k * vz) * dt;
      if (ws !== 0 || wt !== 0) { // マグヌス: a = K_MG·(ws·(−vy, vx, 0) + wt·(vx·vz, vy·vz, −vh²)/vh)
        const vh2 = vx * vx + vy * vy, vh = Math.sqrt(vh2);
        const ax = -K_MG * ws * vy, ay = K_MG * ws * vx; // 横回転（速度の左向き）
        if (vh > 1e-6) { const q = K_MG * wt / vh; vx += (ax + q * vx * vz) * dt; vy += (ay + q * vy * vz) * dt; vz -= K_MG * wt * vh * dt; } else { vx += ax * dt; vy += ay * dt; }
        const dec = 1 - K_SPIN_DEC * dt; ws *= dec; wt *= dec;
      }
    }
    x += vx * dt; y += vy * dt; z += vz * dt;
    if (post && !dead && (x > HL - 0.5 || x < -HL + 0.5) && z < BAR_Z + 0.3 && (y < POST_Y + 0.3 && y > -POST_Y - 0.3)) {
      const xg = x > 0 ? HL : -HL;
      // ポスト（縦の棒。平面 x-y。高さ BAR_Z まで）
      let bu = 2, bk = 0, cy = 0;
      if (z0 < BAR_Z && z < BAR_Z + POST_RR) {
        for (const sy of [-POST_Y, POST_Y]) { const u = sweep(x0, y0, x, y, xg, sy); if (u >= 0 && u < bu) { bu = u; bk = 1; cy = sy; } }
      }
      // クロスバー（横の棒。平面 x-z。ポストの間）
      if ((y < POST_Y && y > -POST_Y) || (y0 < POST_Y && y0 > -POST_Y)) { const u = sweep(x0, z0, x, z, xg, BAR_Z); if (u >= 0 && u < bu) { bu = u; bk = 2; } }
      if (bk && hits && vx * vx + vy * vy + vz * vz > 25) hits[bk - 1]++; // 数えるのは秒速 5m 以上の当たりだけ（シュート・クロス。ゆっくり転がって触れただけは数えない）
      if (post === 2) { /* 数えるだけ */ } // 測定用（入力 post: 2）: 当たりを数えるだけで、動きは変えない（従来の動きで、枠に当たる数を測る）
      else if (bk === 1) { // 平面 x-y で反射
        const px = x0 + (x - x0) * bu, py = y0 + (y - y0) * bu, nx0 = px - xg, ny0 = py - cy, nl = Math.sqrt(nx0 * nx0 + ny0 * ny0) || 1, nx = nx0 / nl, ny = ny0 / nl;
        const vn = vx * nx + vy * ny, tx = vx - vn * nx, ty = vy - vn * ny;
        vx = POST_T * tx - POST_E * vn * nx; vy = POST_T * ty - POST_E * vn * ny;
        x = xg + nx * POST_RR + vx * dt * (1 - bu); y = cy + ny * POST_RR + vy * dt * (1 - bu);
      } else if (bk === 2) { // 平面 x-z で反射
        const px = x0 + (x - x0) * bu, pz = z0 + (z - z0) * bu, nx0 = px - xg, nz0 = pz - BAR_Z, nl = Math.sqrt(nx0 * nx0 + nz0 * nz0) || 1, nx = nx0 / nl, nz = nz0 / nl;
        const vn = vx * nx + vz * nz, tx = vx - vn * nx, tz = vz - vn * nz;
        vx = POST_T * tx - POST_E * vn * nx; vz = POST_T * tz - POST_E * vn * nz;
        x = xg + nx * POST_RR + vx * dt * (1 - bu); z = BAR_Z + nz * POST_RR + vz * dt * (1 - bu);
      }
    }
    if (z < BALL_R) {
      z = BALL_R;
      if (vz < 0) {
        vz = -vz * E_BOUNCE;
        if (vz < 0.8) vz = 0;
        vx *= BOUNCE_H; vy *= BOUNCE_H; ws *= SPIN_BOUNCE; wt *= SPIN_BOUNCE;
      }
    }
    if (dead) {
      if (x > HL + DEAD_BX || x < -HL - DEAD_BX) { x = x > 0 ? HL + DEAD_BX : -HL - DEAD_BX; vx = 0; }
      if (y > HW + DEAD_BY || y < -HW - DEAD_BY) { y = y > 0 ? HW + DEAD_BY : -HW - DEAD_BY; vy = 0; }
      continue;
    }
    if (x > HL || x < -HL) {
      // ゴールライン越え。ラインを通った地点の高さと横位置でゴールか場外かを決める
      const xe = x > 0 ? HL : -HL, u = (xe - x0) / (x - x0);
      const yc = y0 + (y - y0) * u, zc = z0 + (z - z0) * u;
      ev = yc > -GOAL_HW && yc < GOAL_HW && zc < GOAL_H
        ? (x > 0 ? BALL_EV.GOAL_PX : BALL_EV.GOAL_NX)
        : (x > 0 ? BALL_EV.OUT_PX : BALL_EV.OUT_NX);
      break;
    }
    if (y > HW || y < -HW) { ev = y > 0 ? BALL_EV.OUT_PY : BALL_EV.OUT_NY; break; }
  }
  F[o] = x; F[o + 1] = y; F[o + 2] = z; F[o + 3] = vx; F[o + 4] = vy; F[o + 5] = vz;
  if (F.length > o + 9) { F[o + 8] = ws; F[o + 9] = wt; }
  return ev;
}
