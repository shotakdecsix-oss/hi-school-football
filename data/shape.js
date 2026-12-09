// 自由なフォーメーション（段1。調査 docs/review/2026-12-10_自由なフォーメーションの調査.md）。
// ベースポジション shape = [[奥行, 横] × 11]（スロット0=GK。奥行 0=自陣ゴールライン〜1、横 -1〜1。data/formations.js と同じ書き方）から、
// クラス（G C S D M W A F）・名前（2-3-2-2-1 など）・近い既存の陣形・6局面のゾーン表（data/zones.js と同じ書式 {att, def}）を作る。
// 画面・sim・エンジンのどこからも使える純関数だけ（DOM・乱数・時刻なし。Math の超越関数も使わない）。
import { FORMATIONS, ROLE } from './formations.js';
import { ZONES } from './zones.js';
import { HL, HW } from '../engine/consts.js';

export const SH_D0 = 0.08, SH_D1 = 0.85, SH_L = 0.9; // 外野手の奥行・横の範囲
export const SH_GAP = 5; // 2人の間の最小距離（m）
export const SH_BACK = 0.30; // 奥行がこれ以下の外野手が最低1人（自陣側）
export const SH_GK = [0.03, 0]; // GK は固定
export const ROW_GAP = 0.065; // 名前・クラスの行の切れ目（奥行の差。約6.8m）
export const WIDE_N = 0.75; // 名前: これ以上外の選手は、奥行の近い中央の行に数える
const WIDE_C = 0.6; // クラス: これ以上外は S・W
const KX_ATT = [0, 0.95, 1.2, 0.85, 1, 1, 1, 1], KX_DEF = [0, 0.95, 0.95, 1, 1, 1, 0.9, 0.65]; // engine/brain.js と同じ（tools/genzones.js の写し）
const LANES = 'abcde', NR = 6, ZR = 2 * HL / NR, ZL = 2 * HW / 5;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ab = (v) => (v < 0 ? -v : v);
const meters = (a, b) => { const dx = (a[0] - b[0]) * 2 * HL, dy = (a[1] - b[1]) * HW * 0.9; return Math.sqrt(dx * dx + dy * dy); };

// 入力の検査（不正なら例外）。エンジンの createMatch と画面の両方で使う
export function checkShape(shape) {
  if (!Array.isArray(shape) || shape.length !== 11) throw new Error('shape は [奥行, 横] × 11');
  for (let s = 0; s < 11; s++) {
    const p = shape[s];
    if (!Array.isArray(p) || p.length !== 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) throw new Error('shape[' + s + '] は [奥行, 横]');
    if (s === 0) { if (p[0] !== SH_GK[0] || p[1] !== SH_GK[1]) throw new Error('shape[0]（GK）は [' + SH_GK + '] で固定'); continue; }
    if (p[0] < SH_D0 || p[0] > SH_D1) throw new Error('shape[' + s + '] の奥行は ' + SH_D0 + '〜' + SH_D1);
    if (p[1] < -SH_L || p[1] > SH_L) throw new Error('shape[' + s + '] の横は -' + SH_L + '〜' + SH_L);
  }
  let back = 0;
  for (let s = 1; s < 11; s++) {
    if (shape[s][0] <= SH_BACK) back++;
    for (let q = s + 1; q < 11; q++) if (meters(shape[s], shape[q]) < SH_GAP) throw new Error('shape[' + s + '] と shape[' + q + '] の間が ' + SH_GAP + 'm 未満');
  }
  if (!back) throw new Error('奥行 ' + SH_BACK + ' 以下に外野手が最低1人必要');
  return shape;
}

