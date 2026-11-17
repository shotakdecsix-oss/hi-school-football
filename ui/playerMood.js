import {html} from './vendor/preact-htm.js';
import {playerMood,moodTrainingFactor,moodMatchFactor} from '../sim/playerMood.js';

const percent=factor=>{
  const value=Math.round((factor-1)*100);
  return value===0?'±0%':`${value>0?'+':''}${value}%`;
};
export function MoodReadout({player,day}) {
  const mood=playerMood(player,day);
  return html`<div class="player-mood"><label>モチベーション <meter min="0" max="100" value=${mood.motivation}/><b>${mood.motivation}/100</b></label>
    <label>不満 <meter min="0" max="100" value=${mood.dissatisfied}/><b>${mood.dissatisfied}/100</b></label>
    ${mood.concerns.length?html`<ul>${mood.concerns.map(c=>html`<li>${c.label}</li>`)}</ul>`:html`<p>不満はありません。</p>`}
    ${mood.driveDays?html`<p><strong>奮起中 · 残り${mood.driveDays}日</strong></p>`:null}
    <small>気持ちによる練習効率 ${percent(moodTrainingFactor(player,day))} ／ 試合の判断・集中など ${percent(moodMatchFactor(player))}</small>
  </div>`;
}
