import {html} from './vendor/preact-htm.js';
import {AB} from '../engine/abil.js';
import {previewLineups} from '../sim/competitions.js';
import {FIELD_AXES} from '../sim/playerPresentation.js';
import {lineupStrength,matchOutlook} from '../sim/matchOutlook.js';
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
  const own=lineupStrength(lineups.own,lineups.positions),other=lineupStrength(lineups.other,lineups.otherPositions);
  const ratio=own+other>0?100*own/(own+other):50;
  const {score,outcome}=matchOutlook(own,other);
  const outlook=score[0]>score[1]?'自校有利':score[0]<score[1]?'相手有利':'互角';
  const percentages=outcome.map(p=>Math.round(p*100));
  return html`<section class="match-strength">
    <h3>スタメンの能力比較</h3>
    <div class="strength-labels"><span>自校 <b class=${abilityValueClass(own)}>${own.toFixed(1)}</b></span><span>相手 <b class=${abilityValueClass(other)}>${other.toFixed(1)}</b></span></div>
    <div class="strength-ratio" role="img" aria-label=${`スタメン能力の構成比 自校${Math.round(ratio)}、相手${100-Math.round(ratio)}`}>
      <span style=${{width:ratio+'%'}}></span><i></i>
    </div>
    ${state.comps[fixture.comp]?.code==='friendly'?null:html`<div class="match-outlook"><b>下馬評</b> ${outlook}（${score.join('–')}前後）</div>
      ${compact?null:html`<small>見込み：勝ち ${percentages[0]}% ／ 分け ${percentages[1]}% ／ 負け ${percentages[2]}%（PK戦を除く）</small>`}`}
    <small>各ポジションの主要能力を11人で平均（20段階）</small>
    ${compact?null:html`<${Radar} values=${fieldAverages(lineups.own)} comparison=${fieldAverages(lineups.other)}/><small>自校の能力は現在のコンディションと適性を反映。相手は想定メンバーです。</small>`}
  </section>`;
}
