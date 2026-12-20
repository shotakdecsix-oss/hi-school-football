// 見た目の設定（テーマ）の中身。純粋な関数と、端末の設定（localStorage。セーブとは別）の読み書き。
// プリセット: 'pop'（標準。ds-dark なし＝従来の見た目）・'dark'（ds-dark）・'custom'（ds-dark を土台に基本の 4 色だけ変える）。
// 保存キー: hsf:ui:theme（'pop'|'dark'|'custom'）・hsf:ui:themeCustom（{bg,text,border,accent,accentMode}）。不正・読めないときは標準（ポップ）。
import {contrastRatio, onAccent} from './onAccent.js';
import {readPreference} from './preferences.js';

export const MODES = ['pop', 'dark', 'custom'];
export const DEFAULT_CUSTOM = Object.freeze({bg: '#0B0F0E', text: '#F8FAFC', border: '#2D3833', accent: '#7E22CE', accentMode: 'school'});
export const MIN_TEXT = 4.5, MIN_BORDER = 1.3, MIN_ACCENT = 3;
const HEX = /^#[0-9a-fA-F]{6}$/;
export const isHex = v => typeof v === 'string' && HEX.test(v);
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
/** a から b へ t（0〜1）だけ寄せた不透明色 */
export function mix(a, b, t) { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); }

/** 背景と文字から作る面（すべて不透明） */
export function surfaces(bg, text) {
  return {nav: mix(bg, text, 0.03), panel: mix(bg, text, 0.05), tile: mix(bg, text, 0.11), raised: mix(bg, text, 0.18), disabled: mix(bg, text, 0.07)};
}
/** 色 c を背景 bg から遠ざける向き（白か黒、bg とのコントラストが大きいほう）へ寄せる */
const away = bg => (contrastRatio(bg, '#FFFFFF') >= contrastRatio(bg, '#000000') ? '#FFFFFF' : '#000000');
/** 文字は、背景と一番明るい面（raised）の両方に対して 4.5 以上にする */
function fixText(bg, text) {
  const target = away(bg), worst = t => Math.min(contrastRatio(t, bg), contrastRatio(t, surfaces(bg, t).raised), contrastRatio(t, surfaces(bg, t).panel));
  let t = text, i = 0;
  while (worst(t) < MIN_TEXT && i < 40) { t = mix(t, target, 0.1); i++; }
  return worst(t) >= MIN_TEXT ? t : target;
}
function fixBorder(bg, text, border) {
  const panel = surfaces(bg, text).panel; let b = border, i = 0;
  while (Math.min(contrastRatio(b, panel), contrastRatio(b, bg)) < MIN_BORDER && i < 40) { b = mix(b, text, 0.08); i++; }
  return b;
}
function fixAccent(bg, text, accent) {
  let a = accent, i = 0;
  while (contrastRatio(a, bg) < MIN_ACCENT && i < 40) { a = mix(a, away(bg), 0.1); i++; }
  return a;
}
/** 入力を整える。不正な色は既定に戻し、読めない組み合わせは補正する。notes に補正した項目（'text'|'border'|'accent'|'invalid'）。 */
export function normalizeCustom(input) {
  const src = input && typeof input === 'object' ? input : {}, notes = [];
  const pick = k => (isHex(src[k]) ? src[k].toUpperCase() : (notes.includes('invalid') || notes.push('invalid'), DEFAULT_CUSTOM[k]));
  let bg = pick('bg'), text = pick('text'), border = pick('border'), accent = pick('accent');
  const accentMode = src.accentMode === 'fixed' ? 'fixed' : 'school';
  if (src.accentMode !== undefined && src.accentMode !== 'fixed' && src.accentMode !== 'school') notes.push('invalid');
  const worstOf = (b, t) => Math.min(contrastRatio(t, b), contrastRatio(t, surfaces(b, t).raised), contrastRatio(t, surfaces(b, t).panel));
  const t2 = fixText(bg, text); if (t2 !== text) { text = t2; notes.push('text'); }
  // 中間の明るさの背景では、どの文字色でも一番明るい面に届かないことがある。そのときは背景を文字から遠ざける。
  for (let i = 0; i < 30 && worstOf(bg, text) < MIN_TEXT; i++) { bg = mix(bg, contrastRatio(text, '#FFFFFF') >= contrastRatio(text, '#000000') ? '#FFFFFF' : '#000000', 0.1); if (!notes.includes('bg')) notes.push('bg'); }
  const b2 = fixBorder(bg, text, border); if (b2 !== border) { border = b2; notes.push('border'); }
  const a2 = fixAccent(bg, text, accent); if (a2 !== accent) { accent = a2; notes.push('accent'); }
  return {value: {bg, text, border, accent, accentMode}, notes};
}
/** custom（normalize 済み）から、ルートに置く CSS 変数を作る。schoolAccent は学校色（--t0）。 */
export function deriveVars(custom, schoolAccent) {
  const {bg, text, border, accentMode} = custom, s = surfaces(bg, text);
  const muted = k => { let t = k, c = mix(text, bg, t); while (t > 0 && contrastRatio(c, s.raised) < MIN_TEXT) { t -= 0.05; c = mix(text, bg, Math.max(0, t)); } return c; };
  let accent = accentMode === 'school' && isHex(schoolAccent) ? schoolAccent.toUpperCase() : custom.accent;
  accent = fixAccent(bg, text, accent);
  const divider = mix(border, bg, 0.4), bevel = mix(border, text, 0.35), neo = mix(bg, '#000000', 0.55);
  return {
    '--bg-app': bg, '--bg-nav': s.nav, '--bg-panel': s.panel, '--bg-tile': s.tile, '--bg-raised': s.raised, '--bg-disabled': s.disabled,
    '--ds-border': border, '--ds-divider': divider, '--bevel-top': bevel, '--neo-border': neo,
    '--shadow-bevel': `inset 0 1px 0 ${bevel}`, '--shadow-neo': `0 3px 0 ${neo}`, '--shadow-neo-pressed': `0 1px 0 ${neo}`,
    '--text-main': text, '--text-sub': muted(0.2), '--ds-text-muted': muted(0.4), '--text-disabled': mix(text, bg, 0.65),
    '--ds-color-scheme': contrastRatio(bg, '#FFFFFF') >= contrastRatio(bg, '#000000') ? 'dark' : 'light',
    '--ds-focus-ring': text,
    '--home-accent': accent, '--on-accent': onAccent(accent),
    '--home-accent-surface': mix(s.tile, accent, 0.22), '--home-accent-deep': mix(s.panel, accent, 0.14),
  };
}
const applied = new WeakMap();
/** ルート（html）に見た目の変数を置く。mode が custom 以外なら置いたものを外す。学校色は root の --t0 から読む。 */
export function applyAppearance(root, mode, customRaw) {
  for (const k of applied.get(root) || []) root.style.removeProperty(k);
  applied.set(root, []);
  if (mode !== 'custom') return {};
  const {value} = normalizeCustom(customRaw), vars = deriveVars(value, root.style.getPropertyValue('--t0').trim());
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  applied.set(root, Object.keys(vars));
  return vars;
}
export const validMode = v => MODES.includes(v);
export const validCustom = v => v !== null && typeof v === 'object' && !Array.isArray(v);
/** 端末の設定から読む（storage を渡せば試験できる）。読めない・不正は標準（ポップ）と既定のカスタム。 */
export function readAppearance(storage) {
  const mode = readPreference('theme', 'pop', {valid: validMode}, storage);
  const custom = normalizeCustom(readPreference('themeCustom', DEFAULT_CUSTOM, {valid: validCustom}, storage)).value;
  return {mode, custom};
}
