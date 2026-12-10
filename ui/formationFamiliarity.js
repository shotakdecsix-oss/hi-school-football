import {PlayerLabel} from './playerLabel.js';
import {html} from './vendor/preact-htm.js';
import {cohesionInput} from '../sim/cohesion.js';
import {slotPositions} from '../sim/friendly.js';
import {FamGauge,leanName} from './styleFamiliarity.js';
import {LineIcon} from './lineIcon.js';

// 試合へ渡す値（百分率に丸めた後）をそのまま使う。控えは先発平均に含めない。
// 見出しは一番重いスタイルの「〇〇寄り」（狭いので短い名前）＋ゲージ＋先発平均。開くと個人別。
export function FormationFamiliarity({state,setup}) {
  const ids=setup.selection.slice(0,11).filter(id=>state.persons[id]);
  const input=cohesionInput(state,ids,setup.tactics);
  if(!input)return html`<p class="formation-familiarity">スタイルの浸透率：このセーブでは育成未導入です。</p>`;
  if(!ids.length)return html`<p class="formation-familiarity">スタイルの浸透率：先発を選ぶと表示します。</p>`;
  const values=ids.map(id=>input.fam[id]??1),percent=v=>`${Math.round(v*100)}%`;
  const average=values.reduce((a,b)=>a+b,0)/values.length,positions=slotPositions(setup.formation,setup.shape);
  return html`<details class="formation-familiarity">
    <summary aria-label=${`${leanName(setup.tactics)} スタイルの浸透率 先発平均 ${percent(average)}（${ids.length}/11人）`}><span class="style-lean">${leanName(setup.tactics,true)}</span><${FamGauge} value=${average} number=${false}/><b>${percent(average)}</b><${LineIcon} name="next"/></summary>
    <p>${leanName(setup.tactics)}のスタイルへの習熟・先発平均 ${percent(average)}（${ids.length}/11人）。陣形・配置では変わりません。範囲 ${percent(Math.min(...values))}〜${percent(Math.max(...values))}。練習と出場で伸びます。</p>
    <ul>${setup.selection.slice(0,11).map((id,i)=>state.persons[id]?html`<li key=${id}><span>${positions[i]} · <${PlayerLabel} player=${state.persons[id]} grade=${true}/></span><b>${percent(input.fam[id]??1)}</b></li>`:null)}</ul>
  </details>`;
}