// 行に分ける（外野手 1〜10）。中央の選手（|横| < WIDE_N）を奥行で並べて ROW_GAP 以上の差で切り、大外は奥行の最も近い中央の行へ（奥行 SH_BACK 以下の大外は、平均の奥行が SH_BACK 以下の行の中で最も近い行。無ければ最も深い行）。
// 行が6つ以上なら差の小さい切れ目からまとめて5行。返す値は行ごとのスロット番号の配列（深い順）
export function shapeRows(shape) {
  let cen = [], wide = [];
  for (let s = 1; s < 11; s++) (ab(shape[s][1]) < WIDE_N ? cen : wide).push(s);
  if (!cen.length) { cen = wide; wide = []; }
  cen.sort((a, b) => shape[a][0] - shape[b][0] || a - b);
  let rows = [[cen[0]]];
  for (let u = 1; u < cen.length; u++) {
    if (shape[cen[u]][0] - shape[cen[u - 1]][0] >= ROW_GAP) rows.push([cen[u]]); else rows[rows.length - 1].push(cen[u]);
  }
  while (rows.length > 5) { // 差の小さい切れ目からまとめる
    let bi = 1, bd = 1e9;
    for (let r = 1; r < rows.length; r++) { const d = shape[rows[r][0]][0] - shape[rows[r - 1][rows[r - 1].length - 1]][0]; if (d < bd) { bd = d; bi = r; } }
    rows[bi - 1] = rows[bi - 1].concat(rows[bi]); rows.splice(bi, 1);
  }
  const mean = rows.map((r) => r.reduce((a, s) => a + shape[s][0], 0) / r.length);
  for (const s of wide) { // 奥行 SH_BACK 以下の大外は最終ラインの行（5バックのウイングバック・スイーパーの前の4人）
    const deep = shape[s][0] <= SH_BACK; let bi = 0, bd = 1e9;
    for (let r = 0; r < rows.length; r++) { if (deep && r > 0 && mean[r] > SH_BACK) break; const d = ab(shape[s][0] - mean[r]); if (d < bd - 1e-12) { bd = d; bi = r; } }
    rows[bi].push(s);
  }
  return rows;
}

// 名前（例 '4-4-2'・'2-3-2-2-1'）
export function shapeName(shape) { return shapeRows(shape).map((r) => r.length).join('-'); }

// クラス（11人。ROLE の数値）
export function shapeClasses(shape) {
  const rows = shapeRows(shape), last = rows.length - 1, rowOf = new Array(11).fill(0);
  rows.forEach((r, k) => { for (const s of r) rowOf[s] = k; });
  const cls = new Array(11).fill(ROLE.M); cls[0] = ROLE.G;
  for (let s = 1; s < 11; s++) {
    const d = shape[s][0], w = ab(shape[s][1]) >= WIDE_C;
    if (d <= SH_BACK || rowOf[s] === 0) cls[s] = w ? ROLE.S : ROLE.C;
    else if (rowOf[s] === last) cls[s] = w ? ROLE.W : ROLE.F;
    else if (w) cls[s] = ROLE.W;
    else if (d >= 0.55) cls[s] = ROLE.A;
    else if (d < 0.395 || (d < 0.415 && ab(shape[s][1]) < 0.1)) cls[s] = ROLE.D;
    else cls[s] = ROLE.M;
  }
  if (!cls.includes(ROLE.C)) { // CB が1人もいなければ、最も深い選手（同じなら中央寄り）を CB に
    let bi = 1;
    for (let s = 2; s < 11; s++) if (shape[s][0] < shape[bi][0] - 1e-12 || (ab(shape[s][0] - shape[bi][0]) < 1e-12 && ab(shape[s][1]) < ab(shape[bi][1]))) bi = s;
    cls[bi] = ROLE.C;
  }
  return cls;
}

// 位置が既存の陣形とスロットの順まで同じなら、その名前（無ければ null）
export function exactFormation(shape) {
  for (const name of Object.keys(FORMATIONS)) {
    const F = FORMATIONS[name];
    let ok = true;
    for (let s = 0; s < 11 && ok; s++) if (F[s][0] !== shape[s][0] || F[s][1] !== shape[s][1]) ok = false;
    if (ok) return name;
  }
  return null;
}

// 近い既存の陣形（外野手10人を最短の組み合わせで対応させた距離の合計が最小）。{ name, cost, slots }（slots[s] = 対応する陣形のスロット）
export function nearestFormation(shape) {
  let best = null;
  for (const name of Object.keys(FORMATIONS)) {
    const F = FORMATIONS[name], C = [];
    for (let s = 1; s < 11; s++) for (let q = 1; q < 11; q++) C.push(meters(shape[s], F[q]));
    const n = 1 << 10, dp = new Float64Array(n).fill(1e18), pk = new Int8Array(n); dp[0] = 0; // 対応の最小（スロット s=popcount の人を、空いている q へ）
    for (let mask = 0; mask < n; mask++) {
      if (dp[mask] >= 1e17) continue;
      let s = 0; for (let b = mask; b; b &= b - 1) s++;
      if (s === 10) continue;
      for (let q = 0; q < 10; q++) {
        if (mask & (1 << q)) continue;
        const nm = mask | (1 << q), v = dp[mask] + C[s * 10 + q];
        if (v < dp[nm] - 1e-12) { dp[nm] = v; pk[nm] = q; }
      }
    }
    if (!best || dp[n - 1] < best.cost - 1e-9) {
      const slots = new Array(11).fill(0);
      for (let mask = n - 1, s = 9; mask; s--) { const q = pk[mask]; slots[s + 1] = q + 1; mask &= ~(1 << q); }
      best = { name, cost: dp[n - 1], slots };
    }
  }
  return best;
}

