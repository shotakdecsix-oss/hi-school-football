import {html,useState} from './vendor/preact-htm.js';
import {AB} from '../engine/abil.js';
import {ABILITY_LABELS} from './abilityLabels.js';
import {Portrait} from './portrait.js';
import {comparison} from '../sim/coach.js';
import {calendar,dayFromDate,daysInMonth,dateLabel} from '../sim/clock.js';
export function Strength({state,opponent}) {
  const c=comparison(state,opponent);
  return html`<div class="strength"><b>${c.label}</b><div><span>自校先発</span><meter min="0" max="20" value=${c.own}/><meter min="0" max="20" value=${c.other}/><span>相手</span></div></div>`;
}
export const growthDescription=delta=>delta>=10?'大きく成長した':delta>=4?'着実に成長した':delta>0?'少し成長した':'練習を積み重ねた';
export function GrowthList({state,changes}) {
  const labels=Object.keys(AB),map=new Map();
  for(const [id,k,from,to] of changes)if(to>from){const row=map.get(id)||{id,abilities:new Map()};row.abilities.set(k,(row.abilities.get(k)||0)+to-from);map.set(id,row);}
  const total=p=>[...p.abilities.values()].reduce((sum,n)=>sum+n,0);
  const ordered=[...map.values()].sort((a,b)=>total(b)-total(a));
  return html`<div class="growth-chips">${ordered.map(p=>html`<article><header><${Portrait} player=${state.persons[p.id]}/><b>${state.persons[p.id]?.name.join(' ')}</b></header>${[...p.abilities].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).map(([k,delta])=>html`<span>${ABILITY_LABELS[labels[k]]} · ${growthDescription(delta)}</span>`)}</article>`)}</div>`;
}
export function GrowthPeriod({state,through}) {
  const [months,setMonths]=useState(1),{year,month,date}=calendar(through);
  const offset=year*12+month-1-months,targetYear=Math.floor(offset/12),targetMonth=offset%12+1;
  const from=Math.max(0,dayFromDate(targetYear,targetMonth,Math.min(date,daysInMonth(targetYear,targetMonth))));
  const changes=state.inbox.filter(r=>r.kind==='growth'&&r.day>from&&r.day<=through).flatMap(r=>r.params.changes);
  return html`<div class="growth-period"><div class="match-tabs">${[[1,'短期（1ヶ月）'],[3,'中期（3ヶ月）'],[12,'長期（1年）']].map(([n,name])=>
    html`<button aria-pressed=${n===months} onClick=${()=>setMonths(n)}>${name}</button>`)}</div>
    <small>${dateLabel(from)}〜${dateLabel(through)}</small>
    ${changes.length?html`<${GrowthList} state=${state} changes=${changes}/>`:html`<p>この期間に記録された成長はまだありません。</p>`}
  </div>`;
}
