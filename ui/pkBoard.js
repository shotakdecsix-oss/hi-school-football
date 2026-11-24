import {html} from './vendor/preact-htm.js';
import {pkKicks} from '../sim/matchClock.js';

// PK戦の一本ずつの結果（○入った ×外れ・止められた ・まだ）と、合計。
export function PkBoard({events, tick, names, colors}) {
  const kicks = pkKicks(events, tick), slots = Math.max(5, kicks[0].length, kicks[1].length);
  const mark = r => r === undefined ? '・' : r === 1 ? '○' : '×';
  return html`<div class="pk-board" role="status" aria-label="PK戦の結果">
    <b>PK戦</b>
    ${[0, 1].map(k => html`<div class="pk-row"><span class="pk-name" title=${names[k]}><i style=${colors?`color:${colors[k].shirt}`:null}>●</i> ${names[k]}</span>
      <span class="pk-marks">${Array.from({length: slots}, (_, i) => html`<span class=${`pk-mark ${kicks[k][i] === 1 ? 'pk-in' : kicks[k][i] === undefined ? 'pk-wait' : 'pk-out'}`}>${mark(kicks[k][i])}</span>`)}</span>
      <b class="pk-total" aria-label=${`${names[k]} ${kicks[k].filter(r => r === 1).length}点`}>${kicks[k].filter(r => r === 1).length}</b></div>`)}
  </div>`;
}
