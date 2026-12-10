// ゾーン配置（v21。v23 で 5×10 → 5×6）: data/zones.js の升の表を、エンジンが使う数値（領域の中心・範囲）にする。入力から決まる値（状態ではない）。
// 升は 5レーン × 6行（1行 17.5m・1レーン 13.6m）。2行ずつで自陣・中盤・敵陣の3分の1。領域 = 選手の升の集まりの外側の四角、中心 = 升の中心の平均。
import { ZONES } from '../data/zones.js';
import { resolveRoles, resolveShapeRoles } from '../data/roles.js';
import { shapeZones } from '../data/shape.js';
import { HL, HW } from './consts.js';

export const ZNR = 6; // 行の数（自陣ゴールライン側が 0）
export const ZR = 2 * HL / ZNR, ZL = 2 * HW / 5; // 升の大きさ（奥行 17.5m・横 13.6m）
export const ZK = 35; // 局面のキーフレーム: ボールが自チームの向きで -ZK / 0 / +ZK にあるとき、自陣1/3・中盤・敵陣1/3の局面そのもの（間は直線で混ぜる）
export const ZC = 6; // 1人1局面の数値の数: [中心の奥行, 中心の横, 奥行の下限, 上限, 横の下限, 上限]（奥行は自陣ゴールライン=-HL から +HL、横は選手の向きでの横）
const LANES = 'abcde';

// '2b 3b' → [中心f, 中心g, f0, f1, g0, g1]
function region(str) {
  let sf = 0, sg = 0, n = 0, f0 = 1e9, f1 = -1e9, g0 = 1e9, g1 = -1e9;
  for (const c of str.trim().split(/\s+/)) {
    const r = c.charCodeAt(0) - 48, l = LANES.indexOf(c[1]);
    if (!(r >= 0 && r < ZNR && l >= 0 && c.length === 2)) throw new Error('升の書き方が違います: ' + c);
    const a = -HL + r * ZR, b = a + ZR, p = -HW + l * ZL, q = p + ZL;
    sf += (a + b) / 2; sg += (p + q) / 2; n++;
    if (a < f0) f0 = a; if (b > f1) f1 = b; if (p < g0) g0 = p; if (q > g1) g1 = q;
  }
  return [sf / n, sg / n, f0, f1, g0, g1];
}

// 陣形 name の領域の表。Float64Array[((side×3 + q)×10 + (s−1)) × ZC + c]。side 0=攻撃・1=守備、q 0..2 = ボールが低い（自陣側）→ 中間 → 高い（敵陣側）の順
// （data/zones.js の守備は「相手のビルドアップ（ボールが高い）」から書いてあるので、ここで逆にする）。表のない陣形は null（従来の持ち場の式を使う）。
// custom = 入力の teams[k].zones（{att, def}。data/zones.js の1陣形ぶんと同じ形）があれば、陣形の表の代わりにそれを使う（ビューアのゾーン編集用）
export function buildZones(name, custom) {
  const Z = custom || ZONES[name];
  if (!Z) return null;
  const out = new Float64Array(2 * 3 * 10 * ZC);
  for (let side = 0; side < 2; side++) {
    const T = side === 0 ? Z.att : Z.def;
    if (!T || T.length !== 3) throw new Error('局面は3つ必要です: ' + name);
    for (let q = 0; q < 3; q++) {
      const row = T[side === 0 ? q : 2 - q];
      if (!row || row.length !== 10) throw new Error('スロットは10人分必要です: ' + name);
      for (let s = 0; s < 10; s++) out.set(region(row[s]), ((side * 3 + q) * 10 + s) * ZC);
    }
  }
  return out;
}

