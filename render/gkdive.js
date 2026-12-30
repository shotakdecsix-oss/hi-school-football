// GKの飛びつき（見た目だけ。エンジンの位置・判定には触らない）。
// 枠内へ向かうシュートが蹴られた瞬間（EV.SHOT）に、先のコマ（表示は 0.3 秒遅れ）から球の通り道を見積もり、
// GKが通り道の側へ体を倒して腕を伸ばす動きを作る。セーブ（手が球に届く）か失点（指先が届かず通り抜ける）かは、
// エンジンの記録（EV.SAVE・EV.GOAL。先読みで見える）が決める。3Dでは記録が見えないうちも届かない動きにする。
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
  T_LATE: 0.32,     // 失点で球が速いとき、手足が伸びきるまでの最短の秒（球が抜けたあとも動きが続く＝遅れて届かない）
  MISS_LAG: 0.1,    // 失点は、球が通ってからこの秒だけ遅れて伸びきる（一歩遅い。途中で体を引っ込めない）
  // 横っ飛びの脚と腕（2026-12-30）: 球と逆の脚で蹴って伸ばし、球の側の膝は引き上げる。後ろの腕は球の側へ寄せて両手をそろえる
  NEAR_LEG: 0.75, NEAR_KNEE: -1.15, PUSH_LEG: 0.05, PUSH_KNEE: -0.12, PUSH_SPREAD: 0.35, CROSS: 0.24, ARCH: 0.16,
  STEP_MAX: 0.55,   // 正面扱い（横 1m 未満）の寄り（m）
  STEP_MIN: 0.35, LEAN_MIN: 0.3, // 正面扱いで失点のときの、最小の寄り（m）と体の傾き（rad）
  ARM_MIN: 1.9,     // 正面扱いで高さ 0.8m 以上の球へ腕を出す最小の角（rad。0=下げる・π=頭の上）
  // 横っ飛びの形（2026-12-01）: 沈み込み → 踏み切って体が浮く → 横向きに着地 → 寝る → 膝をついて起きる
  T_LOAD: 0.08,     // 踏み切る前に沈む時間（秒。球が着くまでの 3割まで）
  LOAD_Y: 0.09,     // 沈む深さ（m）
  HOP: 0.22,        // 踏み切ったあと、体が浮く高さ（m。飛ぶ途中の最大）
  T_FALL: 0.28,     // 手が球に届いたあと、地面へ落ちるまで（秒）
  Y_LIE: 0.06,      // 寝たときの腰の高さ（m）
  TILT_LAND: 1.42,  // 着地したときの体の傾き（rad）
  PARRY_ARM: 0.6,   // はじくとき、球と逆の腕の角の割合（球の側の腕だけ伸ばす）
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
  const p = { sg, lat, hg, tt, miss, gap, seed: seed | 0, lateral: Lat >= GD.FRONT, ta: miss ? Math.max(tt + GD.MISS_LAG, GD.T_LATE) : tt }; // ta = 動きが最大になる秒（セーブは球の到着に合わせる）
  if (p.lateral) {
    // 足元の軸（横 s・高さ y0）から、指先を伸ばした先が通り道の点（届かないときは gap 手前）に着くように、踏み出し s と倒れる角 θ を決める
    let Lt = Lat, Ht = hg;
    if (gap > 0) { const dx = Lt, dy = Ht - 0.9, d = Math.hypot(dx, dy) || 1, k = Math.max(0, d - gap) / d; Lt = dx * k; Ht = 0.9 + dy * k; }
    const y0 = clamp(0.5 * (Ht - 0.7), 0.05, 0.7);
    const reach = Math.sqrt(Math.max(0.2, GD.REACH * GD.REACH - (Ht - y0) * (Ht - y0)));
    p.shift = clamp(Lt - reach, 0, GD.SHIFT_MAX);
    p.theta = clamp(Math.atan2(Math.max(0.05, Lt - p.shift), Math.max(0.2, Ht - y0)), 0.3, GD.TILT_MAX);
    p.y0 = y0; p.phi = 2.8; p.jump = 0;
  } else { // 正面: 横へは飛ばない。球の側へ一歩寄り、少し体を寄せて腕を出す。低い球は腰を落とす（失点は、手が少し外れる）
    let Ht = hg; if (gap > 0) Ht = hg > 1.1 ? hg - gap : hg + 0.5 * gap;
    const c = clamp((1.0 - hg) / 0.8, 0, 1); // 腰を落とす度合い
    p.shift = clamp(0.4 * Lat + 0.5 * Math.max(0, Lat - 0.35), 0, GD.STEP_MAX);
    p.theta = clamp((Lat - 0.35) * 0.6, 0, 0.35);
    p.crouch = c; p.armX = clamp((Lat - 0.15) * 0.9, 0, 0.7);
    p.phi = Math.max(0.75, Math.acos(clamp((1.435 - 0.35 * c - Ht) / 0.6, -1, 1))); p.y0 = -0.14 * c; p.jump = hg > 1.8 ? 0.2 : 0;
    if (miss) { p.shift = Math.max(p.shift, GD.STEP_MIN); p.theta = Math.max(p.theta, GD.LEAN_MIN); } // 失点は正面でも必ず体ごと動く
    if (hg >= 0.8) p.phi = Math.max(p.phi, GD.ARM_MIN); // 腰より高い球は、両腕を胸の高さより上へ出す
  }
  p.dur = p.ta + GD.T_HOLD + GD.T_UP + 0.1;
  return p;
}

