import {html,useState} from './vendor/preact-htm.js';
import {AB} from '../engine/abil.js';
import {FIELD_AXES} from '../sim/playerPresentation.js';
import {dateLabel} from '../sim/clock.js';
import {teamGrowthPoint} from '../sim/growthTracking.js';

export const abilityGroupValue=(point,keys)=>keys.reduce((sum,key)=>sum+point.ab[AB[key]],0)/keys.length/10;
export function GrowthChart({points,options}) {
  const [axis,setAxis]=useState(null),[change,setChange]=useState(true);
  const first=points[0],last=points.at(-1);
  const series=options.map(([name,read],i)=>{
    const start=read(first);
    return {name,i,color:`hsl(${i*137.508%360} 76% 69%)`,values:points.map(p=>read(p)-(change?start:0))};
  });
  const visible=axis===null?series:[series[axis]],values=visible.flatMap(s=>s.values);
  const min=values.reduce((a,b)=>Math.min(a,b),Infinity),max=values.reduce((a,b)=>Math.max(a,b),-Infinity);
  const step=[.1,.2,.5,1,2,5,10,20].find(v=>v>=Math.max(.1,(max-min)/3));
  const low=Math.floor((min+1e-9)/step)*step,high=low+4*step;
  const x=day=>44+336*(day-first.day)/Math.max(1,last.day-first.day),y=n=>156-130*(n-low)/(high-low);
  return html`<section class="growth-history">
    <div class="match-tabs">${[[true,'変化量'],[false,'能力値']].map(([v,label])=>html`<button aria-pressed=${change===v} onClick=${()=>setChange(v)}>${label}</button>`)}</div>
    <div class="growth-legend"><button aria-pressed=${axis===null} onClick=${()=>setAxis(null)}>全項目</button>
      ${series.map(s=>html`<button aria-pressed=${axis===s.i} onClick=${()=>setAxis(axis===s.i?null:s.i)}><i style=${{background:s.color}}/>${s.name}</button>`)}
    </div>
    ${points.length===1?html`<p>成長記録はまだありません。</p>`:html`<svg viewBox="0 0 400 174" role="img" aria-label=${(axis===null?'全項目':series[axis].name)+'の成長曲線'}>
      ${Array.from({length:5},(_,i)=>low+i*step).map(n=>html`<g><line x1="44" x2="380" y1=${y(n)} y2=${y(n)} stroke="#6b8474"/><text x="37" y=${y(n)+4} text-anchor="end" fill="currentColor" font-size="10">${change&&n>.001?'+':''}${n.toFixed(1)}</text></g>`)}
      ${visible.map(s=>html`<polyline fill="none" stroke=${s.color} stroke-width="2" points=${points.map((p,i)=>`${x(p.day)},${y(s.values[i])}`).join(' ')}><title>${s.name} ${s.values.at(-1).toFixed(1)}</title></polyline>`)}
    </svg><p class="growth-range"><span>${dateLabel(first.day)}</span><span>${dateLabel(last.day)}</span></p>`}
  </section>`;
}
const teamOptions=[['総合',p=>p.overall/10],...FIELD_AXES.map(([name,keys])=>[name,p=>abilityGroupValue(p,keys)]),
  ['GK能力',p=>abilityGroupValue(p,['GKR','GKC','GK1','GKH','GKD'])]];
export function TeamGrowth({state}) {
  const current=teamGrowthPoint(state),saved=state.archive.growth.team||[];
  const points=[...saved.filter(p=>p.day<current.day),current];
  return html`<section class="team-growth"><h2>チームの成長曲線</h2><details><summary>現役の平均</summary><small>入部・引退で顔ぶれが変わると、平均も変わります。</small></details><${GrowthChart} points=${points} options=${teamOptions}/></section>`;
}