// 退場者が出たときの領域の表（v34）: 退場した選手（持ち場番号 1〜10 のビット mask）の領域を、中心が近い味方2人（0.5・0.3）が引き継ぐ。
// 受け継ぐ側は、中心が退場者の中心へ寄り（係数 0.4×重み）、範囲が退場者の範囲を含む方向へ広がる（重みの分だけ）。局面・攻守ごとに計算する。Z は変えず、新しい表を返す
export function zonesMinus(Z, mask) {
  const out = Float64Array.from(Z), W = [0.5, 0.3];
  for (let r = 1; r < 11; r++) {
    if (!(mask & (1 << r))) continue;
    for (let ph = 0; ph < 6; ph++) { // 攻守×3局面
      const base = ph * 10 * ZC, ro = base + (r - 1) * ZC;
      const cand = [];
      for (let q = 1; q < 11; q++) {
        if (q === r || (mask & (1 << q))) continue;
        const o = base + (q - 1) * ZC, dx = out[o] - out[ro], dy = out[o + 1] - out[ro + 1];
        cand.push([dx * dx + dy * dy, o]);
      }
      cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (let u = 0; u < 2 && u < cand.length; u++) {
        const o = cand[u][1], w = W[u];
        out[o] += 0.4 * w * (out[ro] - out[o]); out[o + 1] += 0.4 * w * (out[ro + 1] - out[o + 1]);
        out[o + 2] += w * (Math.min(out[o + 2], out[ro + 2]) - out[o + 2]); out[o + 3] += w * (Math.max(out[o + 3], out[ro + 3]) - out[o + 3]);
        out[o + 4] += w * (Math.min(out[o + 4], out[ro + 4]) - out[o + 4]); out[o + 5] += w * (Math.max(out[o + 5], out[ro + 5]) - out[o + 5]);
      }
    }
  }
  return out;
}

// 退場時の自動継承表を、升の書式で取り出す（v41。ゲームが退場後の配置編集を開くとき、初期値に出す）。
// 陣形 name（custom = 自分の表 {att, def}。あればそれが土台）で、持ち場 gone（1〜10）が退場したときの表 = zonesMinus と同じ引き継ぎを、data/zones.js と同じ書式 {att, def} で返す（表のない陣形は null）。
// 引き継ぐ側（近い味方2人）は、領域の中心と範囲を最もよく写す1〜3升（つながった升）に当てはめる。それ以外の人と、退場した人の行は元の表のまま（元の表の升の書き方を保つ）。当てはめは丸め（升の粗さ）の分だけ、zonesMinus の数値とずれる。
let SHAPES = null;
function shapes() { // 6行×5レーンの、つながった1〜3升の集まり全部（[行,レーン]の並び）と、その領域の数値
  if (SHAPES) return SHAPES;
  const seen = new Set(), out = [];
  const key = (cs) => cs.map(([r, l]) => r * 5 + l).sort((a, b) => a - b).join(',');
  const add = (cs) => { const k = key(cs); if (seen.has(k)) return false; seen.add(k); out.push(cs); return true; };
  let cur = []; for (let r = 0; r < ZNR; r++) for (let l = 0; l < 5; l++) { const cs = [[r, l]]; add(cs); cur.push(cs); }
  for (let n = 2; n <= 3; n++) {
    const nxt = [];
    for (const cs of cur) for (const [r, l] of cs) for (const [dr, dl] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr, ll = l + dl;
      if (rr < 0 || rr >= ZNR || ll < 0 || ll >= 5 || cs.some(([a, b]) => a === rr && b === ll)) continue;
      const ncs = cs.concat([[rr, ll]]); if (add(ncs)) nxt.push(ncs);
    }
    cur = nxt;
  }
  SHAPES = out.map((cs) => { const str = cs.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([r, l]) => r + LANES[l]).join(' '); return { str, n: cs.length, v: region(str) }; });
  return SHAPES;
}
function fitCells(v) {
  let best = null, bc = 1e18;
  for (const sh of shapes()) {
    const c = 2 * Math.sqrt((sh.v[0] - v[0]) * (sh.v[0] - v[0]) + (sh.v[1] - v[1]) * (sh.v[1] - v[1])) + 0.5 * (Math.abs(sh.v[2] - v[2]) + Math.abs(sh.v[3] - v[3]) + Math.abs(sh.v[4] - v[4]) + Math.abs(sh.v[5] - v[5])) + 0.3 * sh.n;
    if (c < bc - 1e-9) { bc = c; best = sh.str; }
  }
  return best;
}
export function tenZonesTab(name, custom, gone) {
  const T = custom || ZONES[name];
  if (!T) return null;
  if (!Number.isInteger(gone) || gone < 1 || gone > 10) throw new Error('退場する持ち場は 1〜10 の整数です');
  const Z0 = buildZones(name, custom), Z1 = zonesMinus(Z0, 1 << gone);
  const out = { att: T.att.map((q) => q.slice()), def: T.def.map((q) => q.slice()) };
  for (let side = 0; side < 2; side++) for (let q = 0; q < 3; q++) for (let s = 0; s < 10; s++) {
    if (s === gone - 1) continue;
    const o = ((side * 3 + q) * 10 + s) * ZC; let ch = false;
    for (let c = 0; c < ZC; c++) if (Math.abs(Z1[o + c] - Z0[o + c]) > 1e-9) ch = true;
    if (ch) out[side === 0 ? 'att' : 'def'][side === 0 ? q : 2 - q][s] = fitCells(Array.from(Z1.subarray(o, o + ZC)));
  }
  return out;
}