// エンジンの持ち場の形 [[奥行, 横, クラス] × 11]（data/formations.js と同じ形）。既存の陣形と同じ位置ならそのクラス
export function shapeForm(shape) {
  const ex = exactFormation(shape);
  if (ex) return FORMATIONS[ex];
  const cls = shapeClasses(shape);
  return shape.map((p, s) => [p[0], p[1], cls[s]]);
}

// 6局面のゾーン表を位置から作る（tools/genzones.js の --eq --v21 --rows 10 と render/zoneedit.js の cellsTo6 と同じ手順: 従来の持ち場の式をボール -35/0/+35m で計算し、
// ビルドアップの中盤を 27m までに・守備の最終ラインを局面ごとの高さ 47/36/16m にそろえて縦を 0.7 倍に詰め、5×10 の近い1〜3升へ当てはめて 5×6 へ直す）
function homes(form, att, sfx) {
  let sx = 0; for (let s = 1; s < 11; s++) sx += -HL + form[s][0] * 2 * HL;
  const cx0 = sx / 10, out = [];
  const shiftA = clamp(0.6 * (sfx - cx0) + 8, -8, 24), shiftD = clamp(0.55 * (sfx - cx0) - 2, -22, 8);
  for (let s = 1; s < 11; s++) {
    const [fd, fl, r] = form[s], compr = att ? 0.92 : 0.78;
    let f = cx0 + (-HL + fd * 2 * HL - cx0) * compr + (att ? shiftA * KX_ATT[r] : shiftD * KX_DEF[r]);
    let g = fl * HW * 0.9 * (att ? (r === ROLE.W || r === ROLE.S ? 1.05 : 0.96) : 0.8);
    g = g + (0 - g) * (att ? 0.12 : 0.42);
    if (!att && r <= ROLE.D) f = Math.max(f, -HL + 13);
    f = clamp(f, -HL + 4, HL - 3);
    let fa = f + HL;
    if (att && sfx < -17 && (r === ROLE.D || r === ROLE.M)) fa = Math.min(fa, 27);
    out.push({ f: fa, g, r, fl });
  }
  if (!att) {
    const back = out.filter((h) => h.r === ROLE.C || h.r === ROLE.S), ob = back.reduce((a, h) => a + h.f, 0) / back.length;
    const nb = sfx > 17 ? 47 : sfx > -17 ? 36 : 16;
    for (const h of out) h.f = Math.max(13, nb + (h.f - ob) * (h.r === ROLE.F ? 0.75 : 0.7));
  }
  return out;
}
// 升の当てはめ（tools/genzones.js の pick）。nr 行（10 行のときは 0 行目＝GK の前を使わない）の升で、位置に近い1〜3升
function pick(pos, nr) {
  const zr = 2 * HL / nr, r00 = nr === 10 ? 1 : 0, cellC = (r, l) => [(r + 0.5) * zr, (l - 2) * ZL];
  const r0 = clamp(Math.floor(pos.f / zr), r00, nr - 1), l0 = clamp(Math.floor((pos.g + HW) / ZL), 0, 4);
  const nb = []; for (let r = Math.max(r00, r0 - 1); r <= r0 + 1; r++) for (let l = l0 - 1; l <= l0 + 1; l++) if (r >= 0 && r < nr && l >= 0 && l < 5) nb.push([r, l]);
  const adj = (a, b) => ab(a[0] - b[0]) + ab(a[1] - b[1]) === 1;
  const sets = nb.map((c) => [c]);
  for (const a of nb) for (const b of nb) if (adj(a, b) && (a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]))) sets.push([a, b]);
  for (const a of nb) for (const b of nb) for (const c of nb) if (adj(a, b) && adj(b, c) && a !== c) sets.push([a, b, c]);
  let best = null, bs = 1e9;
  for (const S of sets) {
    const u = new Set(S.map((x) => x[0] * 5 + x[1])); if (u.size !== S.length) continue;
    let af = 0, ag = 0; for (const [r, l] of S) { const [cf, cg] = cellC(r, l); af += cf; ag += cg; } af /= S.length; ag /= S.length;
    if (ab(pos.fl) > 0.05 && Math.sign(ag) !== Math.sign(pos.fl)) continue; // 左右の選手は、自分の側に立つ
    if (ab(pos.fl) <= 0.05 && ab(ag) > 0.5) continue; // 中央の選手は、中央に立つ
    const df = af - pos.f, dg = ag - pos.g, sc = Math.sqrt(df * df + dg * dg) + 2.5 * (S.length - 1);
    if (sc < bs - 1e-9) { bs = sc; best = S; }
  }
  return best.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
