// 他アプリから復帰したとき、画面と押せる位置が下にずれる不具合（iOS PWA）の防御。
// 復帰・向き変更・リサイズで、ページのスクロールを 0,0 に戻し、高さ --app-h を表示域から入れ直す。
// ずれが残るときだけ、body を1フレーム外して配置を作り直す。復帰時の数字は診断情報へ（diag.js）。
import {diagViewport} from './diag.js';
import {installSafeSide} from './safeSide.js';
let installed = false, timer = 0;
const root = () => document.documentElement;
const vv = () => window.visualViewport;
export const viewportNow = () => ({
  sy: Math.round(window.scrollY || 0), sx: Math.round(window.scrollX || 0),
  top: Math.round(vv()?.offsetTop || 0), left: Math.round(vv()?.offsetLeft || 0),
  vh: Math.round(vv()?.height || 0), ih: Math.round(window.innerHeight || 0),
  bh: Math.round(document.body?.getBoundingClientRect().top || 0)
});
const drifted = s => s.sy || s.sx || s.top || s.left || s.bh;
export function fixViewport() {
  try { window.scrollTo(0, 0); document.scrollingElement && (document.scrollingElement.scrollTop = 0); } catch (e) {}
  const h = Math.round(window.innerHeight || vv()?.height || 0);
  if (h > 0) root().style.setProperty('--app-h', h + 'px');
}
// 最小の作り直し: body を1フレームだけ外して戻す（高さの再計算・ヒットテストの作り直しを起こす）
function rebuild() {
  const b = document.body; if (!b) return;
  const keep = b.style.display; b.style.display = 'none'; void b.offsetHeight; b.style.display = keep;
  fixViewport();
}
function onResume(kind) {
  const before = viewportNow();
  fixViewport();
  clearTimeout(timer);
  // 復帰直後は表示域が落ち着いていないことがあるので、少し待ってもう一度見る
  timer = setTimeout(() => {
    const mid = viewportNow();
    fixViewport();
    requestAnimationFrame(() => {
      let after = viewportNow(), rebuilt = false;
      if (drifted(after)) { rebuild(); rebuilt = true; after = viewportNow(); }
      diagViewport(kind, before, mid, after, rebuilt);
    });
  }, 250);
}
export function installViewportGuard() {
  if (installed || typeof document === 'undefined') return; installed = true;
  fixViewport();
  installSafeSide();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) onResume('visible'); });
  window.addEventListener('pageshow', () => onResume('pageshow'));
  window.addEventListener('focus', () => onResume('focus'));
  window.addEventListener('orientationchange', () => onResume('orientation'));
  window.addEventListener('resize', () => { fixViewport(); });
  vv()?.addEventListener('resize', fixViewport);
}