// 表 T（{att, def}）の1人ぶん（番号 slot 1〜10）の6局面を、奥行 dd = [攻撃時, 守備時]（m。前が＋）・横 lf 倍へ動かして、近い1〜3升に当てはめ直す純関数。
// 他の人の升の書き方はそのまま。T は変えず、新しい表を返す（役割の雛形。陣形は roleZones、配置は shapeRoleZones から）
export function shiftZonesRow(T, slot, dd, lf) {
  if (!T || !T.att || !T.def) throw new Error('表は {att, def} の形です');
  if (!Number.isInteger(slot) || slot < 1 || slot > 10) throw new Error('番号は 1〜10 の整数です');
  if (!Array.isArray(dd) || dd.length !== 2 || !dd.every(Number.isFinite) || !Number.isFinite(lf)) throw new Error('ずれは dd=[攻撃, 守備]・lf=横の倍率の数です');
  const out = { att: T.att.map((q) => q.slice()), def: T.def.map((q) => q.slice()) };
  shiftRow(out, slot, dd, lf);
  return out;
}
function shiftRow(out, slot, dd, lf) {
  const cl = (x) => Math.max(-HW, Math.min(HW, x));
  for (const side of ['att', 'def']) for (let q = 0; q < 3; q++) {
    const v = region(out[side][q][slot - 1]), d = dd[side === 'att' ? 0 : 1];
    let lo = v[2] + d, hi = v[3] + d; // 奥行の範囲を動かす（ピッチの外へは出さず、幅を保つ）
    if (hi > HL) { lo -= hi - HL; hi = HL; }
    if (lo < -HL) { hi += -HL - lo; lo = -HL; }
    out[side][q][slot - 1] = fitCells([v[0] + (lo - v[2]), cl(v[1] * lf), lo, hi, cl(v[4] * lf), cl(v[5] * lf)]);
  }
}

// 役割を変えた枠の領域を、標準の表＋役割の差分（data/roles.js の ROLE_DELTA）から作り直す（役割の選択 S1）。
// name = 陣形・roles = { '5': 'WG', … }（標準と同じ・空なら変更なし）・custom = 土台の表（省略は陣形の標準の表）。
// 変えた枠だけ shiftZonesRow と同じ式で動かす。他の枠の升の書き方はそのまま。
// 変更が無い・表の無い陣形は null（従来の表を使う）。返す表は data/zones.js と同じ書式 {att, def}（ゾーン編集の初期値・エンジン入力 zones にそのまま使える）
export function roleZones(name, custom, roles) {
  const ch = resolveRoles(name, roles), T = custom || ZONES[name];
  if (!ch.length || !T) return null;
  const out = { att: T.att.map((q) => q.slice()), def: T.def.map((q) => q.slice()) };
  for (const c of ch) shiftRow(out, c.slot, c.shift.dd, c.shift.lf);
  return out;
}

// 配置（teams[k].shape）の役割らしい表の雛形（層3 L3-1。docs/design/zones-layer3.md §3・§5）。
// T = 土台の表（省略は位置からの表 shapeZones(shape)）。roles = { 番号: 役割 }（番号は shape の順番。検査は resolveShapeRoles と同じ・不正は例外）。
// 標準と違う役割の人の行だけ ROLE_DELTA・横の倍率でずらす。変更が無ければ T（省略時は shapeZones の表）をそのまま返す。
// エンジンは自動では使わない（B2′: 配置の役割はクラスだけ）。画面の「役割らしく」で入力 zones に入れる用
export function shapeRoleZones(shape, T, roles) {
  const ch = resolveShapeRoles(shape, roles), base = T || shapeZones(shape);
  if (!ch.length) return base;
  const out = { att: base.att.map((q) => q.slice()), def: base.def.map((q) => q.slice()) };
  for (const c of ch) shiftRow(out, c.slot, c.shift.dd, c.shift.lf);
  return out;
}

// ボールの位置 sfx（自チームの向きで m）から、3つの局面の混ぜ具合 w[0..2]（低い・中間・高い）
export function phaseW(sfx, w) {
  const t = sfx < -ZK ? -1 : sfx > ZK ? 1 : sfx / ZK;
  w[0] = t < 0 ? -t : 0; w[2] = t > 0 ? t : 0; w[1] = 1 - (t < 0 ? -t : t);
}
