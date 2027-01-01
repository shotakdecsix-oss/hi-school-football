import {html} from './vendor/preact-htm.js';
import {Portrait} from './portrait.js';
import {careerLabel} from '../sim/generation.js';
import {destinationOf,isProAlumni} from '../sim/careers.js';
import {roleScore} from '../sim/players.js';
import {highSchoolRank} from '../sim/playerPresentation.js';

export function GraduateCards({state,players,onSelect}) {
  const groups=new Map();
  for(const p of players){const year=p.life.log.findLast(e=>e[1]==='graduation')[0];if(!groups.has(year))groups.set(year,[]);groups.get(year).push(p);}
  return html`<div class="graduate-years">${[...groups].map(([year,ps])=>html`<section key=${year}><h3>${year}年度卒</h3><div class="alumni-card-grid">${ps.map(p=>{
    const a=state.archive.alumni?.[p.id],pro=a&&isProAlumni(a),nt=a?.log.some(l=>l[2]);
    return html`<button key=${p.id} onClick=${()=>onSelect(p.id)}><${Portrait} player=${p} size=${44}/><span class="alumni-card-copy"><b>${p.name.join(' ')}</b>
      ${a?html`<small>卒業時 ${a.grad.rank} · ${(a.grad.score/10).toFixed(1)}</small>`:null}
      <small>${careerLabel(p)}</small>${pro||nt?html`<strong class="graduate-mark">${pro?'プロ入り ':''}${nt?'代表選出':''}</strong>`:null}
      ${destinationOf(state,p.id)?html`<small class="alumni-destination">${destinationOf(state,p.id)}</small>`:null}</span></button>`;
  })}</div></section>`)}</div>`;
}

export function RecruitResult({state,r}) {
  const players=r.joined.map(id=>state.persons[id]).filter(Boolean),scores=players.map(roleScore),mean=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length/10:null;
  const counts=Object.fromEntries([...('SABCDEFG')].map(k=>[k,0]));for(const score of scores)counts[highSchoolRank(score)]++;
  return html`<article class="compact-fixture soft-card"><b>${r.year}年度</b><span>声かけ ${r.invited.length}人 · 入部 ${r.joined.length}人 · 他の進路 ${r.declined.length}人</span>
    ${scores.length?html`<details><summary>入部者の現在能力 · 平均 ${mean.toFixed(1)}</summary><div class="recruit-distribution">${Object.entries(counts).map(([rank,n])=>html`<span><b>${rank}</b><i><em style=${{width:n/scores.length*100+'%'}}/></i>${n}</span>`)}</div><details><summary>能力の記録</summary><small>卒業後を含む現在の能力。入部時点の値は記録されていません。</small></details></details>`:null}</article>`;
}
