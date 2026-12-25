// ユニフォームの色（見た目だけ。試合の結果・エンジンの入力には関わらない）。
// 学校ごとに kit = { main, alt }（ホーム用・アウェー用のシャツの色）。自校は部の画面で変えられ、他校は校IDから決まる。
import { hashStr } from '../engine/core/rng.js';

export const KIT_PALETTE = ['#e8453c', '#3b7bf0', '#ffcf33', '#2fa84f', '#f28c28', '#7b3fc4', '#1f2d6b', '#8c1d2f', '#18a0a8', '#e85d9b', '#6b4a2b', '#9aa3ad', '#ffffff', '#1d1d1d'];
export const DEFAULT_KIT = { main: '#e8453c', alt: '#3b7bf0' };
const GK_COLORS = ['#ffd60a', '#6fdc4a', '#ff8a3c', '#d94fd0', '#35c8e8'];
// 予備同士は redmean の各重みの下限で測っても 350 以上離れている。
// 柄を含むフィールドの最大4色と先に決めるGK色は、各1候補までしか塞がない。
const RESERVE_SHIRTS = ['#ffffff', '#ffff00', '#2d96d2', '#00f000', '#f04b0f', '#f01eff'];
const hex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export const lum = c => { const [r, g, b] = rgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
export function dist(a, b) { // 色の違い（redmean 近似。0〜約765）
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b), rm = (r1 + r2) / 2, dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}
const NEAR = 175; // 調整後の表示色で比べる（redmean）
// redmean が NEAR 以上でも小さな丸では見分けにくい組（白と薄い灰色など、色味の無い明るさの近い色）。
const chroma = c => Math.max(...rgb(c)) - Math.min(...rgb(c));
export function similarColors(a, b) { return dist(a, b) < NEAR || (chroma(a) < 40 && chroma(b) < 40 && Math.abs(lum(a) - lum(b)) < 0.35); }
// 芝（緑）に紛れる色。黄緑〜緑の色相で、色味がはっきりしているもの。色は替えず、2D の丸に縁取りを足す。
export function grassLike(c) {
  const [r, g, b] = rgb(c), d = chroma(c);
  if (d < 60 || g !== Math.max(r, g, b)) return false;
  const hue = 60 * ((b - r) / d + 2); // 緑が最大のときの色相（60〜180°）
  return hue >= 70 && hue <= 165;
}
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
const toHex = (channels) => '#' + channels.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
function shirtTone(color) {
  const channels = rgb(color), low = Math.min(...channels), high = Math.max(...channels);
  const base = lum(color) * 255, spread = high - low;
  // 雨や逆光でシャツが沈む分を補う。白・灰・黒に近い色は無彩色のまま明るくする。
  const bright = Math.min(255, Math.max(120, base + (spread < 26 ? 30 : 20)));
  if (spread < 26) return toHex(channels.map(v => Math.min(255, v + bright - base)));
  const target = Math.min(bright, 255 - (high - base) * 82 / spread);
  const gain = Math.min(Math.max(82, spread + 36) / spread, target / (base - low), (255 - target) / (high - base));
  return toHex(channels.map(v => target + (v - base) * gain));
}
function matchOutfit(kit, side) {
  const shirt = shirtTone(kit[side]), pat = kit[side + 'Pat'], sub = kit[side + 'Sub'];
  const original = outfit(kit[side], kit[side + 'Shorts']);
  return outfit(shirt, original.shorts, kit[side + 'Socks'], pat, pat && hex(sub) ? shirtTone(sub) : null);
}
const shirtColors = o => o.pat ? [o.shirt, o.sub] : [o.shirt];
// 小さな選手では柄の2色が混ざって見えるため、シャツ全体の色も比べる。
function shirtAverage(o) {
  if (!o.pat) return o.shirt;
  const sub = rgb(o.sub);
  return toHex(rgb(o.shirt).map((v, i) => (v + sub[i]) / 2));
}
function shirtsClash(a, b) {
  const colorsA = shirtColors(a), colorsB = shirtColors(b);
  const covered = (from, to) => from.every(c => to.some(d => similarColors(c, d)));
  return similarColors(shirtAverage(a), shirtAverage(b)) || (covered(colorsA, colorsB) && covered(colorsB, colorsA));
}
// ホーム・アウェーとも main を優先し、近いときはアウェーから着替える。
export function matchKits(kits, homeIdx = 0) {
  const k = [kits?.[0] && validKit(kits[0]) ? kits[0] : DEFAULT_KIT, kits?.[1] && validKit(kits[1]) ? kits[1] : { main: '#3b7bf0', alt: '#ffffff' }];
  const away = 1 - homeIdx, wear = [];
  wear[homeIdx] = matchOutfit(k[homeIdx], 'main');
  const a = k[away], main = matchOutfit(a, 'main'), alt = matchOutfit(a, 'alt');
  const cand = [main, alt, ...RESERVE_SHIRTS.map(c => outfit(c))];
  const home = wear[homeIdx];
  wear[away] = cand.find(c => !shirtsClash(c, home));
  const used = wear.flatMap(shirtColors), gk = [];
  for (let t = 0; t < 2; t++) {
    const c = [...GK_COLORS, ...RESERVE_SHIRTS].find(g => [...used, ...gk].every(u => !similarColors(g, u)));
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
// 選手の絵（演出）に着せるユニフォーム { shirt, pat?, sub? }。colors は matchKits の戻り値、gk ならキーパーの色。無ければ undefined（従来の絵）
export const wornKit = (colors, side, gk) => { const c = colors?.[side]; return c ? (gk ? { shirt: c.gk.shirt } : c) : undefined; };
// 試合の外の演出: その学校・クラブの色（ホームで着る色）
export const teamKit = (kit, gk) => wornKit(matchKits([kit], 0), 0, gk);
