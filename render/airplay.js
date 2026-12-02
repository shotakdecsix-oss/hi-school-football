// 空中の球を触る動き（見た目だけ。エンジンの球の位置・判定・試合の結果には触らない）。
// ヘディング（跳ぶ・立ったまま・かがむ）・胸で当てる・頭で受ける・空中の競り合い（相手も跳ぶ）。
// 先読みのコマ（表示より約0.25秒先）で「本当に触ったか」（球の速さが変わった・保持した）を確かめてから動く。
// 届かない高さの球・自分で蹴り上げた球には跳ばない（前は、球が 1.1m より上で 0.9m 以内なら跳んでいた）。
// 人形は頭が大きい（looks.js の HEAD_K）ので、球の中心が頭の中心の少し下（額〜顔の前）に来るように跳ぶ・かがむ。
// こうすると跳ぶ高さは、現実の額の高さ（身長177cm で約1.66m）との差と同じになる（球の中心 2.0m で 約0.34m）。
// エンジンの空中の競り合いの勝者はコマ・記録に無い（通り道に最も近い選手が勝者なのは 61%）ので、競り合いでは
// 両チームの1人ずつが跳び、どちらの頭も「触れる距離の少し手前」まで寄せる（勝者を決めつけない）。
// three・DOM に触らない純粋な部品。座標はエンジンと同じ（x・z=横・h=球の中心の高さ。地面で BALL_R）。
import { DT, HL, HW, BALL_R } from '../engine/consts.js';

