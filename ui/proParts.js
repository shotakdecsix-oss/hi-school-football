// Jリーグモードの画面の小部品。見える字を減らすため、説明は「？」、強さはゲージにする。
import { html, useState } from './vendor/preact-htm.js';
import { proKit } from '../data/proClubs.js';
import { ability } from './successText.js';
import { yen } from '../sim/pro/finance.js';
import { LineIcon } from './lineIcon.js';

export function Help({ children }) {
  const [open, setOpen] = useState(false);
  return html`<span class="pro-help"><button type="button" aria-label="説明" aria-expanded=${open} onClick=${() => setOpen(!open)}>？</button>
    ${open ? html`<span class="pro-help-body" role="note" onClick=${() => setOpen(false)}>${children}</span>` : null}</span>`;
}
export const Gauge = ({ ovr }) => html`<span class="pro-gauge"><i><i style=${{ width: `${Math.min(100, ability(ovr) * 5)}%` }}/></i><b>${ability(ovr)}</b></span>`;
// クラブの色の丸（色だけ。ロゴ・エンブレムは使わない）
export const Dot = ({ name, kit }) => html`<i class="pro-dot" aria-hidden="true" style=${{ background: (kit ?? proKit(name))?.main ?? '#888' }}/>`;
// 使う額 / 予算のゲージ。超えたら赤＋⚠（色だけにしない）
export const Budget = ({ used, budget }) => html`<span class=${`pro-money${used > budget ? ' over' : ''}`} role="img" aria-label=${`使う額 ${yen(used)}、予算 ${yen(budget)}`}>
  <${LineIcon} name="wallet"/><i><i style=${{ width: `${budget ? Math.min(100, (used / budget) * 100) : 100}%` }}/></i><b>${yen(used)}／${yen(budget)}${used > budget ? ' ⚠' : ''}</b></span>`;
