// 線どおりに動かす（段階1: ドリブル）。仕様 docs/design/b29-choice-api.md「線の追加」。
// 選択の記録 { t, k, type:'choice', slot, choice:'dribble', line:{ path:[x0,y0,x1,y1,…] } } の line がある時だけ働く。無い試合は何も変わらない。
// path はピッチの座標を 0.1m の整数にしたもの。最初の点が主人公の位置（起点）。
// 線が効いているかは、記録・N[I.GOT]・m.tgt（運ぶ役の間は使われていない整数。線の上の進み cm。-1=線なし）だけで毎回決まる。状態の配列は増やさない。
import { HL, HW, I, ACT, PHASE } from './consts.js';
import { AB, NAB } from './abil.js';
import { f4 } from './core/rng.js';
import { clamp, exp } from './core/math.js';
import { runCap } from './geom.js';

export const LINE_MAX = 12; // 線の全長の上限 (m)
export const LINE_PTS = 12, LINE_GAP = 0.3, LINE_START = 1; // 点の数の上限（起点込み）・隣の点との最短 (m)・起点と主人公の距離の上限 (m)
export const LN = {
  LOOK0: 0.7, LOOKV: 0.2, // 目標にする「少し先」= LOOK0 + LOOKV×速さ (m)
  LAT: 0.75, // 曲がる時に使える加速度の割合（小さいほど手前で減速）
  DEV0: 0.9, DEVK: 0.36, DEVP: 0.5, DEVM: 1.5, KNOT: 4, // 横ズレの幅 (m) = (DEV0 − DEVK×(能力−10))×(1+DEVP×圧力)、上限 DEVM。KNOT m ごとの乱数（幅の 0.5〜1 倍・左右どちらか）をつなぐ
  TAIL: 3.5, // 終わりの手前 TAIL m で横ズレを 0 に戻す
  KL: 0.3, KLS: 0.12, KP: 0.1, // 始めの勢い・曲がりで横へ流れる速さ 1m/s あたりの、踏ん張る向き（能力が 1 高いごとに +KLS）と減速
  END: 0.5, TMAX: 200, // 残りがこれ以下なら着いた・押し合いなどで進めない時に諦める tick
};
const sqrt = Math.sqrt;

// 検査（エンジンの choiceCheck と sim/friendly.js の両方から呼ぶ）。正しければ null、違えば理由。hx,hy（主人公の位置。省略可）があれば起点も見る
export function lineBad(choice, line, hx, hy) {
  if (choice !== 'dribble') return 'line は dribble だけ';
  if (!line || typeof line !== 'object' || Array.isArray(line)) return 'line は { path }';
  for (const key of Object.keys(line)) if (key !== 'path') return 'line に知らない項目 ' + key;
  const p = line.path;
  if (!Array.isArray(p) || p.length % 2 || p.length < 4 || p.length > 2 * LINE_PTS) return 'path は点 2〜' + LINE_PTS + ' 個（起点込み）';
  for (let q = 0; q < p.length; q++) if (!Number.isInteger(p[q]) || Math.abs(p[q]) > 10 * (q % 2 ? HW : HL)) return 'path は 0.1m の整数で、ピッチの中';
  let len = 0;
  for (let q = 2; q < p.length; q += 2) {
    const dx = (p[q] - p[q - 2]) / 10, dy = (p[q + 1] - p[q - 1]) / 10, d = sqrt(dx * dx + dy * dy);
    if (d < LINE_GAP - 1e-9) return '隣の点との間は ' + LINE_GAP + 'm 以上';
    len += d;
  }
  if (len > LINE_MAX + 1e-9) return '全長は ' + LINE_MAX + 'm まで';
  if (hx !== undefined) { const dx = p[0] / 10 - hx, dy = p[1] / 10 - hy; if (dx * dx + dy * dy > LINE_START * LINE_START) return '起点は主人公から ' + LINE_START + 'm 以内'; }
  return null;
}

