// 復帰イベントと、復帰後の試合画面の入力を数件だけ覚える。
// 設定の「診断情報」（閉じている。開くと見える）に出す。メモリだけ・保存しない。入力の邪魔をしない（capture・passive・何も止めない）。
import {html,useState} from './vendor/preact-htm.js';
const MAX = 6, ev = [], taps = [], notes = [], vps = [];
let installed = false, resumeAt = -1e9;
let scoutTiming = null;
const clock = () => { const d = new Date(); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':'); };
const push = (a, x, limit = MAX) => { a.unshift(x); if (a.length > limit) a.pop(); };
const RESUME = new Set(['visible', 'pageshow', 'focus', 'resume']);
export const sinceResume = () => performance.now() - resumeAt;
export function describe(el) {
  if (!el || !el.tagName) return '（なし）';
  const b = el.closest?.('button,select,a,input,label') || el, t = (b.getAttribute?.('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 12);
  return `${b.tagName.toLowerCase()}${b.className && typeof b.className === 'string' ? '.' + b.className.split(' ')[0] : ''}${t ? '「' + t + '」' : ''}${b.disabled ? '・無効' : ''}`;
}
export function diagNote(text) { push(notes, `${clock()} ${text}`); }
// 復帰時の表示位置（viewportGuard.js から）。sy=scrollY・top=visualViewport.offsetTop・ih=innerHeight・vh=表示域の高さ・bh=bodyの上端
const fmt = s => `sy${s.sy} top${s.top} ih${s.ih} vh${s.vh} bh${s.bh}`;
export function diagViewport(kind, before, mid, after, rebuilt) { push(vps, `${clock()} ${kind}: 復帰直後 ${fmt(before)} / 0.25秒後 ${fmt(mid)} / 補正後 ${fmt(after)}${rebuilt ? ' / 作り直した' : ''}`); }
export function diagScoutTiming(timing) { if (timing?.count) scoutTiming = timing; }
export function markResume(kind) { push(ev, `${clock()} ${kind}`); if (RESUME.has(kind)) resumeAt = performance.now(); }

const CONTROLS = '.pitch-max-bar button, .pitch-max-bar select, .pitch3d-tools button, .pitch3d-tools select, .match-bottom button, .match-tabs button';
function inspectInput(e) {
  const elapsed = sinceResume();
  if (elapsed > 20000) return;
  const screen = document.querySelector('.match-screen');
  if (!screen) return;
  const {clientX: x, clientY: y} = e;
  // CSS の表示位置とブラウザのヒットテストを別々に取る。
  const expected = e.type === 'click' && e.detail === 0 ? null : Array.from(screen.querySelectorAll(CONTROLS)).reverse().find(b => {
    const r = b.getBoundingClientRect();
    return r.width && r.height && x >= r.left && x < r.right && y >= r.top && y < r.bottom;
  });
  const top = document.elementFromPoint(x, y), viewport = window.visualViewport;
  const rect = screen.querySelector('.match-pitch')?.getBoundingClientRect();
  const describeHit = el => {
    if (!el?.tagName || el.closest?.('button,select,a,input,label')) return describe(el);
    return el.tagName.toLowerCase() + (el.classList?.[0] ? '.' + el.classList[0] : '');
  };
  const pos = (a, b) => `${Math.round(a)},${Math.round(b)}`;
  const captured = e.pointerId !== undefined && e.target?.hasPointerCapture?.(e.pointerId);
  push(taps, `${clock()} +${(elapsed / 1000).toFixed(1)}秒 ${e.type} ${pos(x,y)} → ${describeHit(e.target)}${captured ? '（キャプチャ中）' : ''} / 真上 ${describeHit(top)} / 座標の操作 ${describeHit(expected)} / ${screen.dataset.matchState || ''} / 画面 ${pos(innerWidth,innerHeight)}${viewport ? ` 表示域 ${pos(viewport.width,viewport.height)} @${pos(viewport.offsetLeft,viewport.offsetTop)} ×${viewport.scale.toFixed(2)}` : ''}${rect ? ` ピッチ ${pos(rect.width,rect.height)} @${pos(rect.left,rect.top)}` : ''}`, 18);
}
export function installDiag() {
  if (installed || typeof document === 'undefined') return; installed = true;
  document.addEventListener('visibilitychange', () => markResume(document.hidden ? 'hidden' : 'visible'));
  window.addEventListener('pagehide', () => markResume('pagehide'));
  window.addEventListener('pageshow', () => markResume('pageshow'));
  window.addEventListener('focus', () => markResume('focus'));
  window.addEventListener('blur', () => markResume('blur'));
  document.addEventListener('resume', () => markResume('resume'));
  for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click']) {
    window.addEventListener(type, inspectInput, { capture: true, passive: true });
  }
}
export const diagSnapshot = () => ({ ev: [...ev], taps: [...taps], notes: [...notes], vps: [...vps], scoutTiming });
// 設定の中の「診断情報」。閉じている間は何も計算しない
export function DiagInfo({children}={}) {
  const [open, setOpen] = useState(false), d = open ? diagSnapshot() : null;
  return html`<details class="diag-info" onToggle=${e => setOpen(e.currentTarget.open)}><summary>診断情報</summary>${d ? html`
    ${children}<h4>復帰のイベント（新しい順）</h4><ul>${d.ev.length ? d.ev.map(x => html`<li>${x}</li>`) : html`<li>まだありません</li>`}</ul>
    <h4>復帰後20秒の試合画面の入力（新しい順）</h4><ul>${d.taps.length ? d.taps.map(x => html`<li>${x}</li>`) : html`<li>まだありません</li>`}</ul>
    <h4>復帰時の表示位置（sy=スクロール top=表示域の上 ih=画面高 vh=表示域高 bh=bodyの上端）</h4><ul>${d.vps.length ? d.vps.map(x => html`<li>${x}</li>`) : html`<li>まだありません</li>`}</ul>
    <h4>試合画面の状態</h4><ul>${d.notes.length ? d.notes.map(x => html`<li>${x}</li>`) : html`<li>まだありません</li>`}</ul>
    <h4>エクストリーム発動の先読み</h4>${d.scoutTiming ? html`<p>${d.scoutTiming.count}回 · 平均 ${(d.scoutTiming.total / d.scoutTiming.count).toFixed(2)} ms · 最大 ${d.scoutTiming.max.toFixed(2)} ms · 合計 ${d.scoutTiming.total.toFixed(0)} ms</p>` : html`<p>まだ計測されていません。</p>`}` : null}</details>`;
}
