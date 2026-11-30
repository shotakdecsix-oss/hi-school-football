// 試作（main にマージしない）: エクストリームコンビネーションの「窓」。入力 xproto があるときだけ有効。省略時は従来と完全に同じ。
// input.xproto = { team:0|1, axis:'T'|'C'|'TC', len:秒, max:回数, share:0〜1（>0 なら回数でなく試合時間の割合で開く）, s:効き（0＝開閉を記録するだけ）,
//                  fin:0|1 仕上げの動き, ic:0〜1 窓の側のパスに守備の足が出ない割合, sh:0〜 窓の中でゴール前から撃つ意欲, tk:診断（持ち手がタックルに強い）, gk:診断（窓の中のシュートが速く正確） }
// 状態は N の末尾（XP_N 個）。記録は log の [終了t, 18, team, 開始t, 理由, 開始x(cm), 最大前進(cm), 終了時の前進(cm)]
import { I, PHASE, SP, HL, F_B, NP, TICK_HZ, dirOf } from './consts.js';

export const XP_N = 10;
export const XEV = 18;
export const XR = { SHOT: 1, LOSS: 3, DEAD: 4, STALL: 5, TIME: 6, HALF: 7 };
const OPEN = 0, START = 1, COUNT = 2, USED = 3, COOL = 4, CPT = 5, CPX = 6, SX = 7, MAXX = 8, SHOTS = 9;
export const XP = { OT: 0.006, PQ: 1.5, PR: 0.3, PE: 0.5, SIG: 0.5, DLY: 0.25, MLAG: 0.35 };