// 線の読み込み（作業用。使う直前に毎回書くので状態ではない）。ピッチの縁ではボールが出ないように 0.7m 内側へ寄せる
const PX = new Float64Array(LINE_PTS), PY = new Float64Array(LINE_PTS), PS = new Float64Array(LINE_PTS), Q = new Float64Array(2);
let PN = 0;
function load(p) {
  PN = p.length / 2;
  for (let n = 0; n < PN; n++) {
    PX[n] = clamp(p[2 * n] / 10, -HL + 0.7, HL - 0.7); PY[n] = clamp(p[2 * n + 1] / 10, -HW + 0.7, HW - 0.7);
    const dx = n ? PX[n] - PX[n - 1] : 0, dy = n ? PY[n] - PY[n - 1] : 0;
    PS[n] = n ? PS[n - 1] + sqrt(dx * dx + dy * dy) : 0;
  }
  return PS[PN - 1];
}
function at(s) { // 道のり s (m) の点を Q に（終わりより先は、最後の向きへ伸ばさず終点）
  let n = 1; while (n < PN - 1 && PS[n] < s) n++;
  const l = PS[n] - PS[n - 1], u = l > 0 ? clamp((s - PS[n - 1]) / l, 0, 1) : 1;
  Q[0] = PX[n - 1] + (PX[n] - PX[n - 1]) * u; Q[1] = PY[n - 1] + (PY[n] - PY[n - 1]) * u;
}
// 位置 (x,y) の、線の上の進み。今の s から 1.2m 先までで一番近い所（後ろには戻らない）
function advance(s, x, y) {
  let b = 1e9, bs = s;
  for (let n = 0; n <= 12; n++) { at(s + 0.1 * n); const dx = Q[0] - x, dy = Q[1] - y, e = dx * dx + dy * dy; if (e < b) { b = e; bs = s + 0.1 * n; } }
  return bs;
}
// 走る強さ（最高速度に対する割合）: 先の曲がりがきついほど遅く。実行と見込みで同じ式
function paceAt(m, i, s) {
  at(s); const ax = Q[0], ay = Q[1]; at(s + 1.5); const bx = Q[0], by = Q[1]; at(s + 3); const cx = Q[0], cy = Q[1];
  const ux = bx - ax, uy = by - ay, wx = cx - bx, wy = cy - by, l1 = sqrt(ux * ux + uy * uy), l2 = sqrt(wx * wx + wy * wy);
  const c = l1 > 0.1 && l2 > 0.3 ? clamp((ux * wx + uy * wy) / (l1 * l2), -1, 1) : 1, cv = sqrt((1 - c) / 2) * 2 / 1.5; // 曲率 ≒ 2sin(θ/2)/1.5m
  const top = clamp(0.5 + 0.018 * m.ab[i * NAB + AB.DRI], 0.5, 0.88);
  return cv > 0.02 ? clamp(Math.min(top, sqrt(m.acc[i] * LN.LAT / cv) / runCap(m.vmax[i], m.vmax0[i], m.lvB, 1)), 0.25, 0.9) : top;
}
const skill = (m, i) => 0.6 * m.ab[i * NAB + AB.DRI] + 0.4 * m.ab[i * NAB + AB.AGI];
const devW = (m, i, press) => Math.min(LN.DEVM, Math.max(0.1, LN.DEV0 - LN.DEVK * (skill(m, i) - 10)) * (1 + LN.DEVP * Math.min(1, press)));
const tail = (s, len) => clamp((len - s) / LN.TAIL, 0, 1);

