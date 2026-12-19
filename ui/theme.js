// 校のユニフォーム色に合わせた画面の色（既定オン。設定で切れる）。CSS の暗い緑系・黄色の色は var(--tN,既定色)（tools/themeCss.py）。
// ここでは色相をユニ色に置き換え、文字・強調色は暗い背景で読めるよう明度を保つ（AA 4.5 以上を目安）。
import {THEME_TOKENS} from './themeTokens.js';
import {onAccent} from './onAccent.js';

const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 3 - 1), 16) / 255);
export function rgb2hsl([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1)), h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
export function hsl2hex(h, s, l) {
  const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return '#' + [f(0), f(8), f(4)].map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
}
const lin = v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
export const luminance = h => { const [r, g, b] = hex2rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const BG = '#0a1712', MIN_TEXT = 4.8;
export function themeBg(main) { const [kh, ks] = rgb2hsl(hex2rgb(main)); return hsl2hex(kh, 0.28 * Math.min(1, ks / 0.5), 0.07); }
// ユニ色 main（'#rrggbb'）→ { '--t0': '#…', … }
export function themeVars(main) {
  if (!/^#[0-9a-fA-F]{6}$/.test(main || '')) return {};
  const [kh, ks] = rgb2hsl(hex2rgb(main)), satK = Math.min(1, ks / 0.5), neutral = ks < 0.15;
  const out = {}, bgNew = themeBg(main);
  for (const [n, orig, kind] of THEME_TOKENS) {
    const [, s, l] = rgb2hsl(hex2rgb(orig));
    let c;
    if (kind === 'accent') c = hsl2hex(kh, neutral ? 0 : Math.max(0.45, ks), Math.max(0.6, Math.min(0.85, l)));
    else c = hsl2hex(kh, s * satK, l);
    // 背景より明るい文字色（灰緑の文字など）は背景との比を保証する
    if (kind === 'chrome' && contrast(orig, BG) >= 4.5) { let ll = l; while (contrast(c, bgNew) < MIN_TEXT && ll < 0.97) { ll += 0.02; c = hsl2hex(kh, s * satK, ll); } }
    if (kind === 'accent') { let ll = Math.max(0.6, l); while (contrast(c, bgNew) < MIN_TEXT && ll < 0.97) { ll += 0.02; c = hsl2hex(kh, neutral ? 0 : Math.max(0.45, ks), ll); } }
    out['--t' + n] = c;
  }
  return out;
}
export function applyTheme(root, main, enabled = true) {
  for (const [n] of THEME_TOKENS) root.style.removeProperty('--t' + n);
  for (const k of ['--home-accent', '--on-accent']) root.style.removeProperty(k);
  if (!enabled) return;
  const vars = themeVars(main);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  // 第2段: 共通デザイン変数。自校色 1 色（暗い面で読める明度の強調色 --t0）と、その上に載せる文字色。
  if (vars['--t0']) { root.style.setProperty('--home-accent', vars['--t0']); root.style.setProperty('--on-accent', onAccent(vars['--t0'])); }
}
