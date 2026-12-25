// 再開（スローイン・ゴールキック・コーナー・フリーキック・ペナルティ）の見せ方（見た目だけ。エンジンの状態・試合の結果には触らない）。
// エンジンは中断（OUT・FOUL・OFFSIDE の記録）から再開（RESTART の記録）まで 5〜11秒、球を場外の止まった所に置き、
// 再開の tick に球を再開位置へ移して（瞬間移動）、蹴る人は規定の位置に立ち、0.8秒後に蹴る。ここでは、記録とコマから再開の種類・位置・蹴る人を
// 推定し、(1) 中断中の球を再開位置へ置く (2) 蹴る人の助走（見た目の位置のずらし）(3) 球の持ち方（スローインの頭上）の計画を作る。
// three・DOM に触らない純粋な部品。座標はエンジンと同じ（x・y=横）。
import { HL, HW, SP, DT } from '../engine/consts.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export const RV = {
  KICK_DELAY: 16,   // 再開の記録から蹴る（球が動く）までの tick（全種類 一定。tools/restartscan.js）
};

// 再開の位置を決める規則（engine/match.js の onBallEvent・callFoul・callOffside と同じ。読んで写しただけ）
// e: OUT [t,3,方向(3=+x 4=-x 5=+y 6=-y),再開するチーム]・FOUL [t,13,反則チーム,反則者,受けた人,x,y,PK]・OFFSIDE [t,12,チーム,選手,x,y]
// f: e の tick のコマ（frameLite 相当: xy・ball）
// 返す: { type, rteam, rx, ry, ad(蹴るチームの攻める向き x の符号) } か null
export function inferRestart(e, f) {
  if (!e || !f) return null;
  const gkx = (team) => f.xy[2 * team * 11]; // そのチームのGKの x（守るゴールの側）
  let type, rteam, rx, ry;
  if (e[1] === 3) { // OUT
    rteam = e[3];
    if (e[2] === 5 || e[2] === 6) { type = SP.THROW; rx = clamp(f.ball[0], -HL + 1, HL - 1); ry = e[2] === 5 ? HW - 0.2 : -(HW - 0.2); }
    else {
      const sx = e[2] === 3 ? 1 : -1;
      if (gkx(rteam) * sx > 0) { type = SP.GKICK; rx = sx * (HL - 5.5); ry = 0; } // 蹴るチームがそのゴールを守る
      else { type = SP.CORNER; rx = sx * (HL - 0.3); ry = f.ball[1] > 0 ? HW - 0.3 : -(HW - 0.3); }
    }
  } else if (e[1] === 13) { rteam = 1 - e[2]; type = e[7] ? SP.PEN : SP.DFK; rx = e[5]; ry = e[6]; }
  else if (e[1] === 12) { rteam = 1 - e[2]; type = SP.FK; rx = e[4]; ry = e[5]; }
  else return null;
  const ad = gkx(rteam) > 0 ? -1 : 1; // 攻める向き: 自陣のゴールの反対
  return { type, rteam, rx, ry, ad };
}

// 蹴る人が立つ位置（engine/brain.js の standSpot と同じ）
export function standSpot(sp, rx, ry, ad) {
  const sx = rx > 0 ? 1 : -1, sy = ry > 0 ? 1 : -1;
  if (sp === SP.THROW) return [rx, ry + sy * 0.5];
  if (sp === SP.GKICK) return [rx + sx * 0.8, ry];
  if (sp === SP.FK || sp === SP.DFK || sp === SP.PEN) return [rx - ad * (sp === SP.PEN ? 1.0 : 0.9), ry];
  return [rx - sx * 0.9, ry - sy * 0.5];
}

// いまのコマで、蹴る人はだれか（蹴るチームの、立つ位置に最も近い選手。GKのゴールキックはGK）
export function takerAt(g, f) {
  if (g.type === SP.GKICK) return g.rteam * 11;
  const s = standSpot(g.type, g.rx, g.ry, g.ad); let bi = -1, bd = 1e9;
  for (let k = 1; k < 11; k++) { const i = g.rteam * 11 + k, d = (f.xy[2 * i] - s[0]) ** 2 + (f.xy[2 * i + 1] - s[1]) ** 2; if (d < bd) { bd = d; bi = i; } }
  return bi;
}

