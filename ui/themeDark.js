// ダーク設定（ダーク／暗いカスタム）を、全モード・全画面にかける共通の規則。画面ごとの指定は足さない。
// 1) <html class=theme-dark> を付ける（面・文字の変数の置き換えは themeDark.css）。
// 2) スタイルシートに直接書かれた明るい背景・暗い文字・線の色を、色相を保ったまま暗い面の色へ置き換える。
//    ルールの中身をその場で書き換えるので、優先順位は変わらない。ポップに戻すと元の値に戻す。
// 鮮やかな色（決定ボタン・選択色・学校色など）と、インラインの色・SVG の絵は変えない。
import {applyAppearance, readAppearance} from './themeCore.js';
import {contrastRatio} from './onAccent.js';
import {darkValue} from './themeDarkColor.js';

// 書き換えないファイル: 絵そのもの（retirement・trainingScene）、自分でダーク版を持つもの（resultCard）、色の定義（tokens）
const KEEP_FILE = /\/(retirement|trainingScene|resultCard|tokens)\.css/;
const ART_SELECTOR = /\.(mode-art|title-hero|title-stage)(?![\w-])/;
const saved = new Map(); // style -> [[prop, value, priority]]
let on = false;

function paint(rule) {
  if (ART_SELECTOR.test(rule.selectorText)) return;
  const style = rule.style;
  if (saved.has(style)) return;
  const decls = [...style].map(p => [p, style.getPropertyValue(p), style.getPropertyPriority(p)]);
  // var() を含む一括指定は個別の値が空になるので、一括指定の文字列も見る
  for (const p of ['background', 'border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-color', 'outline']) {
    const v = style.getPropertyValue(p);
    if (v.includes('var(') && !decls.some(d => d[0] === p)) decls.push([p, v, style.getPropertyPriority(p)]);
  }
  const changes = [];
  for (const [prop, value, priority] of decls) {
    if (!value) continue;
    const next = darkValue(prop, value, decls);
    if (next !== value) changes.push([prop, value, priority, next]);
  }
  if (!changes.length) return;
  saved.set(style, changes.map(c => c.slice(0, 3)));
  for (const [prop, , priority, next] of changes) style.setProperty(prop, next, priority);
}
function walk(sheet) {
  if (!sheet || KEEP_FILE.test(sheet.href || '')) return;
  let rules;
  try { rules = sheet.cssRules; } catch { return; } // 読み込み中・別の場所
  for (const rule of rules) {
    if (rule.styleSheet) walk(rule.styleSheet); // @import
    else if (rule.selectorText !== undefined && rule.style) paint(rule);
    else if (rule.cssRules && !rule.name) walk(rule); // @media・@supports（@keyframes は除く）
  }
}
const paintAll = () => { if (on) for (const sheet of document.styleSheets) walk(sheet); };
function restore() {
  for (const [style, decls] of saved) for (const [prop, value, priority] of decls) style.setProperty(prop, value, priority);
  saved.clear();
}

export function isDarkAppearance({mode, custom}) {
  return mode === 'dark' || (mode === 'custom' && contrastRatio(custom.bg, '#FFFFFF') >= contrastRatio(custom.bg, '#000000'));
}
function apply() {
  const root = document.documentElement, look = readAppearance();
  applyAppearance(root, look.mode, look.custom); // カスタムの面の色は、設定画面の無いモードでも使う
  const next = isDarkAppearance(look);
  root.classList.toggle('theme-dark', next);
  if (next !== on) { on = next; if (on) paintAll(); else restore(); }
}

export function installThemeDark() {
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = new URL('./themeDark.css', import.meta.url).href; link.dataset.themeDark = '';
  document.head.append(link);
  // あとから読む CSS（各モード・部品）も同じ規則で
  document.addEventListener('load', e => { if (e.target.tagName === 'LINK') paintAll(); }, true);
  new MutationObserver(paintAll).observe(document.head, {childList: true});
  addEventListener('hsf:preference', e => { if (String(e.detail).startsWith('theme')) apply(); });
  addEventListener('storage', apply);
  apply();
}
