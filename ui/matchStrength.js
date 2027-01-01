import {html} from './vendor/preact-htm.js';
import {AB} from '../engine/abil.js';
import {previewLineups} from '../sim/competitions.js';
import {FIELD_AXES} from '../sim/playerPresentation.js';
import {lineupStrength,matchOutlook} from '../sim/matchOutlook.js';
import {abilityValueClass} from './abilityLabels.js';
import {Radar} from './players.js';
import {StrengthRatio,shareRatio} from './strengthRatio.js';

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
  const ratio=shareRatio(own,other);
  const {score,outcome}=matchOutlook(own,other);
  const outlook=score[0]>score[1]?'自校有利':score[0]<score[1]?'相手有利':'互角';
  const percentages=outcome.map(p=>Math.round(p*100));
  return html`<section class="match-strength">
    <h3>戦力</h3>
    <div class="strength-labels"><span>自校 <b class=${abilityValueClass(own)}>${own.toFixed(1)}</b></span><span>相手 <b class=${abilityValueClass(other)}>${other.toFixed(1)}</b></span></div>
    <${StrengthRatio} variant="plain" ratio=${ratio} label=${`スタメン能力の構成比 自校${Math.round(ratio)}、相手${100-Math.round(ratio)}`}/>
    ${state.comps[fixture.comp]?.code==='friendly'?null:html`<div class="match-outlook"><b>下馬評</b> ${outlook} 予想 ${score.join('–')}</div>
      ${compact?null:html`<div class="outcome-band" role="img" aria-label=${`勝ち${percentages[0]}% 分け${percentages[1]}% 負け${percentages[2]}%`}><div class="outcome-labels" aria-hidden="true">${percentages.map((v,i)=>html`<span>${['○','△','●'][i]} ${v}%</span>`)}</div><div class="outcome-segments" aria-hidden="true">${percentages.map(v=>html`<span style=${`flex:${v}`}></span>`)}</div></div>`}`}

    ${compact?null:html`<${Radar} values=${fieldAverages(lineups.own)} comparison=${fieldAverages(lineups.other)} showCaption=${false}/>`}
  </section>`;
}
