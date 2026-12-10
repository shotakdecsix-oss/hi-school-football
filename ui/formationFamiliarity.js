import {PlayerLabel} from './playerLabel.js';
import {html} from './vendor/preact-htm.js';
import {cohesionInput} from '../sim/cohesion.js';
import {slotPositions} from '../sim/friendly.js';

// 試合へ渡す値（百分率に丸めた後）をそのまま使う。控えは先発平均に含めない。
export function FormationFamiliarity({state,setup}) {
  const ids=setup.selection.slice(0,11).filter(id=>state.persons[id]);
  const input=cohesionInput(state,ids,setup.formation);
  if(!input)return html`<p class="formation-familiarity">陣形の浸透率：このセーブでは育成未導入です。</p>`;
  if(!ids.length)return html`<p class="formation-familiarity">陣形の浸透率：先発を選ぶと表示します。</p>`;
  const values=ids.map(id=>input.fam[id]??1),percent=v=>`${Math.round(v*100)}%`;
  const average=values.reduce((a,b)=>a+b,0)/values.length,positions=slotPositions(setup.formation,setup.shape);
  return html`<details class="formation-familiarity">
    <summary aria-label=${`${setup.formation} の浸透率 先発平均 ${percent(average)}（${ids.length}/11人）`}>浸透 <b>${percent(average)}</b></summary>
    <p>${setup.formation} の浸透率・先発平均 ${percent(average)}（${ids.length}/11人）。</p>
    <p>選択中の陣形への習熟です。範囲 ${percent(Math.min(...values))}〜${percent(Math.max(...values))}。練習と出場で伸びます。</p>
    <ul>${setup.selection.slice(0,11).map((id,i)=>state.persons[id]?html`<li key=${id}><span>${positions[i]} · <${PlayerLabel} player=${state.persons[id]} grade=${true}/></span><b>${percent(input.fam[id]??1)}</b></li>`:null)}</ul>
  </details>`;
}
