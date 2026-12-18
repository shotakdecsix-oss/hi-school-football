import {PlayerLabel,playerLabelText,usePlayerTypeReference} from './playerLabel.js';
import {rankName} from '../sim/playerPresentation.js';
import {html,useState} from './vendor/preact-htm.js';
import {dateLabel} from '../sim/clock.js';
import {RANKS,cohortCurves} from '../sim/growthHistory.js';
import {Portrait} from './portrait.js';
import {AlumniList} from './alumni.js';

// 成長の足跡: 代別（入学年度ごと）・チーム・個人（卒業生を含む）。総合力は表示用に 1/10（他の画面と同じ）。
const BANDS=[[105,'S'],[92,'A'],[80,'B'],[68,'C'],[56,'D'],[44,'E'],[32,'F']]; // 高校レベル基準の下限（sim/playerPresentation.js）
const COLORS=['#8fd3ff','#ffcf33','#7bd88f','#f08c8c','#c9a7f5','#f2b36b','#9ad1c9'];
function Lines({series,note,range}) {
  const vals=series.flatMap(s=>s.pts.map(p=>p[1])),min=Math.min(...vals,30),max=Math.max(...vals,60);
  const low=Math.floor(min/12)*12,high=Math.ceil(max/12)*12,xs=series.flatMap(s=>s.pts.map(p=>p[0]));
  const x0=range?range[0]:Math.min(...xs),x1=Math.max(range?range[1]:Math.max(...xs),x0+1),X=v=>44+336*(v-x0)/(x1-x0),Y=v=>156-130*(v-low)/(high-low);
  return html`<svg viewBox="0 0 400 176" role="img" aria-label="成長の足跡">
    ${BANDS.filter(([v])=>v>low&&v<high).map(([v,l])=>html`<g><line x1="44" x2="380" y1=${Y(v)} y2=${Y(v)} stroke="#6b8474" stroke-dasharray="3 3"/><text x="40" y=${Y(v)+4} text-anchor="end" fill="currentColor" font-size="10">${l}</text></g>`)}
    ${range?html`<g fill="currentColor" font-size="10"><text x="44" y="171">${dateLabel(x0)}</text><text x="380" y="171" text-anchor="end">${dateLabel(x1)}</text></g>`:null}
    ${series.map((s,i)=>html`<polyline fill="none" stroke=${s.color||COLORS[i%COLORS.length]} stroke-width="2" points=${s.pts.map(p=>`${X(p[0])},${Y(p[1])}`).join(' ')}><title>${s.name}</title></polyline>`)}
  </svg>${note?html`<p class="growth-range">${note}</p>`:null}
  <div class="growth-legend">${series.map((s,i)=>html`<span><i style=${{background:s.color||COLORS[i%COLORS.length]}}/>${s.name}</span>`)}</div>`;
}
export function GrowthTrail({state}) {
  const [tab,setTab]=useState('代別'),[pid,setPid]=useState(null);
  const hist=state.archive.growth.hist;
  if(!hist||!hist.team.length)return html`<section class="team-growth"><h2>成長の足跡</h2><p>記録は毎月1日に残ります。まだ記録がありません。</p></section>`;
  const curves=cohortCurves(state),ents=Object.keys(curves).sort();
  return html`<section class="team-growth"><h2>成長の足跡</h2>
    <div class="match-tabs">${['代別','チーム','個人','卒業生'].map(v=>html`<button aria-pressed=${tab===v} onClick=${()=>setTab(v)}>${v}</button>`)}</div>
    ${tab==='代別'?html`<p>入学年度ごとの総合力の平均。ゲーム開始から現在までの実績を表示します。</p>
      <${Lines} range=${[0,state.clock.day]} series=${ents.map(e=>({name:`${e}年入学`,pts:curves[e].map(p=>[p.day,p.score])}))} note="総合力（点線は高校レベルの区切り S〜F）"/>`:null}
    ${tab==='チーム'?html`<p>先発11人の平均（チームのレベル）と、部員全体の平均。</p>
      <${Lines} series=${[{name:'先発の平均',pts:hist.team.map(p=>[p[0],p[1]]),color:COLORS[0]},{name:'部員全体の平均',pts:hist.team.map(p=>[p[0],p[3]]),color:COLORS[1]}]} note=${`${dateLabel(hist.team[0][0])} 〜 ${dateLabel(hist.team.at(-1)[0])}　いまのチームレベル ${rankName(RANKS[hist.team.at(-1)[2]])}`}/>`:null}
    ${tab==='卒業生'?html`<${AlumniList} state=${state}/>`:null}
    ${tab==='個人'?html`<${PlayerTrail} state=${state} hist=${hist} pid=${pid} setPid=${setPid}/>`:null}
  </section>`;
}
function PlayerTrail({state,hist,pid,setPid}) {
  const typeReference = usePlayerTypeReference();
  const ids=Object.keys(hist.players).filter(id=>state.persons[id]).sort((a,b)=>hist.players[b].ent-hist.players[a].ent||state.persons[a].name.join('').localeCompare(state.persons[b].name.join('')));
  const id=ids.includes(pid)?pid:ids[0],rec=hist.players[id],p=state.persons[id];
  if(!id)return html`<p>記録がありません。</p>`;
  return html`<label>選手 <select value=${id} onChange=${e=>setPid(e.currentTarget.value)}>${ids.map(i=>html`<option value=${i}>${hist.players[i].ent}年入学 ${playerLabelText(state.persons[i], typeReference)}${state.persons[i].status==='graduate'?'（卒業）':''}</option>`)}</select></label>
    <div class="report-member-grid"><div><${Portrait} player=${p}/><b><${PlayerLabel} player=${p} grade=${true}/></b></div></div>
    <${Lines} series=${[{name:'総合力',pts:rec.pts.map(q=>[q[0],q[1]]),color:COLORS[0]}]} note=${`${dateLabel(rec.pts[0][0])} 〜 ${dateLabel(rec.pts.at(-1)[0])}`}/>
    <table class="growth-table"><thead><tr><th>日付</th><th>総合力</th><th>レベル</th><th>★</th></tr></thead><tbody>${rec.pts.slice(-12).reverse().map(q=>html`<tr><td>${dateLabel(q[0])}</td><td>${(q[1]/10).toFixed(1)}</td><td>${rankName(RANKS[q[2]])}</td><td>${q[3]?'★'.repeat(q[3]):'—'}</td></tr>`)}</tbody></table>`;
}
