// 球の回転と、曲がる軌道の尾の表示（E3-c。見た目だけ。エンジンの結果・再生・保存には触らない。frame は読むだけ）。
// 回転 ω は engine/ball.js と同じ定義: ws（横回転。+ = 進行方向の左へ曲がる）・wt（縦回転。+ = トップスピン、- = バックスピン）。rad/s。
// 受け取り口: コマ（frame / frameLite の返り値）に `spin: [ws, wt]` があればそれを使う（exact）。
//   無ければ、飛んでいる球の3コマ（等間隔）の加速度からマグヌスの分を逆算して推定する（エンジンの式 engine/ball.js の逆）。
//   後からエンジンが spin を渡すようになれば、この部品を直さず正確になる。
// three・DOM に触らない推定（createSpinEstimator）と、three を使う表示（createBallSpin）に分ける。座標はエンジンと同じ（x・y=横・z=球の中心の高さ）。
import { K_MG } from '../engine/ball.js';
import { BALL_R, DT } from '../engine/consts.js';

export const BS = {
  G: 9.80665, C_AIR: 0.0135, // engine/ball.js の重力・空気抵抗（非公開の定数。変えたらここも。tools/spincheck.js が実測と突き合わせる）
  VH_MIN: 6,       // 推定する水平の速さの下限（m/s）。遅い球は回転の効きが小さく逆算がぶれる
  Z_MIN: 0.15,     // 3コマとも、球の中心がこの高さ（地面の球の中心 BALL_R より上）にあること。バウンド・転がりを除く
  A_MAX: 18,       // 重力と空気抵抗を引いた残りの加速度の上限（m/s²。回転 100rad/s・秒速30m でも約17）。蹴った・触れた・跳ねた瞬間（衝撃）を除く
  HOLD_N: 3,       // 「回転あり」とみなすまでの、しきい値を超えた連続コマ数（触れた・かすった一瞬の誤検出を除く）。しきい値の 0.6 倍を下回ると外れる
  TAU: 0.15,       // 推定値をならす時定数（秒）
  THR_WS: 12, THR_WT: 14, // 回転があるとみなす大きさ（rad/s）。推定のゆらぎより大きく、特性のカーブ（約60）より小さく（tools/spincheck.js で測った）
  GAP: 8,          // コマの間隔の上限（tick）。これより離れたら推定をやり直す
  VIS_MAX: 45,     // 表示する回転の速さの上限（rad/s）。60fps で約 0.75rad/コマ（それ以上は回っているのか分からない）
  TAIL_T: [0, 1.6, 2.6], // 尾の長さ（秒。画質 0・1・2。0 は出さない）
  TAIL_N: [0, 40, 70],   // 尾の点の数の上限
  TAIL_STEP: 0.5,  // 尾に点を足す間隔（m）
};