// 飛びつきの動きの度合い a（0=普通・1=最大）。t = 蹴ってからの秒
// 横っ飛び: 反応のあと短く沈み（T_LOAD）、踏み切ってから球が着くまでに、はじめ速く・終わりゆっくり伸びる（体が一枚の板のまま倒れない）
export function diveA(p, t) {
  const t0 = Math.min(GD.T_REACT, 0.25 * p.tt), t1 = Math.max(t0 + 0.12, p.ta - 0.03);
  const hold = p.lateral ? p.ta + GD.T_HOLD : p.ta + (p.miss ? 0.8 : 0.45), up = p.lateral ? GD.T_UP : 0.5;
  if (t < t0) return 0;
  if (t < t1) {
    if (!p.lateral) return sm((t - t0) / (t1 - t0));
    const tl = t0 + Math.min(GD.T_LOAD, 0.3 * (t1 - t0)), u = clamp((t - tl) / Math.max(0.05, t1 - tl), 0, 1);
    return t < tl ? 0.04 * sm((t - t0) / (tl - t0)) : 0.04 + 0.96 * (1 - (1 - u) * (1 - u) * (1 - u)); // 沈む間はわずか・踏み切ったら速く
  }
  if (t < hold) return 1;
  return Math.max(0, 1 - sm((t - hold) / up));
}

