import {html} from './vendor/preact-htm.js';
import {ACTIONS} from '../sim/clubActivities.js';
import {dateLabel} from '../sim/clock.js';
import {ABILITY_LABELS} from './abilityLabels.js';
import {conversionPositionLabel} from './conversion.js';

const abilityNames=Object.values(ABILITY_LABELS);
export function InteractionHistory({player}) {
  const history=player.play.interactions||[];
  return html`<section class="interaction-history"><h3>やり取りの履歴</h3>
    ${history.length?html`<ol>${history.slice().reverse().map(e=>html`<li key=${[e.day,e.kind,e.position].join(':')}><time>${dateLabel(e.day)}</time><b>${e.kind==='conversionComplete'?'コンバート指導を完了':ACTIONS[e.kind]}${e.ability===undefined?'':' · '+abilityNames[e.ability]}${e.position?' · '+conversionPositionLabel(e.position):''}</b><p>「${e.said}」</p>${e.reversal?html`<small>気持ちが前向きに切り替わった。</small>`:null}</li>`)}</ol>`:html`<p>記録されたやり取りはありません。</p>`}
  </section>`;
}
