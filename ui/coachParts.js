import {html} from './vendor/preact-htm.js';
import {comparison,growthMark} from '../sim/coach.js';
export function Strength({state,opponent}) {
  const c=comparison(state,opponent);
  return html`<div class="strength"><b>${c.label}</b><div><span>自校先発 ${c.own}</span><meter min="0" max="20" value=${c.own}/><meter min="0" max="20" value=${c.other}/><span>相手 ${c.other}</span></div><small>能力の目安・20段階。勝率の予測ではありません。</small></div>`;
}
export function Pager({page,pages,onChange}) {return html`<div class="pager"><button disabled=${page===0} onClick=${()=>onChange(page-1)}>‹ 前</button><span>${page+1} / ${Math.max(1,pages)}</span><button disabled=${page+1>=pages} onClick=${()=>onChange(page+1)}>次 ›</button></div>`;}
export function GrowthList({state,changes}) {
  const map=new Map();for(const [id,k,from,to] of changes)if(to>from){const row=map.get(id)||{id,delta:0};row.delta=Math.max(row.delta,to-from);map.set(id,row);}
  return html`<div class="growth-chips">${[...map.values()].slice(0,8).map(p=>html`<span><b>${state.persons[p.id]?.name.join(' ')}</b> ${growthMark(p.delta)}</span>`)}</div>`;
}
