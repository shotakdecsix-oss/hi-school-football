// 復帰の診断（軽量）: 他アプリから戻ったときのイベント（種類・時刻）と、復帰後の最初のタップが届いた要素を数件だけ覚える。
// 設定の「診断情報」（閉じている。開くと見える）に出す。メモリだけ・保存しない。入力の邪魔をしない（capture・passive・何も止めない）。
import {html,useState} from './vendor/preact-htm.js';
const MAX = 6, ev = [], taps = [], notes = [];
let installed = false, armed = false, resumeAt = -1e9;
const clock = () => { const d = new Date(); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':'); };
const push = (a, x) => { a.unshift(x); if (a.length > MAX) a.pop(); };
const RESUME = new Set(['visible', 'pageshow', 'focus', 'resume']);
export const sinceResume = () => performance.now() - resumeAt;
export function describe(el) {
  if (!el || !el.tagName) return '（なし）';
  const b = el.closest?.('button,select,a,input,label') || el, t = (b.getAttribute?.('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 12);
  return `${b.tagName.toLowerCase()}${b.className && typeof b.className === 'string' ? '.' + b.className.split(' ')[0] : ''}${t ? '「' + t + '」' : ''}${b.disabled ? '・無効' : ''}`;
}
export function diagNote(text) { push(notes, `${clock()} ${text}`); }
export function markResume(kind) { push(ev, `${clock()} ${kind}`); if (RESUME.has(kind)) { resumeAt = performance.now(); armed = true; } }
export function installDiag() {
  if (installed || typeof document === 'undefined') return; installed = true;
  document.addEventListener('visibilitychange', () => markResume(document.hidden ? 'hidden' : 'visible'));
  window.addEventListener('pagehide', () => markResume('pagehide'));
  window.addEventListener('pageshow', () => markResume('pageshow'));
  window.addEventListener('focus', () => markResume('focus'));
  window.addEventListener('blur', () => markResume('blur'));
  document.addEventListener('resume', () => markResume('resume'));
  document.addEventListener('pointerdown', e => {
    if (!armed || performance.now() - resumeAt > 20000) { armed = false; return; }
    armed = false;
    const top = document.elementFromPoint(e.clientX, e.clientY);
    push(taps, `${clock()} 復帰の${Math.round((performance.now() - resumeAt) / 100) / 10}秒後 → ${describe(e.target)}${top && top !== e.target ? `（真上は ${describe(top)}）` : ''}`);
  }, { capture: true, passive: true });
}
export const diagSnapshot = () => ({ ev: [...ev], taps: [...taps], notes: [...notes] });
// 設定の中の「診断情報」。閉じている間は何も計算しない
export function DiagInfo() {
  const [open, setOpen] = useState(false), d = open ? diagSnapshot() : null;
  return html`<details class="diag-info" onToggle=${e => setOpen(e.currentTarget.open)}><summary>診断情報</summary>${d ? html`
    <h4>復帰のイベント（新しい順）</h4><ul>${d.ev.length ? d.ev.map(x => html`<li>${x}</li>`) : html`<li>まだありません</li>`}</ul>
    <h4>復帰後の最初のタップが届いた要素</h4><ul>${d.taps.length ? d.taps.map(x => html`<li>${x}</li>`) : html`<li>まだありません</li>`}</ul>
    <h4>試合画面の状態</h4><ul>${d.notes.length ? d.notes.map(x => html`<li>${x}</li>`) : html`<li>まだありません</li>`}</ul>` : null}</details>`;
}