// 選手 i（持ち主）に効いている線の記録（無ければ null）。拾い直すと N[I.GOT] が新しくなり、終わる
function activeLine(m, i) {
  if (m.tgt[i] < 0 || m.N[I.PHASE] !== PHASE.LIVE) return null;
  const c = m.cchg;
  for (let u = c.length - 1; u >= 0; u--) { const o = c[u]; if (o.t < m.t && o.k * 11 + o.slot === i) return o.line && m.N[I.GOT] <= o.t ? o : null; }
  return null;
}
// 線を始める（decide の実行から）
export function startLine(m, i) { m.tgt[i] = 0; m.tmr[i] = 30; }
// 毎 tick（think のあと・movePlayers の前）: 線の上の進みを測り、少し先の点を目標にする。press は持ち主の周りの圧力
export function followLine(m, press) {
  const i = m.N[I.OWN], o = activeLine(m, i);
  if (!o) return;
  const len = load(o.line.path), x = m.px[i], y = m.py[i], s = advance(m.tgt[i] / 100, x, y);
  m.tgt[i] = Math.round(s * 100);
  if (len - s <= LN.END || m.t - o.t > LN.TMAX) { m.tgt[i] = -1; m.tmr[i] = 1; return; } // 着いた（進めない）: この tick にふだんの判断へ
  const sp = sqrt(m.vx[i] * m.vx[i] + m.vy[i] * m.vy[i]), a = Math.min(len, s + LN.LOOK0 + LN.LOOKV * sp), kn = Math.floor(a / LN.KNOT), fr = a / LN.KNOT - kn;
  m.pc[i] = paceAt(m, i, s); m.tmr[i] = 30; m.act[i] = ACT.CARRY;
  const z = (n) => { const u = 2 * f4(m.seed, o.t, i, 400 + n) - 1; return u < 0 ? 0.5 * u - 0.5 : 0.5 * u + 0.5; }; // 横ズレの乱数 ±(0.5〜1)
  const dv = devW(m, i, press) * (z(kn) * (1 - fr) + z(kn + 1) * fr) * tail(a, len);
  at(a - 0.3); const qx = Q[0], qy = Q[1]; at(a); let tx = Q[0], ty = Q[1];
  const ux = tx - qx, uy = ty - qy, ul = sqrt(ux * ux + uy * uy);
  if (ul > 0.05) { tx = clamp(tx - uy / ul * dv, -HL + 0.7, HL - 0.7); ty = clamp(ty + ux / ul * dv, -HW + 0.7, HW - 0.7); }
  const ex = tx - x, ey = ty - y, d = sqrt(ex * ex + ey * ey) || 1, far = Math.max(d, 3); // 目標が近いと減速するので、同じ向きの 3m 以上先へ置く
  const wx = ex / d, wy = ey / d, c = m.vx[i] * -wy + m.vy[i] * wx; // c: 目標の向きに対して横へ流れている速さ（左が正）。走っていた勢いで線の外へ大きくふくらまないように、打ち消す向きへ踏ん張って速さも落とす
  const kl = clamp(LN.KL + LN.KLS * (skill(m, i) - 10), 0.05, 0.7) * c;
  m.tx[i] = x + (wx + wy * kl) * far; m.ty[i] = y + (wy - wx * kl) * far; m.pc[i] = Math.max(0.25, m.pc[i] * (1 - LN.KP * Math.min(4, Math.abs(c))));
}

// ---- 見込み（choiceEval から。状態は変えない）----
// 線に沿って走る選手 i を 0.1 秒刻みで進め、かかる時間と、相手の近くにどれだけさらされるか（相手は今の勢いを 0.6 秒先まで見込む）を数える。
// 運び切る見込み = exp(−(KT − KS×(能力−10))×秒 − KF×f/(1+f/2))。f=さらされた量。係数は約 1400 場面の線（約1.1万本。相手を避けた線を含む）を実際に運んだ結果に合わせた（動きを変えたら合わせ直す。ずれは試験「line: 見込み」が見る）
export const LP = { KT: 0.097, KS: 0.0149, KF: 0.685, R: 4, T0: 0.16, T1: 1.23, D0: 0.375, D1: 0.19 };
function runThrough(m, i, len) {
  at(0.5); const ux = Q[0] - PX[0], uy = Q[1] - PY[0], ul = sqrt(ux * ux + uy * uy) || 1, o0 = m.team[i] === 0 ? 11 : 0, cap = runCap(m.vmax[i], m.vmax0[i], m.lvB, 1), H = 0.1;
  let v = Math.max(0, (m.vx[i] * ux + m.vy[i] * uy) / ul), s = 0, t = 0, f = 0;
  while (len - s > LN.END && t < 9.9) {
    const want = cap * paceAt(m, i, s);
    v = v < want ? Math.min(want, v + 0.35) : Math.max(want, v - 0.5); s += v * H; t += H; at(s);
    const u = Math.min(t, 0.6);
    for (let q = o0 + 1; q < o0 + 11; q++) {
      const dx = m.px[q] + m.vx[q] * u - Q[0], dy = m.py[q] + m.vy[q] * u - Q[1], d2 = dx * dx + dy * dy;
      if (d2 < LP.R * LP.R) { const e = 1 - sqrt(d2) / LP.R; f += H * e * e; }
    }
  }
  return [t, f];
}
// 戻り: keep=線の終わりまで運び切る見込み（0〜1。奪われる・こぼす・反則などで途中で終わるのは「運び切れない」に数える）・x,y=着く点・dist=線の長さ・sec=かかる秒・dev=線からの横ズレの目安（平均 m）
export function lineEval(m, i, path, press) {
  const len = load(path), [t, f] = runThrough(m, i, len), z = Math.max(0.02, LP.KT - LP.KS * (skill(m, i) - 10)) * t + LP.KF * f / (1 + 0.5 * f);
  return { keep: exp(-z), x: PX[PN - 1], y: PY[PN - 1], dist: len, sec: LP.T0 + LP.T1 * t, dev: LP.D0 + LP.D1 * devW(m, i, press) };
}
