import {html,useState} from './vendor/preact-htm.js';
import {SeasonReviewScreen} from './seasonReview.js';
import {Portrait} from './portrait.js';
import {Pager} from './coachParts.js';
export function ClubScreen({state,onExport,busy,onRecruit}) {
  const [selected,setSelected]=useState(null),[tab,setTab]=useState('年度'),[page,setPage]=useState(0);
  const record=state.archive.records[`season:${selected}`];
  if(record)return html`<${SeasonReviewScreen} state=${state} record=${record} onClose=${()=>setSelected(null)} onExport=${onExport} busy=${busy}/>`;
  const graduates=Object.values(state.persons).filter(p=>p.status==='graduate').sort((a,b)=>b.life.log.findLast(e=>e[1]==='graduation')[0]-a.life.log.findLast(e=>e[1]==='graduation')[0]||a.id.localeCompare(b.id));
  const years=state.archive.seasons.slice().reverse(),recruits=Object.entries(state.archive.records).filter(([key])=>key.startsWith('recruit:')).map(([,r])=>r).sort((a,b)=>b.year-a.year);
  const items=tab==='年度'?years:tab==='卒業生'?graduates:recruits,limit=tab==='卒業生'?6:3;
  return html`<section class="coach-screen"><header class="screen-tabs"><div class="match-tabs">${['年度','卒業生','勧誘結果'].map(t=>html`<button aria-pressed=${tab===t} onClick=${()=>{setTab(t);setPage(0);}}>${t}</button>`)}</div><button onClick=${onRecruit}>視察・勧誘へ</button></header><div class="screen-body">${tab==='卒業生'?html`<div class="report-member-grid">${items.slice(page*limit,page*limit+limit).map(p=>html`<div><${Portrait} player=${p}/><span><b>${p.name.join(' ')}</b><small>${p.life.log.findLast(e=>e[1]==='graduation')[0]}年度卒 · ${p.play.season.apps}試合 ${p.play.season.g}得点</small></span></div>`)}</div>`:html`<div class="fixture-pages">${items.slice(page*limit,page*limit+limit).map(r=>html`<article class="compact-fixture"><b>${r.year}年度</b>${tab==='年度'?html`<span>当時の部員 ${r.squad.length}人</span><button onClick=${()=>setSelected(r.year)}>振り返り</button>`:html`<span>声かけ${r.invited.length}人 · 入部${r.joined.length}人 · 他の進路${r.declined.length}人</span>`}</article>`)}</div>`}${!items.length?html`<p class="empty-state">年度を終えると、ここに記録が残ります。</p>`:null}<${Pager} page=${page} pages=${Math.ceil(items.length/limit)} onChange=${setPage}/></div></section>`;
}
