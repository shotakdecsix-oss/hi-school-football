// Jリーグモードの画面の小部品。見える字を減らすため、説明は「？」、強さはゲージにする。
import { html, useState } from './vendor/preact-htm.js';
import { clubKit } from '../data/clubColors.js';
import { ability } from './successText.js';

export function Help({ children }) {
  const [open, setOpen] = useState(false);
  return html`<span class="pro-help"><button type="button" aria-label="説明" aria-expanded=${open} onClick=${() => setOpen(!open)}>？</button>
    ${open ? html`<span class="pro-help-body" role="note" onClick=${() => setOpen(false)}>${children}</span>` : null}</span>`;
}
export const Gauge = ({ ovr }) => html`<span class="pro-gauge"><i><i style=${{ width: `${Math.min(100, ability(ovr) * 5)}%` }}/></i><b>${ability(ovr)}</b></span>`;
// クラブの色の丸（色だけ。ロゴ・エンブレムは使わない）
export const Dot = ({ name, kit }) => html`<i class="pro-dot" aria-hidden="true" style=${{ background: (kit ?? clubKit(name))?.main ?? '#888' }}/>`;
