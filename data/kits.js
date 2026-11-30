// ユニフォームの色（見た目だけ。試合の結果・エンジンの入力には関わらない）。
// 学校ごとに kit = { main, alt }（ホーム用・アウェー用のシャツの色）。自校は部の画面で変えられ、他校は校IDから決まる。
import { hashStr } from '../engine/core/rng.js';

export const KIT_PALETTE = ['#e8453c', '#3b7bf0', '#ffcf33', '#2fa84f', '#f28c28', '#7b3fc4', '#1f2d6b', '#8c1d2f', '#18a0a8', '#e85d9b', '#6b4a2b', '#9aa3ad', '#ffffff', '#1d1d1d'];
export const DEFAULT_KIT = { main: '#e8453c', alt: '#3b7bf0' };
const GK_COLORS = ['#ffd60a', '#6fdc4a', '#ff8a3c', '#d94fd0', '#35c8e8', '#222222'];
const hex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export const lum = c => { const [r, g, b] = rgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
export function dist(a, b) { // 色の違い（redmean 近似。0〜約765）
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b), rm = (r1 + r2) / 2, dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}
const NEAR = 150; // これより近い色は見分けにくい
export function validKit(k) { return !!k && hex(k.main) && hex(k.alt); }
// パンツ・ソックスの色は任意（mainShorts・mainSocks・altShorts・altSocks。無ければシャツから自動）。
export const KIT_PARTS = ['mainShorts', 'mainSocks', 'altShorts', 'altSocks', 'mainSub', 'altSub']; // 色。mainSub・altSub は柄のもう1色
export const KIT_PATTERNS = [['', '無地'], ['v', '縦縞'], ['h', '横縞'], ['half', '左右半分']]; // mainPat・altPat
const withParts = (src, out) => { for (const p of KIT_PARTS) if (hex(src?.[p])) out[p] = src[p]; for (const p of ['mainPat', 'altPat']) if (KIT_PATTERNS.some(([v]) => v && v === src?.[p])) out[p] = src[p]; return out; };
// 学校の色。kit があればそれ、なければ校IDから決める（同じ校は常に同じ色）
export function schoolKit(school, id = '') {
  if (validKit(school?.kit)) return withParts(school.kit, { main: school.kit.main, alt: school.kit.alt });
  const h = hashStr(String(school?.id ?? id)), a = KIT_PALETTE[h % KIT_PALETTE.length];
  let b = KIT_PALETTE[(h >>> 8) % KIT_PALETTE.length]; if (dist(a, b) < 200) b = KIT_PALETTE[(KIT_PALETTE.indexOf(b) + 5) % KIT_PALETTE.length];
  return { main: a, alt: b };
}
const outfit = (shirt, shorts, socks, pat, sub) => ({ shirt, shorts: shorts || (lum(shirt) > 0.6 ? '#222222' : '#f2f2f2'), socks: socks || shirt, ...(pat && sub ? { pat, sub } : {}) });
// ホーム・アウェーとも main を優先し、シャツの配色が近いときだけアウェーを着替える。
// kits=[team0の{main,alt}, team1の{main,alt}]、homeIdx=ホーム側（0=自校）。返り値は [{shirt,shorts,socks,gk:{...}}×2]
export const lift = (c, k = 0.3) => { // 暗い色は少し白へ寄せる（暗い芝・影で黒っぽく潰れるため。色相は保つ）
  const l = lum(c); if (l >= 0.3) return c;
  const t = k * (0.3 - l) / 0.3 + 0.12, [r, g, b] = rgb(c);
  return '#' + [r, g, b].map(v => Math.round(v + (255 - v) * t).toString(16).padStart(2, '0')).join('');
};
const retone = (o, f) => ({ ...o, shirt: f(o.shirt), socks: o.socks === o.shirt ? f(o.shirt) : o.socks });
const shirtColors = o => o.pat ? [o.shirt, o.sub] : [o.shirt];
function shirtsClash(a, b) {
  const colorsA = shirtColors(a), colorsB = shirtColors(b);
  const covered = (from, to) => from.every(c => to.some(d => dist(c, d) < NEAR));
  // 縞の向きだけでは遠目に区別しにくいが、どちらかに明確に違う柄色があれば使える。
  return covered(colorsA, colorsB) && covered(colorsB, colorsA);
}
export function matchKits(kits, homeIdx = 0) {
  const k = [kits?.[0] && validKit(kits[0]) ? kits[0] : DEFAULT_KIT, kits?.[1] && validKit(kits[1]) ? kits[1] : { main: '#3b7bf0', alt: '#ffffff' }];
  const away = 1 - homeIdx, wear = [];
  wear[homeIdx] = retone(outfit(k[homeIdx].main, k[homeIdx].mainShorts, k[homeIdx].mainSocks, k[homeIdx].mainPat, k[homeIdx].mainSub), lift);
  const a = k[away], main = outfit(a.main, a.mainShorts, a.mainSocks, a.mainPat, a.mainSub), alt = outfit(a.alt, a.altShorts, a.altSocks, a.altPat, a.altSub);
  const cand = [retone(main, lift), retone(alt, lift), retone(main, c => lift(c, 0.6)), retone(alt, c => lift(c, 0.6)), outfit('#ffffff'), outfit('#ffe14d'), outfit('#1d1d1d')];
  const home = wear[homeIdx];
  // 予備の3色は互いに NEAR の2倍以上離れているため、ホームの最大2色ですべて塞がることはない。
  wear[away] = cand.find(c => !shirtsClash(c, home));
  const used = wear.flatMap(shirtColors), gk = [];
  for (let t = 0; t < 2; t++) {
    const c = GK_COLORS.find(g => !gk.includes(g) && used.every(u => dist(g, u) >= NEAR)) || GK_COLORS.find(g => !gk.includes(g));
    gk[t] = c;
  }
  return [0, 1].map(t => ({ ...wear[t], gk: { shirt: gk[t], shorts: '#222222', socks: gk[t] } }));
}