// リグへ渡す値（a を掛けたもの）。shift は GKの体の +z 方向の踏み出し（m）・tilt は body.rotation.x・y は root の高さ・arm は腕の角（rotation.z）。
// armB = 球と逆の腕の角（はじくときは低い）。正面扱いのとき: lean = 前かがみ・armX = 球の側の腕を横へ出す角（向き sg つき）・twist = 抜けた球を振り返る胸の回り（rotation.y。失点だけ）
export function diveVals(p, t) {
  const a = diveA(p, t), c = p.lateral ? 0 : p.crouch;
  const look = !p.lateral && p.miss ? sm((t - p.tt - 0.05) / 0.35) : 0;
  const armB = p.parry ? p.phi * GD.PARRY_ARM : p.phi;
  if (!p.lateral) return { a, shift: p.sg * p.shift * a, tilt: p.sg * p.theta * a, y: (p.y0 + p.jump) * a, arm: p.phi, armB,
    leg: 0.15 + 0.45 * c, knee: -0.25 - 0.9 * c, lean: 0.35 * c * a, armX: p.sg * p.armX * a, twist: -p.sg * 0.9 * look * a };
  // 横っ飛び: 沈む → 浮く（踏み切りから球が着くまで弧）→ 球に届いたあと横向きに落ちて寝る → 起きるとき膝を曲げる
  const t0 = Math.min(GD.T_REACT, 0.25 * p.tt), t1 = Math.max(t0 + 0.12, p.ta - 0.03), tl = t0 + Math.min(GD.T_LOAD, 0.3 * (t1 - t0));
  const load = t > t0 && t < t1 ? Math.sin(Math.PI * clamp((t - t0) / Math.max(0.03, 2 * (tl - t0)), 0, 1)) : 0;
  const fly = t > tl && t < p.ta ? Math.sin(Math.PI * clamp((t - tl) / Math.max(0.05, p.ta - tl), 0, 1)) : 0;
  const fall = sm((t - p.ta) / GD.T_FALL), hold = p.ta + GD.T_HOLD, rise = t > hold ? clamp((t - hold) / GD.T_UP, 0, 1) : 0;
  const yAir = p.y0 * (1 - fall) + GD.Y_LIE * fall, tiltAir = p.theta + (Math.max(p.theta, GD.TILT_LAND) - p.theta) * fall;
  // 脚: near＝球の側・far＝蹴る側。沈みは両膝、空中は near の膝を上げて far を伸ばす。着地すると少しゆるみ、起きるとき曲げる
  const air = sm((t - tl) / 0.1) * (1 - 0.6 * fall) * (1 - rise), up = Math.sin(Math.PI * rise);
  const mix = (to) => 0.4 + (to - 0.4) * air, mixK = (to) => -0.5 + (to + 0.5) * air - 0.9 * load - 1.0 * up;
  return { a, shift: p.sg * p.shift * a, tilt: p.sg * Math.min(GD.TILT_MAX, tiltAir) * a, y: (yAir + GD.HOP * fly * Math.min(1, p.tt / 0.3)) * a - GD.LOAD_Y * load,
    arm: p.phi, armB, lean: 0, armX: 0, twist: 0,
    leg: mix(GD.NEAR_LEG) - 0.25 * load, knee: mixK(GD.NEAR_KNEE), legFar: mix(GD.PUSH_LEG) - 0.25 * load, kneeFar: mixK(GD.PUSH_KNEE),
    spread: p.sg * GD.PUSH_SPREAD * air, cross: p.sg * GD.CROSS * (p.parry ? 0.2 : 1) * a, arch: p.sg * GD.ARCH * air * a };
}

// 位置からの見積もり: 通り道の点（GKからの横 lat・高さ hg）が、GKの届く範囲（SAVE_R）の外なら届かない
export function guessMiss(lat, hg) { return Math.hypot(lat, hg - 1.0) > GD.SAVE_R; }

// 描画した腕の骨から球の中心までの距離。3Dモデルの肩・肘・指先を使う。
export function armDistanceSq(ball, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const x = ball.x - a.x, y = ball.y - a.y, z = ball.z - a.z;
  const lengthSq = dx * dx + dy * dy + dz * dz;
  const u = lengthSq > 0 ? clamp((x * dx + y * dy + z * dz) / lengthSq, 0, 1) : 0;
  return (x - u * dx) ** 2 + (y - u * dy) ** 2 + (z - u * dz) ** 2;
}

// 横へ飛びついたときの手の位置（世界の x・高さ・z）。v = diveVals の値・(gx, gz, h) = GKの位置と向き。足元の軸から腕を伸ばした先
export function handPos(v, gx, gz, h) {
  const lat = v.shift + GD.REACH * Math.sin(v.tilt), up = v.y + GD.REACH * Math.cos(v.tilt);
  return [gx - Math.sin(h) * lat, Math.max(0.1, up), gz + Math.cos(h) * lat];
}
