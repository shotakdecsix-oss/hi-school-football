import {html} from './vendor/preact-htm.js';
import {AB} from '../engine/abil.js';
import {previewLineups} from '../sim/competitions.js';
import {FIELD_AXES} from '../sim/playerPresentation.js';
import {roleAbilityAverage} from '../sim/players.js';
import {abilityValueClass} from './abilityLabels.js';
import {Radar} from './players.js';

function fieldAverages(lineup) {
  const field=lineup.slice(1);
  return FIELD_AXES.map(([label,keys])=>({
    label,value:field.reduce((sum,ab)=>sum+keys.reduce((n,key)=>n+ab[AB[key]],0),0)/(keys.length*field.length)
  }));
}
export function MatchStrength({state,fixture,setup,compact=false}) {
  const lineups=previewLineups(state,fixture,setup);
  if(!lineups)return html`<p>スタメン11人がそろうと比較できます。</p>`;
  const total=(rows,positions)=>rows.reduce((sum,ab,i)=>sum+roleAbilityAverage(ab,positions[i]),0);
  const own=total(lineups.own,lineups.positions)/11,other=total(lineups.other,lineups.otherPositions)/11;
  const ratio=own+other>0?100*own/(own+other):50;
  return html`<section class="match-strength">
    <h3>スタメンの能力比較</h3>
    <div class="strength-labels"><span>自校 <b class=${abilityValueClass(own)}>${own.toFixed(1)}</b></span><span>相手 <b class=${abilityValueClass(other)}>${other.toFixed(1)}</b></span></div>
    <div class="strength-ratio" role="img" aria-label=${`スタメン能力の構成比 自校${Math.round(ratio)}、相手${100-Math.round(ratio)}`}>
      <span style=${{width:ratio+'%'}}></span><i></i>
    </div>
    <small>各ポジションの主要能力を11人で平均（20段階）</small>
    ${compact?null:html`<${Radar} values=${fieldAverages(lineups.own)} comparison=${fieldAverages(lineups.other)}/><small>自校の能力は現在のコンディションと適性を反映。相手は想定メンバーです。</small>`}
  </section>`;
}