// 5×10 の升 → 5×6 の升（render/zoneedit.js の cellsTo6 と同じ。v23 で元の4陣形の表を作った変換）
const geom = (cells, rw) => {
  let sf = 0, sg = 0, f0 = 1e9, f1 = -1e9, g0 = 1e9, g1 = -1e9;
  for (const [r, l] of cells) { sf += (r + 0.5) * rw; sg += (l + 0.5) * ZL; f0 = Math.min(f0, r * rw); f1 = Math.max(f1, (r + 1) * rw); g0 = Math.min(g0, l * ZL); g1 = Math.max(g1, (l + 1) * ZL); }
  return [sf / cells.length, sg / cells.length, f0, f1, g0, g1];
};
let CAND = null;
function cand6() {
  if (CAND) return CAND;
  const all = [], out = [];
  for (let r = 0; r < NR; r++) for (let l = 0; l < 5; l++) all.push([r, l]);
  const adj = (a, b) => ab(a[0] - b[0]) + ab(a[1] - b[1]) === 1;
  for (let i = 0; i < all.length; i++) {
    out.push([all[i]]);
    for (let j = i + 1; j < all.length; j++) {
      if (adj(all[i], all[j])) out.push([all[i], all[j]]);
      for (let k = j + 1; k < all.length; k++) { const a = all[i], b = all[j], c = all[k]; if ((adj(a, b) && (adj(b, c) || adj(a, c))) || (adj(a, c) && adj(b, c))) out.push([a, b, c]); }
    }
  }
  return (CAND = out.map((c) => ({ c, v: geom(c, ZR) })));
}
function to6(cells) {
  const o = geom(cells, 2 * HL / 10);
  let best = null, bc = 1e9;
  for (const { c, v } of cand6()) {
    const d0 = v[0] - o[0], d1 = v[1] - o[1], cost = Math.sqrt(d0 * d0 + d1 * d1) + 0.12 * (ab(v[2] - o[2]) + ab(v[3] - o[3]) + ab(v[4] - o[4]) + ab(v[5] - o[5])) + 0.3 * c.length;
    if (cost < bc - 1e-9) { bc = cost; best = c; }
  }
  return best;
}
const str = (cells) => cells.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([r, l]) => r + LANES[l]).join(' ');
// 表を作る: 5×10 の升で当てはめてから 5×6 へ変換する（元の4陣形 4-4-2・4-3-3・4-2-3-1・3-5-2 の手書きの表と完全に一致する手順）
export function genZones(form) {
  const KF = [-35, 0, 35], out = { att: [], def: [] }, cell = (h) => str(to6(pick(h, 10)));
  for (const q of [0, 1, 2]) out.att.push(homes(form, true, KF[q]).map(cell));
  for (const q of [2, 1, 0]) out.def.push(homes(form, false, KF[q]).map(cell)); // 守備: 相手のビルドアップ（ボール敵陣）→ゴール前
  return out;
}

// 位置からのゾーン表（既存の陣形と同じ位置なら、その手書きの表）
export function shapeZones(shape) {
  const ex = exactFormation(shape);
  if (ex && ZONES[ex]) return ZONES[ex];
  return genZones(shapeForm(shape));
}

// 既存の陣形の位置を shape の形で（画面のプリセット・測定用）
export function formationShape(name) {
  const F = FORMATIONS[name];
  if (!F) throw new Error('未知の陣形: ' + name);
  return F.map((r) => [r[0], r[1]]);
}