// ───────── 計画（中断の始まり〜蹴るまで）─────────
// 時間は秒（tick×DT）。RV.REL: 再開の記録の tick tR から、蹴る人が球を離す（球が動く）コマ fK までの tick。蹴る瞬間（足が球に当たる・投げる手を離れる）は (fK-1) の時刻
export const RV2 = {
  REL: 15,          // fK = tR + REL（tools/restartscan.js で全種類 15）
  SETTLE: 1.2,      // 中断の始まりから、止まった球を再開位置へ置き直し始めるまでの最短（秒）
  STILL: 0.35,      // 球が止まって（0.8m/s 未満・低い）からこの秒数たったら
  MOVE_V: 7,        // 置き直す球の速さ（m/s）の目安
  MOVE_MIN: 0.5, MOVE_MAX: 3.0, // 置き直しにかける秒
  FORCE: 3.0,       // 球がまだ転がっていても、中断の始まりからこの秒数たったら置き直し始める
  NEAR: 0.35,       // 再開位置からこれ以内なら置き直さない
  BACK_V: 1.5,      // 蹴る人が助走の始点へ下がる速さ（m/s）
  RUN_V: 2.8,       // 助走（走り込み）の目安の速さ
  RUN_MAX: 8,       // ずらしを戻す速さの上限（再開を知るのが遅れたとき）
  READY_R: 1.3,     // 蹴る人が立つ位置からこの距離以内なら「着いた」
  DMAX: { [SP.GKICK]: 1.7, [SP.CORNER]: 3.0, [SP.FK]: 2.6, [SP.DFK]: 2.6, [SP.PEN]: 2.4, [SP.THROW]: 0 }, // 助走の長さ（m）
  RISE: 0.5,        // スローイン: 置いた球を拾って頭の上へ上げるまで（秒）
  WIND: 0.36, SWING: 0.16, // スローイン: 振りかぶりの始まり（投げる時刻の何秒前）・振り抜きの始まり
  HAND_H: 2.08,     // 頭上の球の中心の高さ（描画の中心）
};
const CK_OUT = 34; // コーナーは蹴ったあと、外から戻るまで計画を残す（tick）
const ease = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

