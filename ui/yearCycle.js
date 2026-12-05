import {html} from './vendor/preact-htm.js';
import {yearCycle} from '../sim/yearCycle.js';
export function YearCycle({state}) {
  const {quarter,events}=yearCycle(state);
  return html`<section class="year-cycle" aria-label="一年のサイクル"><b>${quarter.name}　${quarter.theme}</b>
    <ol>${events.map(e=>html`<li><time>${e.date.slice(5)}</time> ${e.label}</li>`)}</ol></section>`;
}