// 定番の配色（部の画面で1回押すだけで設定できる）。無い項目は自動
export const KIT_PRESETS = [
  { name: '赤×白（縦縞）', kit: { main: '#e8453c', mainPat: 'v', mainSub: '#ffffff', alt: '#ffffff', altShorts: '#e8453c' } },
  { name: '青×黒（縦縞）', kit: { main: '#2a56c6', mainPat: 'v', mainSub: '#1d1d1d', mainShorts: '#1d1d1d', alt: '#ffffff', altShorts: '#2a56c6' } },
  { name: '緑×白（横縞）', kit: { main: '#2fa84f', mainPat: 'h', mainSub: '#ffffff', alt: '#ffffff', altSocks: '#2fa84f' } },
  { name: '黄×黒', kit: { main: '#ffcf33', mainShorts: '#1d1d1d', mainSocks: '#1d1d1d', alt: '#1d1d1d', altShorts: '#ffcf33' } },
  { name: '紺×白', kit: { main: '#1f2d6b', mainShorts: '#ffffff', alt: '#ffffff', altShorts: '#1f2d6b' } },
  { name: '紫（左右半分）', kit: { main: '#7b3fc4', mainPat: 'half', mainSub: '#ffffff', alt: '#ffffff', altShorts: '#7b3fc4' } },
  { name: 'えんじ×水色', kit: { main: '#8c1d2f', alt: '#8fd3ff', altShorts: '#8c1d2f' } },
  { name: '白×赤', kit: { main: '#ffffff', mainShorts: '#e8453c', mainSocks: '#e8453c', alt: '#e8453c' } },
  { name: '橙×黒（横縞）', kit: { main: '#f28c28', mainPat: 'h', mainSub: '#1d1d1d', mainShorts: '#1d1d1d', alt: '#1d1d1d', altShorts: '#f28c28' } },
];
