// バーの共通部品（4モード）。順1は部品だけで、まだどの画面も使わない。
// 規格: docs/design/バーの棚卸しと規格案.md §2。形は bars.css、色は呼ぶ側の class。
import { html } from './vendor/preact-htm.js';

if (typeof document !== 'undefined' && !document.querySelector('link[data-bars]')) {
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = new URL('./bars.css', import.meta.url).href; link.dataset.bars = '';
  document.head.append(link);
}
const cls = (...a) => a.filter(Boolean).join(' ');

// items: [{ id, label, disabled }]
const buttons = (items, current, onSelect) => items.map((t) => html`<button key=${t.id} type="button" disabled=${t.disabled} aria-pressed=${t.id === current} onClick=${() => onSelect(t.id)}>${t.label}</button>`);

export function ModeNav({ items = [], current, onSelect, class: extra }) {
  return html`<nav class=${cls('bar-nav', extra)}>${buttons(items, current, onSelect)}</nav>`;
}
// 並び: 戻る → 中身（紋章・日付・次の試合）→ 右側（保存状態・？・⚙）→ 主ボタン
export function HeadRow({ back, children, right, main, class: extra }) {
  return html`<header class=${cls('bar-head', extra)}>${back}<div class="bar-title">${children}</div>${right}${main}</header>`;
}
export function TabRow({ items = [], current, onSelect, children, class: extra }) {
  return html`<div class=${cls('bar-tabs', extra)}>${buttons(items, current, onSelect)}${children}</div>`;
}
export function OpsRow({ children, more, class: extra }) {
  return html`<div class=${cls('bar-ops', extra)}>${children}${more && html`<div class="bar-more">${more}</div>`}</div>`;
}