export const AP = {
  DV: 3.5,          // 球の水平の速さがこれ（m/s）より変わったら「触った」（view3d.js の lookKick と同じ）
  CTRL: 1.0,        // 競り合いでない接触: 球の通り道からこれ（m）以内の最寄りの選手（エンジンの R_CTRL 0.8＋余裕）
  DUEL: 1.9,        // 空中の競り合い: 両チームの選手が通り道からこれ以内（エンジンの R_AIR 1.8＋余裕。球が Z_AIR より上）
  Z_AIR: 0.9,       // エンジンの空中の競り合いが起きる高さ（球の中心）
  H_CHEST: 1.05,    // 球の中心の高さ（体の縦の倍率 1 のとき）。これより上は胸か頭（下は足のボレー＝view3d.js の lookKick）
  H_HEAD: 1.42,     // これより上は頭（胸・ももで受けるのは view3d.js の lookTrap）
  HEAD_C: 1.86,     // 人形の頭の中心の高さ（倍率 1・立ったまま。骨盤0.88＋腰0.10＋首0.55＋頭0.11×HEAD_K）
  HEAD_R: 0.52,     // 頭で触るときの、頭の中心から描画の球の中心までの距離（頭の前の半径 0.315 ＋ 描画の球の半径 0.198）
  V_HI: -0.11,      // 頭の中心から見た球の中心の高さ: これより上の球は跳ぶ（額〜顔の前で当てる）
  V_LO: -0.27,      // これより下の球はかがむ（顔の下のほうで当てる）
  CHEST_C: 1.22,    // 胸の中心の高さ（倍率 1）
  CHEST_R: 0.33,    // 胸で触るときの、胸の中心から描画の球の中心までの前への距離
  BR: 0.198,        // 描画の球の半径（view3d.js の BR = 0.11×ballScale）
  JUMP_MAX: 0.55,   // 跳ぶ高さの上限（m）
  SQUAT_MAX: 0.18,  // 膝を曲げて頭を下げる上限（m）
  SHIFT_MAX: 0.5,   // 体を球の側へ寄せる上限（m。跳ぶ・踏み出す）
  LEAN_MAX: 0.3,    // 体を球の側へ傾ける上限（rad）
  GAP_DUEL: 0.08,   // 競り合い: 両方の頭（胸）を、触れる距離からこれだけ離す（どちらが触ったかを決めつけない）
  GAP_RIVAL: 0.4,   // 受けた選手と競った相手: 頭を触れる距離からこれだけ離す（触っていないのに触ったように見せない）
  RIVAL_J: 0.9,     // 競って負ける側の跳ぶ高さの割合
  RIVAL_SEP: 1.2,   // 受けた選手と競った相手の頭の中心を、触ったあとこれ（m）以上離す（受けた頭から落ちる球に頭を入れない）
  T_LAND: 0.2,      // 着地で膝を曲げて受ける時間（秒）
  G: 9.8,
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
// 前へ振る（頭で受けるときは引く）動き: 触る時刻からの秒 tau の値（0〜1）。競って負ける側は少し遅れる
const snapAt = (tau, role) => Math.sin(Math.PI * clamp((tau + 0.11 - (role === 'rival' ? 0.05 : 0)) / 0.22, 0, 1)); // 触る瞬間に最大
// 体の向きの前へ傾ける角度（pitch）と頭を下げる角度（nod）の、振る動きの分（触る前の反りは除く）
const snapPN = (head, trap, sn, rival) => { const k = trap ? -0.35 : rival ? 0.3 : 1; return head ? [0.12 * k * sn, 0.3 * k * sn] : [0.1 * k * sn, 0.1 * k * sn]; }; // 競って負ける側は小さく

// 先読みの3コマ（F0・F1・F2 = tick E−2・E−1・E。frameLite の形）で、空中の球に触ったか。
// 触った（速さが変わった）なら E−1 のコマの球の位置で、受けた（E で保持）なら E の tick の途中で触れている。
// 返す: null か { tc: 触る時刻（試合の秒）, h: 球の中心の高さ, bx, bz: 触る球の位置, trap: 受けたか, ox, oz: 出ていく向き,
//   list: [{ i: 選手, role }] }。role: 'hit'＝触った（競り合いでない）・'duel'＝競り合い（両チームの1人ずつ）・
//   'trap'＝頭で受けた・'rival'＝受けた選手と競った相手（触らない）
// syOf(i): 選手 i の体の縦の倍率（人形の大きさ。無ければ 1）
export function airTouch(F0, F1, F2, syOf = () => 1) {
  if (!F0 || !F1 || !F2 || F1.own >= 0) return null; // E−1 で誰かが持っている＝蹴った・運んだ（view3d.js の lookKick）
  const B0 = F0.ball, B1 = F1.ball, B2 = F2.ball;
  const v1x = (B1[0] - B0[0]) / DT, v1z = (B1[1] - B0[1]) / DT, v2x = (B2[0] - B1[0]) / DT, v2z = (B2[1] - B1[1]) / DT;
  if (Math.hypot(v1x, v1z) > 45 || Math.hypot(v2x, v2z) > 45) return null; // 置き直し（再開・前後半）
  const bx = B1[0], bz = B1[1], h = B1[2];
  if (h <= AP.Z_AIR || Math.abs(bx) > HL || Math.abs(bz) > HW) return null; // 低い球・場外（広告板やゴールの網で止まった球）
  const trap = F2.own >= 0;
  if (trap) { if (F2.own === 0 || F2.own === 11 || Math.hypot(v1x, v1z) <= 3) return null; } // GK は view3d.js の lookGK
  else if (Math.hypot(v2x - v1x, v2z - v1z) <= AP.DV) return null; // 速さが変わらない＝誰も触っていない（届かない高さ・通り過ぎる球）
  // 触った tick の球の通り道と、選手の位置（エンジンは「前の tick → いまの tick の球の通り道」に近い選手が触る）
  const X = trap ? F2.xy : F1.xy, ax = trap ? bx : B0[0], az = trap ? bz : B0[1], ex = trap ? v1x * DT : bx - ax, ez = trap ? v1z * DT : bz - az, ee = ex * ex + ez * ez;
  const path = (i) => { const s = ee > 1e-9 ? clamp(((X[2 * i] - ax) * ex + (X[2 * i + 1] - az) * ez) / ee, 0, 1) : 1; return Math.hypot(ax + ex * s - X[2 * i], az + ez * s - X[2 * i + 1]); };
  let w = trap ? F2.own : -1, wd = trap ? path(F2.own) : 9;
  if (!trap) for (let i = 0; i < 22; i++) { const d = path(i); if (d < wd) { wd = d; w = i; } }
  if (w === 0 || w === 11 || wd > AP.DUEL) return null; // GK が最も近い（手で捕る・はじく）・誰も届かない
  let q = -1, qd = AP.DUEL; // 競り合い: 相手チームで通り道に最も近い外野手
  for (let j = 1; j < 22; j++) { if (j === 11 || (j < 11) === (w < 11)) continue; const d = path(j); if (d < qd) { qd = d; q = j; } }
  const sy = syOf(w);
  if (trap ? h <= AP.H_HEAD * sy : q < 0 && (h <= AP.H_CHEST * sy || wd > AP.CTRL)) return null; // 胸・ももで受ける（lookTrap）・足のボレー（lookKick）・触った選手が分からない
  const list = [{ i: w, role: trap ? 'trap' : q >= 0 ? 'duel' : 'hit' }];
  if (q >= 0) list.push({ i: q, role: trap ? 'rival' : 'duel' });
  const half = trap ? 0.5 : 0;
  return { E: F2.t, tc: (F1.t + half) * DT, h, bx: bx + v1x * DT * half, bz: bz + v1z * DT * half, trap, list,
    v1: [v1x, (B1[2] - B0[2]) / DT, v1z], v2: trap ? null : [v2x, (B2[2] - B1[2]) / DT, v2z] }; // 来る球・出ていく球の速さ（x・高さ・z）
}

// 触る向き（球の中心 → 頭の中心の水平の向き）: 選手の側（n0）に近く、来る球が頭（胸）へ向かって来て・出ていく球は離れていく向き。
// c = 頭の中心の、球の中心からの高さの割合（縦の成分）。avoid = 競り合いのもう1人の向き（同じ側に重ねない）
export function hitDir(n0, c, v1, v2, avoid) {
  const ch = Math.sqrt(Math.max(0, 1 - c * c)), u1 = Math.hypot(...v1) || 1, u2 = v2 ? Math.hypot(...v2) || 1 : 1;
  let best = n0, bs = -1e9;
  for (let j = -18; j < 18; j++) {
    const th = n0 + j * Math.PI / 18, nx = ch * Math.cos(th), nz = ch * Math.sin(th);
    const m1 = (nx * v1[0] + c * v1[1] + nz * v1[2]) / u1, m2 = v2 ? -(nx * v2[0] + c * v2[1] + nz * v2[2]) / u2 : 1;
    const sc = Math.cos(th - n0) + (m1 >= 0.05 && m2 >= 0.05 ? 3 : 4 * Math.min(m1, m2)) - (avoid !== undefined && Math.cos(th - avoid) > 0.5 ? 2 : 0);
    if (sc > bs) { bs = sc; best = th; }
  }
  return best;
}

// 1人の動きの計画。o = airTouch の結果・r = その list の1人（avoid: 競り合いのもう1人の触る向き）・P = { x, z: 触るときの位置, h: 体の向き, sy, sx: 体の倍率 }・now = いまの時刻（秒）
// 返す計画: tl（触るまでの秒）・J（跳ぶ高さ）・sq（膝で頭を下げる）・lean（傾ける rad）・shift（寄せる m）・ux, uz（傾け・寄せる向き。ふつうは球の側）
export function planAir(o, r, P, now) {
  const sy = P.sy || 1, sx = P.sx || sy, tl = clamp(o.tc - now, 0.06, 0.4);
  const dx = o.bx - P.x, dz = o.bz - P.z, d = Math.hypot(dx, dz);
  const ux = d > 1e-3 ? dx / d : Math.cos(P.h || 0), uz = d > 1e-3 ? dz / d : Math.sin(P.h || 0);
  const By = o.h + AP.BR - BALL_R, head = o.h > AP.H_HEAD * sy, rival = r.role === 'rival';
  const gap = r.role === 'duel' ? AP.GAP_DUEL : rival ? AP.GAP_RIVAL : 0;
  let J = 0, sq = 0, R, pivot, v;
  if (head) {
    const c = AP.HEAD_C * sy;
    J = clamp(By - AP.V_HI - c, 0, AP.JUMP_MAX) * (rival ? AP.RIVAL_J : 1); // 高い球は跳ぶ（頭の中心が球より V_HI 上へ）
    sq = clamp(c - (By - AP.V_LO), 0, AP.SQUAT_MAX); // 低い球は膝を曲げる
    pivot = c; v = By - (c + J - sq); R = AP.HEAD_R * sx + gap; // pivot: 傾ける中心（足元）から頭の中心まで
  } else { // 胸: 高めはつま先立ち・低めは膝を曲げる
    const c = AP.CHEST_C * sy;
    J = clamp(By - c, 0, 0.08); sq = clamp(c - By - 0.1, 0, 0.12);
    pivot = c; v = 0; R = AP.CHEST_R * sx + gap;
  }
  // 頭（胸）を、球から R 離れた所（触る向き th）へ寄せる量 D（水平のベクトル）。触る瞬間の「前へ振る」動き（体の向きの前へ）の分は差し引く
  const c = clamp(-v / R, -0.9, 0.9), th = hitDir(Math.atan2(P.z - o.bz, P.x - o.bx), c, o.v1 || [-ux, 0, -uz], o.v2, r.avoid);
  const hr = R * Math.sqrt(1 - c * c), sn = snapAt(0, r.role), [pc, nc] = snapPN(head, o.trap, sn, r.role === 'rival');
  const fw = pivot * Math.sin(pc) + (head ? 0.33 * sy * Math.sin(nc) : 0), fx = Math.cos(P.h || 0), fz = Math.sin(P.h || 0);
  const Dx = dx + hr * Math.cos(th) - fw * fx, Dz = dz + hr * Math.sin(th) - fw * fz, L = Math.hypot(Dx, Dz), mx = L > 1e-4 ? Dx / L : ux, mz = L > 1e-4 ? Dz / L : uz;
  // 小さければ傾けるだけ、足りなければ体ごと寄せ（跳ぶ・踏み出す）、まだ足りなければもっと傾ける
  const f1 = Math.min(L, 0.22);
  const shift = clamp(L - f1, 0, AP.SHIFT_MAX), lean = Math.min(AP.LEAN_MAX, Math.asin(clamp((L - shift) / pivot, 0, 1)));
  if (J > 0) J = Math.min(AP.JUMP_MAX, J + pivot * (1 - Math.cos(lean))); // 傾けると頭が下がる分
  const tLand = J > 0.02 ? 0.03 + Math.sqrt(2 * J / AP.G) : 0;
  return { tl, J, sq, lean, shift, ux: mx, uz: mz, th, head, role: r.role, of: r.of ?? -1, trap: o.trap, tLand, dur: tl + (J > 0.02 ? tLand + AP.T_LAND + 0.05 : 0.4) };
}

// 計画 A の、姿勢の始まりから t 秒の値（view3d.js の runPose が人形に足す）。
// y: 体の上下（m）・shift: (ux, uz) へ寄せる（m）・lean: (ux, uz) へ傾ける（rad）・pitch: 体の向きの前へ傾ける（反る・振る）・
// nod: 頭を下げる（rad）・arm: 腕を上げる（ヘディング）／広げる（胸）割合・air: 空中にいる割合・knee: 膝を曲げる（rad。負）・
// plant: 足を地面に残す割合（踏み切るまで・かがむ間）・a: 姿勢の深さ（0〜1。構え・走りの姿勢を抜く量）
export function airVals(A, t) {
  const tl = A.tl, tau = t - tl, J = A.J, jump = J > 0.02;
  const tLoad = jump ? Math.min(0.08, 0.4 * tl) : 0, LOAD = 0.04 + 0.12 * J;
  let y = 0, air = 0, plant = tau < 0 || !jump ? 1 : 0; // 足を残すのは、踏み切るまでと、跳ばない（立ったまま・かがむ）とき
  if (tau < 0) { // 触る前: 沈んで（跳ぶとき）伸び上がる・かがむ
    if (jump) {
      if (t < tLoad) y = -LOAD * Math.sin(Math.PI / 2 * t / tLoad);
      else { const s = clamp((t - tLoad) / Math.max(0.03, tl - tLoad), 0, 1); y = -LOAD + (J + LOAD) * (1 - (1 - s) * (1 - s)); }
    } else y = -A.sq * sstep(t / tl);
  } else if (jump) { // 触ったあと: 少し浮いて落ちる → 着地で膝を曲げて受ける
    if (tau < A.tLand) { const f = Math.max(0, tau - 0.03); y = Math.max(0, J - 0.5 * AP.G * f * f); }
    else { const u = (tau - A.tLand) / AP.T_LAND; y = u < 1 ? -(0.04 + 0.1 * J) * Math.sin(Math.PI * u) : 0; }
  } else y = -A.sq * (1 - sstep(tau / 0.3));
  if (jump) air = clamp((y + 0.01) / 0.05, 0, 1);
  // 球の側へ傾け・寄せる: 触るときに最大、そのあと戻す（跳んだときは着地まで）
  const back = (jump ? A.tLand : 0) + 0.3, wIn = sstep(t / tl), w = tau < 0 ? wIn : 1 - sstep(tau / back);
  // 反って（触る前）→ 前へ振る（触るとき）。頭で受けるときは引いて勢いを殺す。競って負ける側は少し遅れる
  const arch = tau < 0 ? Math.sin(Math.PI * wIn) : 0, [ps, ns] = snapPN(A.head, A.trap, snapAt(tau, A.role), A.role === 'rival');
  const pitch = (A.head ? -0.12 : -0.2) * arch + ps, nod = (A.head ? -0.15 : 0) * arch + ns, arm = A.head ? (jump ? 1 : 0.45) * Math.max(w, air) : w;
  const knee = -(jump ? 1.0 * air : 0) - 3 * Math.max(0, -y);
  return { y, shift: A.shift * w, lean: A.lean * w, pitch, nod, arm, air, knee, plant: plant * (1 - air), a: Math.max(w, air) };
}
