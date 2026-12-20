// 戦力比較バー（占有率）の共通部品。左=自（塗る側）、右=相手。バーが長い方が強い。見た目は共通、割合の計算は各モードが基準値 base を渡す。
import { html } from './vendor/preact-htm.js';

// 割合(%) = 100×(自−base)÷((自−base)+(相手−base))。base があるときは (強さ−base) の下限を 1 にする。
// clamp = [下限, 上限] を渡すとその範囲に収める。base=0・clamp なしは高校の今の式（自+相手が 0 以下なら 50）。
export function shareRatio(own, other, { base = 0, clamp = null } = {}) {
  const f = (v) => (base ? Math.max(1, v - base) : v), a = f(own), b = f(other);
  const r = a + b > 0 ? 100 * a / (a + b) : 50;
  return clamp ? Math.max(clamp[0], Math.min(clamp[1], r)) : r;
}

// leftText・rightText が無ければ名前の行を出さない。variant 'plain' は試合前の簡素な見た目（中央に破線）。
export function StrengthRatio({ ratio, label, leftText = null, rightText = null, leftTitle, rightTitle, leftColor, rightColor, variant = '' }) {
  const style = {};
  if (leftColor) style['--sr-left'] = leftColor;
  if (rightColor) style['--sr-right'] = rightColor;
  return html`<div class="sr" style=${style}>
    ${leftText != null || rightText != null ? html`<div class="sr-names"><span title=${leftTitle ?? leftText}>${leftText}</span><span title=${rightTitle ?? rightText}>${rightText}</span></div>` : null}
    <div class=${'sr-bar' + (variant ? ' ' + variant : '')} role="img" aria-label=${label}><span style=${{ width: ratio + '%' }}></span><i></i></div>
  </div>`;
}
