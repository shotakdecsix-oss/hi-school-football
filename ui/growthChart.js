import {html,useState,useRef,useLayoutEffect} from './vendor/preact-htm.js';
import {AB} from '../engine/abil.js';
import {FIELD_AXES} from '../sim/playerPresentation.js';
import {dateLabel} from '../sim/clock.js';
import {teamGrowthPoint} from '../sim/growthTracking.js';

export const abilityGroupValue=(point,keys)=>keys.reduce((sum,key)=>sum+point.ab[AB[key]],0)/keys.length/10;
// 点は x / v、線は連続する点の配列として渡す。欠けた期間を補間しない。
export function GrowthChart({series, markers=[], xDomain, yDomain, ticks=[], xTicks=[], viewBox=[400,174,44,20,26,18], selectable=false, selected, onSelect, label, formatY=n=>n.toFixed(1)}) {
  const svgRef=useRef(null), [portraitScale,setPortraitScale]=useState(null);
  useLayoutEffect(()=>{
    const svg=svgRef.current;
    const update=()=>{
      const scale=svg?.getScreenCTM()?.a;
      const portrait=window.matchMedia('(orientation: portrait)').matches;
      setPortraitScale(portrait && scale>0 ? scale : null);
    };
    const observer=new ResizeObserver(update);
    observer.observe(svg);
    window.addEventListener('resize',update);
    update();
    return ()=>{observer.disconnect();window.removeEventListener('resize',update);};
  },[]);
  const [w,h,originalLeft,r,t,originalBottom]=viewBox, [x0,x1]=xDomain, [lo,hi]=yDomain;
  // 軸の文字と余白は実際の画面上の寸法から決め、SVG の縮小で小さくしない。
  const axisSize=portraitScale?11.5/portraitScale:null;
  const l=portraitScale?Math.max(originalLeft,38/portraitScale):originalLeft;
  const b=portraitScale?Math.max(originalBottom,18/portraitScale):originalBottom;
  const px=x=>l+(x-x0)/Math.max(1,x1-x0)*(w-l-r), py=v=>h-b-(v-lo)/(hi-lo)*(h-t-b);
  const all=series.flatMap(s=>s.points);
  const pick=e=>{
    if(!selectable||!all.length)return;
    const box=e.currentTarget.getBoundingClientRect(), x=(e.clientX-box.left)/box.width*w;
    const best=all.reduce((a,p)=>Math.abs(px(p.x)-x)<Math.abs(px(a.x)-x)?p:a,all[0]);
    onSelect?.(best);
  };
  return html`<svg ref=${svgRef} viewBox=${`0 0 ${w} ${h}`} role="img" aria-label=${label} onClick=${pick}>
    ${ticks.map(v=>html`<g><line class="grid" x1=${l} x2=${w-r} y1=${py(v)} y2=${py(v)} stroke="currentColor"/><text x=${l-6} y=${py(v)+4} text-anchor="end" fill="currentColor" font-size="10" style=${axisSize?{fontSize:`${axisSize}px`}:null}>${formatY(v)}</text></g>`)}
    ${xTicks.map(v=>html`<text x=${px(v.x)} y=${h-8} text-anchor="middle" style=${axisSize?{fontSize:`${axisSize}px`}:null}>${v.label}</text>`)}
    ${markers.map(m=>html`<g><line class="move" x1=${px(m.x)} x2=${px(m.x)} y1=${t} y2=${h-b}/><text class="move" x=${px(m.x)} y=${t-5} text-anchor="middle">${m.label}</text></g>`)}
    ${series.map(s=>html`<g>${s.segments.map(segment=>html`<polyline class=${s.lineClass} fill="none" stroke=${s.color} stroke-width="2" points=${segment.map(p=>`${px(p.x)},${py(p.v)}`).join(' ')}><title>${s.name}</title></polyline>`)}
      ${s.showPoints?s.points.map(p=>html`<circle class=${p.pointClass} cx=${px(p.x)} cy=${py(p.v)} r="3"/>`):s.segments.filter(segment=>segment.length===1).map(segment=>html`<circle fill=${s.color} cx=${px(segment[0].x)} cy=${py(segment[0].v)} r="2"/>`)}</g>`)}
    ${selected?html`<circle class="picked" cx=${px(selected.x)} cy=${py(selected.v)} r="6"/>`:null}
  </svg>`;
}
// 欠けた時点の前後を結ばない。
export function connectedSegments(points, contiguous) {
  const result=[];
  for(const point of points) {
    const segment=result.at(-1);
    if(!segment || !contiguous(segment.at(-1),point))result.push([point]);
    else segment.push(point);
  }
  return result;
}
export function GrowthHistoryChart({points,options}) {
  const [axis,setAxis]=useState(null),[change,setChange]=useState(true);
  const first=points[0],last=points.at(-1);
  const series=options.map(([name,read],i)=>{
    const start=read(first), values=points.map(p=>({x:p.day,v:read(p)-(change?start:0)}));
    return {name,i,color:`hsl(${i*137.508%360} 76% 69%)`,points:values,segments:connectedSegments(values,(a,b)=>b.x-a.x<=7)};
  });
  const visible=axis===null?series:[series[axis]],values=visible.flatMap(s=>s.points.map(p=>p.v));
  const min=Math.min(...values),max=Math.max(...values);
  const step=[.1,.2,.5,1,2,5,10,20].find(v=>v>=Math.max(.1,(max-min)/3))??20;
  const low=Math.floor((min+1e-9)/step)*step,high=low+4*step;
  return html`<section class="growth-history">
    <div class="match-tabs">${[[true,'変化量'],[false,'能力値']].map(([v,label])=>html`<button aria-pressed=${change===v} onClick=${()=>setChange(v)}>${label}</button>`)}</div>
    <div class="growth-legend"><button aria-pressed=${axis===null} onClick=${()=>setAxis(null)}>全項目</button>
      ${series.map(s=>html`<button aria-pressed=${axis===s.i} onClick=${()=>setAxis(axis===s.i?null:s.i)}><i style=${{background:s.color}}/>${s.name}</button>`)}
    </div>
    ${points.length===1?html`<p>成長記録はまだありません。</p>`:html`<${GrowthChart} series=${visible} xDomain=${[first.day,last.day]} yDomain=${[low,high]} ticks=${Array.from({length:5},(_,i)=>low+i*step)} label=${(axis===null?'全項目':series[axis].name)+'の成長曲線'} formatY=${n=>(change&&n>.001?'+':'')+n.toFixed(1)}/><p class="growth-range"><span>${dateLabel(first.day)}</span><span>${dateLabel(last.day)}</span></p>`}
  </section>`;
}
const teamOptions=[['総合',p=>p.overall/10],...FIELD_AXES.map(([name,keys])=>[name,p=>abilityGroupValue(p,keys)]),
  ['GK能力',p=>abilityGroupValue(p,['GKR','GKC','GK1','GKH','GKD'])]];
export function TeamGrowth({state}) {
  const current=teamGrowthPoint(state),saved=state.archive.growth.team||[];
  const points=[...saved.filter(p=>p.day<current.day),current];
  return html`<section class="team-growth"><h2>チームの成長曲線</h2><details><summary>現役の平均</summary><small>入部・引退で顔ぶれが変わると、平均も変わります。</small></details><${GrowthHistoryChart} points=${points} options=${teamOptions}/></section>`;
}
