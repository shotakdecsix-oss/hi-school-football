import {PlayerLabel} from './playerLabel.js';
import {html,useState} from './vendor/preact-htm.js';
import {AB} from '../engine/abil.js';
import {ABILITY_LABELS} from './abilityLabels.js';
import {Portrait} from './portrait.js';
import {weekArrows} from '../sim/trainingFeel.js';
import {calendar,dayFromDate,daysInMonth,dateLabel} from '../sim/clock.js';
import {campChanges} from '../sim/campReport.js';
export const growthDescription=delta=>delta>=10?'大きく成長した':delta>=4?'着実に成長した':delta>0?'少し成長した':'練習を積み重ねた';
export const growthArrows=delta=>delta>=10?'↑↑↑':delta>=4?'↑↑':delta>0?'↑':'';
export function GrowthList({state,changes}) {
  const labels=Object.keys(AB),map=new Map();
  for(const [id,k,from,to] of changes)if(to>from){const row=map.get(id)||{id,abilities:new Map()};row.abilities.set(k,(row.abilities.get(k)||0)+to-from);map.set(id,row);}
  const total=p=>[...p.abilities.values()].reduce((sum,n)=>sum+n,0);
  const ordered=[...map.values()].sort((a,b)=>total(b)-total(a));
  return html`<div class="growth-chips">${ordered.map(p=>html`<article><header><${Portrait} player=${state.persons[p.id]}/><b><${PlayerLabel} player=${state.persons[p.id]} grade=${true}/></b></header>${[...p.abilities].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).map(([k,delta])=>html`<span>${ABILITY_LABELS[labels[k]]} · ${growthDescription(delta)}</span>`)}</article>`)}</div>`;
}
export function WeeklyGrowth({state,report}) {
  const {changes,playerSnapshots}=report.params,labels=Object.values(ABILITY_LABELS),arrows=weekArrows(state.inbox,report);
  const byPlayer=new Map();
  for(const [id,k,before,after] of changes) {
    if(!byPlayer.has(id))byPlayer.set(id,[]);
    byPlayer.get(id).push([k,before,after]);
  }
  return html`<section><h3>この週の成長 <small>（${dateLabel(report.day)}発行）</small></h3>
    ${byPlayer.size?html`<details class="hs-growth-all"><summary>全員の変化を見る（${byPlayer.size}人）</summary><div class="growth-chips">${[...byPlayer].map(([id,rows])=>html`
      <article key=${id}><header><${Portrait} player=${state.persons[id]}/><b><${PlayerLabel} player=${state.persons[id]} grade=${true} snapshot=${playerSnapshots[id]}/></b></header>
        ${rows.map(([k,before,after])=>html`<span key=${k}>${labels[k]} ${arrows(id,k)}</span>`)}
      </article>`)}</div></details>`:html`<p>この週は能力の変化がありませんでした。</p>`}
  </section>`;
}
export function GrowthPeriod({state,through}) {
  const [months,setMonths]=useState(1),{year,month,date}=calendar(through);
  const offset=year*12+month-1-months,targetYear=Math.floor(offset/12),targetMonth=offset%12+1;
  const from=Math.max(0,dayFromDate(targetYear,targetMonth,Math.min(date,daysInMonth(targetYear,targetMonth))));
  const changes=state.inbox.filter(r=>(r.kind==='growth'||r.kind==='camp')&&r.day>from&&r.day<=through)
    .flatMap(r=>r.kind==='camp'?campChanges(state,r):r.params.changes);
  return html`<div class="growth-period"><div class="match-tabs">${[[1,'短期（1ヶ月）'],[3,'中期（3ヶ月）'],[12,'長期（1年）']].map(([n,name])=>
    html`<button aria-pressed=${n===months} onClick=${()=>setMonths(n)}>${name}</button>`)}</div>
    <small>${dateLabel(from)}〜${dateLabel(through)}</small>
    ${changes.length?html`<${GrowthList} state=${state} changes=${changes}/>`:html`<p>この期間に記録された成長はまだありません。</p>`}
  </div>`;
}
