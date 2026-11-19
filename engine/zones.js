// ゾーン配置（v21。v23 で 5×10 → 5×6）: data/zones.js の升の表を、エンジンが使う数値（領域の中心・範囲）にする。入力から決まる値（状態ではない）。
// 升は 5レーン × 6行（1行 17.5m・1レーン 13.6m）。2行ずつで自陣・中盤・敵陣の3分の1。領域 = 選手の升の集まりの外側の四角、中心 = 升の中心の平均。
import { ZONES } from '../data/zones.js';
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

// ボールの位置 sfx（自チームの向きで m）から、3つの局面の混ぜ具合 w[0..2]（低い・中間・高い）
export function phaseW(sfx, w) {
  const t = sfx < -ZK ? -1 : sfx > ZK ? 1 : sfx / ZK;
  w[0] = t < 0 ? -t : 0; w[2] = t > 0 ? t : 0; w[1] = 1 - (t < 0 ? -t : t);
}