export function createSpinEstimator() {
  const h = []; // 直近 3 コマ { t, x, y, z }
  const s = { ws: 0, wt: 0, vx: 0, vy: 1, exact: false, air: false, t: -1, hold: 0 };
  function reset() { h.length = 0; s.ws = s.wt = 0; s.exact = false; s.air = false; s.t = -1; s.hold = 0; }
  function feed(f) {
    if (f.t === s.t) return s;
    if (f.t < s.t) reset();
    const b = f.ball, air = b[2] > BALL_R + 0.02 && !(f.own >= 0); // 空中で、誰も持っていない
    if (s.t >= 0 && f.t - s.t > BS.GAP) { h.length = 0; s.ws = s.wt = 0; s.hold = 0; }
    s.t = f.t; s.air = air; s.exact = false;
    if (f.spin) { // エンジンが渡した値（そのまま。地面・保持中は 0）
      s.ws = air ? f.spin[0] : 0; s.wt = air ? f.spin[1] : 0; s.exact = true;
      const px = h.length ? h[h.length - 1] : null; if (px && f.t > px.t) { const k = 1 / ((f.t - px.t) * DT); s.vx = (b[0] - px.x) * k; s.vy = (b[1] - px.y) * k; }
      h.push({ t: f.t, x: b[0], y: b[1], z: b[2] }); if (h.length > 3) h.shift();
      return s;
    }
    if (!air) { h.length = 0; s.ws = s.wt = 0; s.hold = 0; return s; } // 地面・保持中は回転なし（エンジンも転がり出したら 0）
    h.push({ t: f.t, x: b[0], y: b[1], z: b[2] }); if (h.length > 3) h.shift();
    if (h.length < 3) return s;
    const [p0, p1, p2] = h, d1 = p1.t - p0.t, d2 = p2.t - p1.t;
    if (d1 !== d2 || d1 <= 0) return s; // 間隔がそろっていないコマからは逆算しない（前の値を保つ）
    const dt = d1 * DT, i2 = 1 / dt;
    const v1x = (p1.x - p0.x) * i2, v1y = (p1.y - p0.y) * i2, v1z = (p1.z - p0.z) * i2;
    const v2x = (p2.x - p1.x) * i2, v2y = (p2.y - p1.y) * i2, v2z = (p2.z - p1.z) * i2;
    const ax = (v2x - v1x) * i2, ay = (v2y - v1y) * i2, az = (v2z - v1z) * i2;
    const vx = (v1x + v2x) / 2, vy = (v1y + v2y) / 2, vz = (v1z + v2z) / 2, vh2 = vx * vx + vy * vy, vh = Math.sqrt(vh2);
    if (p0.z < BALL_R + BS.Z_MIN || p1.z < BALL_R + BS.Z_MIN || p2.z < BALL_R + BS.Z_MIN) { s.ws *= 0.5; s.wt *= 0.5; return s; }
    s.vx = vx; s.vy = vy;
    if (vh < BS.VH_MIN) return s;
    const k = BS.C_AIR * Math.sqrt(vh2 + vz * vz); // 重力と空気抵抗（加速度 = −k·v）を引いた残り = マグヌス
    const rx = ax + k * vx, ry = ay + k * vy, rz = az + BS.G + k * vz;
    if (Math.hypot(rx, ry, rz) > BS.A_MAX) { s.ws = s.wt = 0; s.hold = 0; return s; } // 衝撃（触れた）= エンジンも回転を 0 に戻す。そこから先の2コマでまた逆算する
    const ws = (-rx * vy + ry * vx) / (K_MG * vh2); // 横: 速度の左向きの加速度 = K_MG·ws·vh
    const wt = -rz / (K_MG * vh); // 縦: 上下の残り = −K_MG·wt·vh
    const a = 1 - Math.exp(-dt / BS.TAU);
    s.ws += (ws - s.ws) * a; s.wt += (wt - s.wt) * a;
    const big = Math.abs(ws) >= BS.THR_WS || Math.abs(wt) >= BS.THR_WT, low = Math.abs(s.ws) < BS.THR_WS * 0.6 && Math.abs(s.wt) < BS.THR_WT * 0.6;
    s.hold = big ? Math.min(s.hold + 1, BS.HOLD_N) : low ? 0 : s.hold;
    return s;
  }
  return { feed, reset, state: s, isActive: () => s.exact ? (Math.abs(s.ws) >= BS.THR_WS || Math.abs(s.wt) >= BS.THR_WT) : s.hold >= BS.HOLD_N };
}

// 回転ベクトル（描画の座標。X=x・Y=高さ・Z=エンジンの y）。エンジンの (x, y, 高さ) から (X, Y, Z) への入れ替えは鏡映なので、回転の向きの符号が反転する。
// ω_エンジン = ws·(0,0,1) + wt·(−vy, vx, 0)/vh → 描画 = −(ωx, ω高さ, ωy)。トップスピンは転がりと同じ向き（view3d.js の転がり (vz,0,−vx)）になる
export function spinVec(ws, wt, vx, vy, out) {
  const vh = Math.sqrt(vx * vx + vy * vy) || 1;
  out.x = wt * vy / vh; out.y = -ws; out.z = -wt * vx / vh;
  return out;
}

