// バーの共通部品（4モード）。順2でタブ行（TabRow）、順3で左ナビ（ModeNav）、順4で見出し行（HeadRow）を全モードで使用。OpsRow はまだ使わない。
// 規格: docs/design/バーの棚卸しと規格案.md §2。形は bars.css、色は呼ぶ側の class。
import {SoundSettings} from './matchControls.js';
import { html, render, useRef, useState, useEffect, useLayoutEffect } from './vendor/preact-htm.js';

if (typeof document !== 'undefined' && !document.querySelector('link[data-bars]')) {
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = new URL('./bars.css', import.meta.url).href; link.dataset.bars = '';
  document.head.append(link);
}
const cls = (...a) => a.filter(Boolean).join(' ');

// items: [{ id, label, disabled }]
const buttons = (items, current, onSelect) => items.map((t) => html`<button key=${t.id} type="button" disabled=${t.disabled} aria-pressed=${t.id === current} onClick=${() => onSelect(t.id)}>${t.label}</button>`);

// 左ナビ（縦画面は下の帯）。items: [{ id, label, icon, mark, disabled }]。lead はボタンの前（サクセスの主人公の顔）。
// 中身を横に置く側の余白は bars.css（.shell・.nat-home は grid の列 --nav-w、ほかは自動）。
export function ModeNav({ items = [], current, onSelect, lead, label = '画面切り替え', class: extra }) {
  return html`<nav class=${cls('bar-nav', extra)} aria-label=${label}>${lead}${items.map((t) => html`<button key=${t.id} type="button" disabled=${t.disabled} aria-current=${t.id === current ? 'page' : null} onClick=${() => onSelect(t.id)}>${t.icon}${t.label}${t.mark}</button>`)}</nav>`;
}
// 並び: 戻る → 中身（紋章・日付・次の試合）→ 右側（保存状態・？・⚙）→ 主ボタン。
// 保存状態は class="bar-state" を付ける（狭いときに最初に縮む）。
export function HeadRow({ back, children, right, main, slot, class: extra }) {
  return html`<header class=${cls('bar-head', extra)}>${back}<div class="bar-title">${children}</div>${right}${main}${slot ? html`<div class="bar-main" data-head-main=""></div>` : null}</header>`;
}
// 画面の中身が持つ主ボタン（週・節を進める）を、見出し行の右端（HeadRow slot の置き場）に出す。
// 選びかけなどの状態は中身の側に置いたまま。中身を隠している間は hidden で消す。
export function HeadMain({ children, hidden }) {
  const [slot, setSlot] = useState(undefined);
  useLayoutEffect(() => setSlot(document.querySelector('[data-head-main]')), []);
  useLayoutEffect(() => { if (slot) render(hidden ? null : children, slot); });
  useLayoutEffect(() => () => { if (slot) render(null, slot); }, [slot]);
  // 見出し行が無い場所では、ボタンが消えないようにその場に出す
  return slot === null && !hidden ? children : null;
}
// サクセス・J・代表の ⚙。セーブ・タイトルは見出し行に並べず、この中に置く（children はボタン。押すと閉じる）。
export function GearMenu({ children }) {
  const ref = useRef(null), close = () => ref.current.close();
  return html`<button type="button" class="bar-gear" aria-label="設定" title="設定" onClick=${() => ref.current.showModal()}>⚙</button>
    <dialog ref=${ref} class="bar-gear-dialog" aria-label="設定"><div class="bar-gear-title"><h2>設定</h2><button type="button" onClick=${close}>閉じる</button></div>
      <div class="bar-gear-actions" onClick=${close}>${children}</div><${SoundSettings}/></dialog>`;
}
// lead=タブの前（戻る・名前など）、children=タブの後（？・保存・進むなど）。タブの列だけ横に流れる。
export function TabRow({ lead, items = [], current, onSelect, label, children, class: extra }) {
  const ref = useRef(null), [more, setMore] = useState(false);
  const measure = () => { const e = ref.current; if (e) setMore(e.scrollWidth > e.clientWidth + e.scrollLeft + 2); };
  // 選択中が隠れていたら見える位置へ寄せる
  useLayoutEffect(() => { const e = ref.current, b = e?.querySelector('[aria-pressed=true]'); if (b) e.scrollLeft = Math.max(0, b.offsetLeft - e.clientWidth / 2 + b.offsetWidth / 2); }, [current]);
  useEffect(() => { measure(); });
  useEffect(() => { if (!ref.current || typeof ResizeObserver === 'undefined') return undefined; const o = new ResizeObserver(measure); o.observe(ref.current); return () => o.disconnect(); }, []);
  return html`<div class=${cls('bar-tabs', extra)}>${lead}${items.length ? html`<div class="bar-scroll" role="group" aria-label=${label} ref=${ref} onScroll=${measure}>${buttons(items, current, onSelect)}${more ? html`<span class="tabs-more" aria-hidden="true">›</span>` : null}</div>` : null}${children}</div>`;
}
export function OpsRow({ children, more, class: extra }) {
  return html`<div class=${cls('bar-ops', extra)}>${children}${more && html`<div class="bar-more">${more}</div>`}</div>`;
}