export function xpInit(m, base) {
  const c = m.input.xproto;
  const x = { k: c.team, axis: c.axis, len: Math.round(c.len * TICK_HZ), max: c.max | 0, share: +c.share || 0, s: +c.s || 0, fin: c.fin ? 1 : 0, tk: +c.tk || 0, gk: +c.gk || 0, ic: +c.ic || 0, sh: +c.sh || 0, av: c.av ? 1 : 0, body: +c.body || 0, open: c.open === undefined ? -10 : +c.open, slow: +c.slow || 0, base, trio: [] };
  m.xp = x; m.xon = -1; m.xs = new Float64Array(NP); m.xmem = new Uint8Array(NP);
}
function trioOf(m) { // C の組の模擬: 中央寄りの中盤1人＋前線2人
  const x = m.xp; if (x.trio.length) return x.trio;
  const j0 = x.k * 11, F = [], M = [];
  for (let i = j0 + 1; i < j0 + 11; i++) { if (m.role[i] === 7) F.push(i); else if (m.role[i] === 4) M.push(i); }
  M.sort((a, b) => Math.abs(m.fl[a]) - Math.abs(m.fl[b]) || a - b);
  x.trio = [M[0], F[0], F[1]];
  return x.trio;
}
// tick の最初: 状態から、効いている選手と強さを作り直す
export function xpDerive(m) {
  const x = m.xp, N = m.N, b = x.base;
  m.xmem.fill(0); m.xs.fill(0); m.xon = -1;
  if (!N[b + OPEN] || x.s <= 0) return;
  m.xon = x.k;
  const tr = trioOf(m), j0 = x.k * 11;
  if (x.axis === 'C') for (const i of tr) { m.xmem[i] = 1; m.xs[i] = x.s; }
  else for (let i = j0; i < j0 + 11; i++) { m.xmem[i] = 1; m.xs[i] = x.axis === 'TC' ? x.s * (tr.includes(i) ? 1.5 : 1.25) : x.s; }
}
// tick の終わり（時計が進んだあと）: 開閉
export function xpTick(m) {
  const x = m.xp, N = m.N, b = x.base, k = x.k, t = m.t, own = N[I.OWN], ph = N[I.PHASE];
  const live = ph === PHASE.LIVE, f = m.F[F_B] * dirOf(N, k);
  if (N[b + OPEN]) {
    N[b + USED]++;
    if (f > N[b + MAXX] / 100) N[b + MAXX] = Math.round(f * 100);
    let r = 0;
    if (N[I.SHOTS + k] > N[b + SHOTS]) r = XR.SHOT;
    else if (ph === PHASE.PK || N[I.HALF] > 2) r = XR.HALF;
    else if (!live || N[I.SETP] !== SP.NONE) r = XR.DEAD;
    else if (N[I.POSS] !== k || (own >= 0 && m.team[own] !== k)) r = XR.LOSS;
    else if (t - N[b + START] >= x.len) r = XR.TIME;
    else if (t - N[b + CPT] >= 7 * TICK_HZ) { if (f - N[b + CPX] / 100 < 10 && f < HL - 25) r = XR.STALL; else { N[b + CPT] = t; N[b + CPX] = Math.round(f * 100); } }
    if (r) {
      N[b + OPEN] = 0;
      N[b + COOL] = t + (x.share > 0 ? 5 : 45) * TICK_HZ;
      m.log.push([t, XEV, k, N[b + START], r, N[b + SX], N[b + MAXX] - N[b + SX], Math.round(f * 100) - N[b + SX]]);
    }
    return;
  }
  if (!live || N[I.SETP] !== SP.NONE || own < 0 || m.team[own] !== k || N[I.HALF] > 2 || t < N[b + COOL]) return;
  if (f < x.open) return; // 中盤より前（open で変える）
  const total = m.pEnd[1];
  if (x.share > 0) { if (N[b + USED] >= x.share * (t + 120 * TICK_HZ) || N[b + USED] >= x.share * total) return; }
  else if (N[b + COUNT] >= x.max || t < (N[b + COUNT] * total) / x.max) return; // 回数: 試合を等分して散らす
  if (x.axis === 'C') {
    const tr = trioOf(m);
    if (!tr.includes(own)) return;
    if (!tr.some((j) => j !== own && (m.px[j] - m.px[own]) * (m.px[j] - m.px[own]) + (m.py[j] - m.py[own]) * (m.py[j] - m.py[own]) < 625)) return;
  }
  N[b + OPEN] = 1; N[b + START] = t; N[b + COUNT]++; N[b + CPT] = t; N[b + CPX] = N[b + SX] = N[b + MAXX] = Math.round(f * 100); N[b + SHOTS] = N[I.SHOTS + k];
}
// 守備が一歩届かない: 窓の中のパスの通り道（半径 body）にいる相手を、球が着くまでに横へ逃がす（体を抜けて見えないようにする）
export function xpStep(m) {
  const x = m.xp, N = m.N, F = m.F;
  const ax = F[F_B + 6], ay = F[F_B + 7], bx = F[F_B], by = F[F_B + 1];
  if (F[F_B + 2] > 2.0) return;
  let ux = F[F_B + 3], uy = F[F_B + 4]; const sp = Math.sqrt(ux * ux + uy * uy);
  if (sp < 0.8 || sp < x.slow) return; // 遅い球（slow 未満）は通常どおり守備が触れる
  ux /= sp; uy /= sp;
  const seg = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)), j0 = (1 - m.xon) * 11, R = x.body;
  if (x.axis === 'C' && !m.xmem[N[I.RECV]]) return;
  for (let j = j0; j < j0 + 11; j++) {
    const rx = m.px[j] - ax, ry = m.py[j] - ay, along = rx * ux + ry * uy, lat = ry * ux - rx * uy;
    if (along < 0) { // すぐ後ろから追う相手は、球から離す
      const d2 = rx * rx + ry * ry;
      if (d2 < R * R && d2 > 1e-6) { const q = R / Math.sqrt(d2) - 1; m.px[j] += rx * q; m.py[j] += ry * q; }
      continue;
    }
    if (along > seg + sp * 0.5 || (lat < 0 ? -lat : lat) >= R) continue;
    const ticks = along > seg ? (along - seg) / (sp / TICK_HZ) : 0;
    const mv = (R - (lat < 0 ? -lat : lat)) / (ticks < 1 ? 1 : ticks) * (lat < 0 ? -1 : 1);
    m.px[j] += -uy * mv; m.py[j] += ux * mv;
  }
}
export const xpUsed = (m) => m.N[m.xp.base + USED];