// T = three。ball = 球のメッシュ。BR = 描画の球の半径。quality = 0・1・2（画質）。own = 後で破棄するものの登録
export function createBallSpin(T, scene, { ball, BR, quality = 1, own = (o) => o, color = '#8fe3ff' }) {
  const est = createSpinEstimator(), q = quality | 0;
  const w = { x: 0, y: 0, z: 0 }, ax = new T.Vector3();
  const maxN = BS.TAIL_N[q] | 0, tailT = BS.TAIL_T[q] || 0;
  let tail = null, pts = [], lastT = -1;
  if (maxN > 0) { // 尾: 線分（同梱の three に Line は無い）。点 n 個 → 線分 n−1 本
    const g = own(new T.BufferGeometry()), arr = new Float32Array(3 * 2 * maxN);
    g.setAttribute('position', new T.BufferAttribute(arr, 3)); g.setDrawRange(0, 0);
    tail = new T.LineSegments(g, own(new T.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false })));
    tail.frustumCulled = false; tail.visible = false; scene.add(tail);
  }
  function reset() { est.reset(); pts.length = 0; lastT = -1; if (tail) { tail.visible = false; tail.geometry.setDrawRange(0, 0); } }
  // list = コマの並び（tick の昇順）。tNow までを順に読ませる（描画が間引かれても、推定は全コマを使う）
  function feedTo(list, tNow) {
    if (!list || !list.length) return;
    if (lastT > tNow || lastT >= 0 && list[0].t > lastT + BS.GAP * 40) { reset(); }
    let lo = 0, hi = list.length; // lastT より後の最初のコマ
    while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].t > lastT) hi = m; else lo = m + 1; }
    for (let i = lo; i < list.length && list[i].t <= tNow; i++) { est.feed(list[i]); lastT = list[i].t; }
  }
  // 1コマ描く。list・tNow = 読ませるコマと、いまの tick。bx・bz・by = 描画の球の中心（x・z・高さ）。held = GK が持っている。adt = アニメの時間（秒）。
  // 戻り値: 球を回転で回したら true（false なら従来の転がりの回転を使う）
  function step(list, tNow, bx, bz, by, held, adt) {
    feedTo(list, tNow);
    const s = est.state, on = est.isActive() && s.air && !held, time = tNow * DT;
    if (tail) {
      if (on && (!pts.length || Math.hypot(bx - pts[pts.length - 1][0], bz - pts[pts.length - 1][2], by - pts[pts.length - 1][1]) >= BS.TAIL_STEP)) {
        pts.push([bx, by, bz, time]); if (pts.length > maxN) pts.shift();
      }
      while (pts.length && time - pts[0][3] > tailT) pts.shift();
      if (pts.length && time < pts[pts.length - 1][3]) pts.length = 0; // 時間が戻った（巻き戻し・リプレイ）
      const n = pts.length;
      if (n >= 2 || (n === 1 && on)) { // 先頭は球の今の位置（尾が球につながる）
        const a = tail.geometry.attributes.position.array, tot = n + (on ? 1 : 0); let o = 0;
        const put = (p) => { a[o++] = p[0]; a[o++] = p[1]; a[o++] = p[2]; };
        for (let i = 0; i + 1 < tot; i++) { put(pts[i]); put(i + 1 < n ? pts[i + 1] : [bx, by, bz]); }
        tail.geometry.attributes.position.needsUpdate = true; tail.geometry.setDrawRange(0, (tot - 1) * 2); tail.visible = true;
      } else tail.visible = false;
    }
    if (!on) return false;
    spinVec(s.ws, s.wt, s.vx, s.vy, w);
    const r = Math.sqrt(w.x * w.x + w.y * w.y + w.z * w.z); if (r < 1e-6) return false;
    ax.set(w.x / r, w.y / r, w.z / r);
    ball.rotateOnWorldAxis(ax, Math.min(r, BS.VIS_MAX) * adt);
    return true;
  }
  return { step, reset, est, tail: () => tail };
}
