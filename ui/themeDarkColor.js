// ダーク時の色の置き換え（純粋な関数。試験: sim/test/themeDark.js）。
// 背景: 明るい色は暗い面の色へ。文字: 暗い色は明るい色へ。線: 明るい色・黒に近い色は中間へ。色相は保つ。
const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)|(?<![\w-])(?:white|black)(?![\w-])/g;

export function parseColor(s) {
  if (s === 'white') return [255, 255, 255, 1];
  if (s === 'black') return [0, 0, 0, 1];
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = [0, 2, 4, 6].map(i => parseInt(h.slice(i, i + 2), 16));
    return [n[0], n[1], n[2], h.length === 8 ? n[3] / 255 : 1];
  }
  const a = s.slice(s.indexOf('(') + 1, -1).split(/[\s,/]+/).filter(Boolean);
  const n = a.map(Number);
  return n.length >= 3 && n.every(Number.isFinite) ? [n[0], n[1], n[2], n.length > 3 ? n[3] : 1] : null;
}
export function luminance([r, g, b]) {
  const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const chroma = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b);
const VIVID = 110; // これより鮮やかな色は意味のある色として残す
function withLightness([r, g, b, a], l, maxS) {
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, d = max - min, mid = (max + min) / 2;
  let h = 0;
  if (d) h = max === r / 255 ? ((g - b) / 255 / d + 6) % 6 : max === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
  const s = d ? Math.min(maxS, d / (1 - Math.abs(2 * mid - 1) || 1)) : 0;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(h % 2 - 1)), m = l - c / 2;
  const [p, q, t] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
  const v = [p, q, t].map(k => Math.round((k + m) * 255));
  return a < 1 ? `rgba(${v[0]}, ${v[1]}, ${v[2]}, ${a})` : `rgb(${v[0]}, ${v[1]}, ${v[2]})`;
}
const surface = c => {
  const L = luminance(c);
  return c[3] < 0.35 || chroma(c) > VIVID || L <= 0.16 ? null : withLightness(c, 0.09 + (1 - L) * 0.14, 0.3);
};
const ink = c => {
  const L = luminance(c);
  return c[3] < 0.35 || L > 0.22 ? null : withLightness(c, Math.max(0.68, 0.86 - L * 0.8), 0.6);
};
const line = c => {
  const L = luminance(c);
  return c[3] < 0.35 || chroma(c) > VIVID || (L > 0.03 && L < 0.2) ? null : withLightness(c, L >= 0.2 ? 0.27 : 0.32, 0.25);
};

// プロパティ名（独自の変数は名前）から役割を決める
export function roleOf(prop) {
  if (prop.startsWith('--')) {
    if (/ink|text/.test(prop)) return ink;
    if (/line|rule|border/.test(prop)) return line;
    return /paper|bg|surface|panel|mint|tile|white|lilac|inset/.test(prop) ? surface : null;
  }
  if (prop === 'color' || prop === '-webkit-text-fill-color') return ink;
  if (/^background(-color|-image)?$/.test(prop)) return surface;
  if (/^(border|outline)/.test(prop) && !/radius|width|style|spacing|collapse|image|offset/.test(prop)) return line;
  return null;
}
const replace = (value, map) => value.replace(COLOR, s => { const c = parseColor(s); return (c && map(c)) || s; });

const ACCENT_TEXT = /^var\(--(accent|home-accent|game-blue|game-deep-blue)\)$/;
// decls は同じルールの [prop, value]。背景を明るいまま残すルール（鮮やかな色）の文字は変えない
export function darkValue(prop, value, decls = []) {
  const map = roleOf(prop);
  if (!map) return value;
  // アクセント（学校色）をそのまま文字にすると、濃い色は暗い面で読めないので、文字色へ寄せる
  if (prop === 'color' && ACCENT_TEXT.test(value)) return `color-mix(in srgb, ${value} 50%, var(--text-main))`;
  if (map === ink && !prop.startsWith('--')) {
    const kept = decls.some(([p, v]) => /^background(-color|-image)?$/.test(p) && (v.match(COLOR) || []).some(s => {
      const c = parseColor(s); return c && c[3] >= 0.35 && chroma(c) > VIVID && luminance(c) > 0.2;
    }));
    if (kept) return value;
  }
  return replace(value, map);
}
