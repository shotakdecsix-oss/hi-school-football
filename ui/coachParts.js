import {html} from './vendor/preact-htm.js';
import {AB} from '../engine/abil.js';
import {ABILITY_LABELS} from './abilityLabels.js';
import {Portrait} from './portrait.js';
import {comparison} from '../sim/coach.js';
export function Strength({state,opponent}) {
  const c=comparison(state,opponent);
  return html`<div class="strength"><b>${c.label}</b><div><span>自校先発 ${c.own}</span><meter min="0" max="20" value=${c.own}/><meter min="0" max="20" value=${c.other}/><span>相手 ${c.other}</span></div><small>能力の目安・20段階。勝率の予測ではありません。</small></div>`;
}
export function GrowthList({state,changes}) {
  const labels=Object.keys(AB),map=new Map();
  for(const [id,k,from,to] of changes)if(to>from){const row=map.get(id)||{id,abilities:new Map()};row.abilities.set(k,(row.abilities.get(k)||0)+to-from);map.set(id,row);}
  const total=p=>[...p.abilities.values()].reduce((sum,n)=>sum+n,0);
  const ordered=[...map.values()].sort((a,b)=>total(b)-total(a));
  return html`<div class="growth-chips">${ordered.map(p=>html`<article><header><${Portrait} player=${state.persons[p.id]}/><b>${state.persons[p.id]?.name.join(' ')}</b></header>${[...p.abilities].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).map(([k,delta])=>html`<span>${ABILITY_LABELS[labels[k]]}：+${(delta/10).toFixed(1)}</span>`)}</article>`)}</div>`;
}