export function createRestartView() {
  const s = { plan: null, done: -1 };
  function reset() { s.plan = null; s.done = -1; }
  // 記録とコマから、いまの再開の計画（無ければ null）。log は追記される配列、cur は表示のコマ、frameAt(t) は tick のコマ（無ければ null）
  function track(log, cur, frameAt) {
    let i0 = -1;
    for (let i = log.length - 1, n = 0; i >= 0 && n < 24; i--, n++) { const e = log[i], ty = e[1]; if (e[0] > cur.t + 1) continue; if (ty === 3 || ty === 12 || ty === 13) { i0 = i; break; } if (ty === 1 || ty === 4 || ty === 5) break; } // 新しい出来事から探す（得点・前後半・再開が先ならなし）
    if (i0 < 0) { s.plan = null; return null; }
    const e = log[i0], key = e[0] * 16 + e[1];
    if (key === s.done) { s.plan = null; return null; } // 終わった再開は作り直さない
    let P = s.plan;
    if (!P || P.key !== key) {
      const g = inferRestart(e, frameAt(e[0]) || cur);
      if (!g) { s.plan = null; return null; }
      P = s.plan = { key, tp: e[0], ...g, tR: -1, taker: -1, lock: 0, stand: standSpot(g.type, g.rx, g.ry, g.ad), O: 0, Oh: 0, dO: 0, fadeI: -1, fadeO: 0, b: { ph: 0, still: 0, t0: 0 }, rise: -1, riseT: 0.5, backX: 0, backZ: 0, dead: 0 };
      // 助走の向き（蹴る人から見て後ろ）。コーナーはピッチの外へ・ゴールキックはゴール側・ほかは相手ゴールと反対側
      const sx = g.rx > 0 ? 1 : -1, sy = g.ry > 0 ? 1 : -1;
      let bx, bz;
      if (g.type === SP.CORNER) { bx = sx * 0.5; bz = sy * 0.87; }
      else if (g.type === SP.GKICK) { bx = sx; bz = 0; }
      else { const gx = g.ad * HL - g.rx, gz = -g.ry, d = Math.hypot(gx, gz) || 1; bx = -gx / d; bz = -gz / d; }
      const L = Math.hypot(bx, bz) || 1; P.backX = bx / L; P.backZ = bz / L;
      let D = RV2.DMAX[g.type] || 0; // ピッチの外へ出ない長さにする
      const lim = (v, d, h) => (d > 0 ? Math.max(0, (h - 0.6 - v)) / d : d < 0 ? Math.max(0, (v + h - 0.6)) / -d : 1e9);
      if (g.type !== SP.CORNER) D = Math.min(D, lim(P.stand[0], P.backX, HL), lim(P.stand[1], P.backZ, HW));
      // コーナー: エンジンの立つ位置は球の内側なので、描画だけ球の外側（タッチライン側）へ移す（w = 0〜1 の割合）
      P.shiftX = g.type === SP.CORNER ? g.rx + sx * 0.2 - P.stand[0] : 0; P.shiftZ = g.type === SP.CORNER ? g.ry + sy * 0.75 - P.stand[1] : 0; P.w = 0; P.dw = 0;
      P.D = D;
      if (g.type === SP.THROW) { // スローインの蹴る人は、エンジンの規則（ボールが出た位置に最も近い味方の外野手）で、中断の始まりに決まる
        const f = frameAt(e[0]) || cur; let bi = -1, bd = 1e9;
        for (let k = 1; k < 11; k++) { const i = g.rteam * 11 + k, d = (f.xy[2 * i] - g.rx) ** 2 + (f.xy[2 * i + 1] - g.ry) ** 2; if (d < bd) { bd = d; bi = i; } }
        P.taker = bi; P.lock = 1;
      }
    }
    // 再開の記録（先読み）: あれば蹴る人・時刻が決まる
    P.tR = -1;
    for (let i = i0 + 1; i < log.length; i++) { const r = log[i]; if (r[1] === 11) { P.tR = r[0]; if (P.taker !== r[3]) { if (P.taker >= 0 && P.lock) { P.fadeI = P.taker; P.fadeO = P.O; P.O = 0; P.Oh = 0; } P.taker = r[3]; P.lock = 1; P.rise = -1; } break; } if (r[1] === 1 || r[1] === 4 || r[1] === 5) { s.done = P.key; s.plan = null; return null; } }
    if (P.tR >= 0) { P.tKick = (P.tR + RV2.REL - 1) * DT; P.fK = P.tR + RV2.REL; if (cur.t > P.fK + (P.type === SP.CORNER ? CK_OUT : 8)) { s.done = P.key; s.plan = null; return null; } }
    else { if (cur.t > P.tp + 420) { s.done = P.key; s.plan = null; return null; } P.tKick = -1; P.fK = -1; }
    if (!P.lock) P.taker = takerAt(P, cur);
    return P;
  }
  // 蹴る人（エンジンの位置 tx, tz）の見た目のずらし（後ろへ O m）。着いたら助走の始点まで下がり、再開が分かったら走り込んで蹴る瞬間に 0
  function runup(P, time, dt, tx, tz) {
    P.dO = 0;
    if (P.type === SP.CORNER) { // 外側への移し: 近づいたら入り、蹴ったあと戻る
      const close = Math.hypot(tx - P.stand[0], tz - P.stand[1]) < 4, after = P.tKick >= 0 && time > P.tKick + 0.3, w0 = P.w;
      P.w = clamp(w0 + (after ? -dt / 1.0 : close || P.tKick >= 0 ? dt / 0.9 : -dt / 0.9), 0, 1);
      P.dw = dt > 0 ? (P.w - w0) / dt : 0;
    }
    if (P.fadeI >= 0) { P.fadeO = Math.max(0, P.fadeO - RV2.RUN_MAX * dt); if (P.fadeO <= 0) P.fadeI = -1; }
    const D = P.D, O0 = P.O;
    if (!(D > 0.2)) { P.O = 0; return; }
    const near = Math.hypot(tx - P.stand[0], tz - P.stand[1]) < RV2.READY_R;
    if (near) P.lock = 1;
    let want = P.O;
    if (P.tKick >= 0) {
      const Tk = P.tKick - time, Tr = clamp(P.Oh / RV2.RUN_V, 0.3, 1.1);
      if (Tk <= 0) want = 0;
      else if (Tk < Tr) want = P.Oh * (1 - ease(1 - Tk / Tr)); // 走り込み: 始点から 0 へ（初めはゆっくり・蹴る瞬間に 0）
      else want = P.O < D && near ? Math.min(D, P.O + RV2.BACK_V * dt) : P.O; // まだ時間があるあいだ下がり続ける
    } else want = near ? Math.min(D, P.O + RV2.BACK_V * dt) : Math.max(0, P.O - RV2.BACK_V * dt);
    P.O = want >= P.O ? want : Math.max(want, P.O - RV2.RUN_MAX * dt);
    if (P.tKick < 0 || P.tKick - time >= clamp(P.Oh / RV2.RUN_V, 0.3, 1.1)) P.Oh = P.O; // 下がっている間の最大（走り込みの始点）
    P.dO = dt > 0 ? (P.O - O0) / dt : 0;
  }
  // スローインの構えの値（0〜1）: rise=腕を上げる・wind=振りかぶり（後ろへ引く）・swing=振り抜き・rel=投げたあと腕が戻る
  function throwVals(P, time) {
    const out = P.tv || (P.tv = { rise: 0, wind: 0, swing: 0, rel: 0, fwd: 0.12, h: RV2.HAND_H });
    out.rise = P.rise >= 0 ? ease((time - (P.rise + P.riseT - RV2.RISE)) / RV2.RISE) : 0; // 球が手に着く RISE 秒前から腕を上げる out.wind = out.swing = out.rel = 0; out.fwd = 0.12; out.h = RV2.HAND_H;
    if (P.tKick >= 0) {
      const t = time - P.tKick;
      if (t > -RV2.WIND && t <= -RV2.SWING) { const a = ease((t + RV2.WIND) / (RV2.WIND - RV2.SWING)); out.wind = a; out.fwd = 0.12 - 0.27 * a; out.h = RV2.HAND_H - 0.1 * a; }
      else if (t > -RV2.SWING && t <= 0) { const b = ease((t + RV2.SWING) / RV2.SWING); out.wind = 1 - b; out.swing = b; out.fwd = -0.15 + 0.9 * b; out.h = RV2.HAND_H - 0.1 - 0.45 * b; }
      else if (t > 0) { out.swing = 1; out.rel = ease(t / 0.3); out.fwd = 0.75; out.h = RV2.HAND_H - 0.55; }
    }
    return out;
  }
  // 中断・構え・再開待ちの間の描画の球（見た目だけ）。無ければ null（ballview の通常の描画）。
  // c: { bs: 描画の球の状態（x, y, h, vx, vy）, ex, ey: エンジンの球, tx, tz, th: 蹴る人の描画の位置・向き, lift: 描画の球の中心 − エンジンの基準の高さ, BALL_R }
  // 返す: { x, y, h } 球の中心（エンジンと同じ基準の高さ）。蹴る瞬間（tKick）の手前まで。
  function ball(P, time, dt, c) {
    const b = P.b, R = c.BALL_R;
    if (P.tKick >= 0 && time >= P.tKick) return null; // 蹴った（投げた）: あとは ballview が、いまの位置からエンジンの球へつなぐ
    const tp = P.tp * DT, tR = P.tR >= 0 ? P.tR * DT : 1e9;
    // 球を再開位置へ置く（止まってから）: 蹴る人が立つ位置の前の、球の再開位置。再開の tick からはエンジンの球そのもの
    const sx = P.tR >= 0 && time >= (P.tR + 1) * DT ? c.ex : P.rx, sy = P.tR >= 0 && time >= (P.tR + 1) * DT ? c.ey : P.ry;
    if (b.ph === 0) {
      if (time < tp + RV2.SETTLE && time < tR - 0.1) return null;
      const still = Math.hypot(c.bs.vx, c.bs.vy) < 0.8 && c.bs.h < R + 0.2;
      b.still = still ? b.still + dt : 0;
      const D = Math.hypot(c.bs.x - sx, c.bs.y - sy), late = time >= tR - 0.1;
      if (!late && b.still < RV2.STILL && time < tp + RV2.FORCE) return null;
      if (D < RV2.NEAR) b.ph = 2;
      else { b.ph = 1; b.t0 = time; b.x0 = c.bs.x; b.y0 = c.bs.y; b.h0 = c.bs.h; b.T = late ? 0.3 : clamp(D / RV2.MOVE_V, RV2.MOVE_MIN, RV2.MOVE_MAX); b.A = Math.min(1.1, 0.06 * D); }
    }
    if (b.ph === 1) {
      const u = (time - b.t0) / b.T;
      if (u >= 1) b.ph = 2;
      else { const e = ease(u); return { x: b.x0 + (sx - b.x0) * e, y: b.y0 + (sy - b.y0) * e, h: R + (b.h0 - R) * (1 - e) + b.A * Math.sin(Math.PI * u) }; }
    }
    if (P.type === SP.THROW) { // スローイン: 置いた球を拾って頭の上へ（立つ位置に着いたら。再開が近ければ着く前でも）
      if (P.rise < 0) {
        const near = Math.hypot(c.tx - P.stand[0], c.tz - P.stand[1]) < RV2.READY_R;
        if (near || time >= tR - 0.1) { P.rise = time; P.riseT = RV2.RISE; b.x0 = sx; b.y0 = sy; b.h0 = R; b.A = 0; }
      }
      if (P.rise >= 0) {
        const v = throwVals(P, time), hx = c.tx + Math.cos(c.th) * v.fwd, hz = c.tz + Math.sin(c.th) * v.fwd, hh = v.h - c.lift, e = ease((time - P.rise) / P.riseT);
        return { x: b.x0 + (hx - b.x0) * e, y: b.y0 + (hz - b.y0) * e, h: b.h0 + (hh - b.h0) * e };
      }
    }
    return { x: sx, y: sy, h: R };
  }
  return { track, runup, ball, throwVals, reset, plan: () => s.plan };
}
