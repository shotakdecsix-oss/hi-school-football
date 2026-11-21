import {html,useState} from './vendor/preact-htm.js';
import {KIT_PALETTE,schoolKit,matchKits} from '../data/kits.js';
import {SeasonReviewScreen} from './seasonReview.js';
import {careerLabel} from '../sim/generation.js';
import {Portrait} from './portrait.js';
import {InteractionHistory} from './interactionHistory.js';
import {Radar} from './players.js';
import {primaryPosition} from '../sim/players.js';
import {birthdayLabel} from '../sim/birthdays.js';
import {officialPlayerStats} from '../sim/friendly.js';
import {emptyMatchStats} from '../sim/training.js';
import {shortComp,goalOptions,chooseGoal,goalProgress} from '../sim/coach.js';

function ClubGoals({state,busy,onChange}) {
  const [editing,setEditing]=useState(false),goal=state.club.coach.goal;
  if(!goal||editing)return html`<div class="goal-options"><h2>今季の部目標を選ぶ</h2><div>
    ${goalOptions(state).map(o=>html`<article><h3>${o.label}</h3>
      ${o.targets.map(t=>html`<p>${shortComp(state.comps[t.comp])} ${t.kind==='rank'?`${t.value}位以内`:`${t.value}勝`}</p>`)}
      <button disabled=${busy} onClick=${async()=>{if(await onChange(s=>chooseGoal(s,o.level)))setEditing(false);}}>この目標にする</button>
    </article>`)}
  </div></div>`;
  return html`<section class="goal-progress"><header><h2>${goal.year}年度 · ${goal.label}の目標</h2><button onClick=${()=>setEditing(true)}>選び直す</button></header>
    <div>${goal.targets.map(t=>html`<article><b>${shortComp(state.comps[t.comp])}</b><span>${goalProgress(state,t)}</span></article>`)}</div>
  </section>`;
}
function GraduateDetail({state,player,onClose}) {
  const stats=officialPlayerStats(state).get(player.id)||emptyMatchStats(),body=player.play.body;
  return html`<section class="coach-screen"><header class="screen-tabs"><button onClick=${onClose}>‹ 卒業生一覧</button><h2>${player.name.join(' ')}</h2></header>
    <div class="screen-body"><div class="person-profile"><${Portrait} player=${player} size=${96}/><div>
      <p>${primaryPosition(player)} · ${careerLabel(player)}</p><p>生年月日 ${birthdayLabel(player.born)}</p><p>${body.h}cm ／ ${body.foot==='left'?'左':'右'}利き</p>
      <p>高校での公式戦通算 ${stats.apps}試合 · ${stats.min}分 · ${stats.g}得点 · ${stats.a}アシスト</p>
    </div></div><${Radar} player=${player}/><${InteractionHistory} player=${player}/></div></section>`;
}
function KitSettings({state,busy,onChange}) {
  const school=state.schools[state.ownSchool],kit=schoolKit(school,state.ownSchool),set=(key,v)=>onChange(s=>{const n=structuredClone(s),sc=n.schools[n.ownSchool];sc.kit={...schoolKit(sc,n.ownSchool),[key]:v};return n;});
  const preview=matchKits([kit,{main:'#3b7bf0',alt:'#ffffff'}],0)[0];
  const row=(key,label)=>html`<fieldset class="kit-row"><legend>${label}</legend><div class="kit-palette">${KIT_PALETTE.map(c=>html`<button type="button" aria-label=${c} aria-pressed=${kit[key]===c} disabled=${busy} style=${`background:${c};width:2rem;height:2rem;border-radius:50%;border:${kit[key]===c?'3px solid #fff':'1px solid #888'};margin:.15rem`} onClick=${()=>set(key,c)}></button>`)}</div><label>自由に選ぶ <input type="color" value=${kit[key]} disabled=${busy} onChange=${e=>set(key,e.currentTarget.value)}/></label></fieldset>`;
  return html`<div class="kit-settings"><p class="muted">試合の3D表示のユニフォームの色（見た目だけ）。相手と色が近いときは、アウェー側がアウェー色に替わります。</p>${row('main','ホーム色（シャツ）')}${row('alt','アウェー色（シャツ）')}<p>見本：<span style=${`display:inline-block;padding:.2rem .8rem;border-radius:.5rem;background:${preview.shirt};color:${preview.shirt==='#ffffff'?'#111':'#fff'};border:2px solid ${preview.shorts}`}>シャツ</span> <span style=${`display:inline-block;padding:.2rem .8rem;border-radius:.5rem;background:${preview.shorts};color:#111`}>パンツ</span></p></div>`;
}
export function ClubScreen({state,onExport,busy,onRecruit,onChange}) {
  const [selected,setSelected]=useState(null),[tab,setTab]=useState('年度'),[graduate,setGraduate]=useState(null);
  const record=state.archive.records[`season:${selected}`];
  if(record)return html`<${SeasonReviewScreen} state=${state} record=${record} onClose=${()=>setSelected(null)} onExport=${onExport} busy=${busy}/>`;
  if(graduate)return html`<${GraduateDetail} state=${state} player=${state.persons[graduate]} onClose=${()=>setGraduate(null)}/>`;
  const graduates=Object.values(state.persons).filter(p=>p.status==='graduate').sort((a,b)=>b.life.log.findLast(e=>e[1]==='graduation')[0]-a.life.log.findLast(e=>e[1]==='graduation')[0]||a.id.localeCompare(b.id));
  const years=state.archive.seasons.slice().reverse(),recruits=Object.entries(state.archive.records).filter(([key])=>key.startsWith('recruit:')).map(([,r])=>r).sort((a,b)=>b.year-a.year);
  const items=tab==='年度'?years:tab==='卒業生'?graduates:recruits;
  return html`<section class="coach-screen"><header class="screen-tabs"><div class="match-tabs">${['年度','目標','卒業生','勧誘結果','ユニフォーム'].map(t=>html`<button aria-pressed=${tab===t} onClick=${()=>{setTab(t);}}>${t}</button>`)}</div><button onClick=${onRecruit}>視察・勧誘へ</button></header><div class="screen-body">${tab==='ユニフォーム'?html`<${KitSettings} state=${state} busy=${busy} onChange=${onChange}/>`:tab==='目標'?html`<${ClubGoals} state=${state} busy=${busy} onChange=${onChange}/>`:tab==='卒業生'?html`<div class="report-member-grid">${items.map(p=>html`<button onClick=${()=>setGraduate(p.id)}><${Portrait} player=${p}/><span><b>${p.name.join(' ')}</b><small>${p.life.log.findLast(e=>e[1]==='graduation')[0]}年度卒 · ${careerLabel(p)}</small></span></button>`)}</div>`:html`<div class="fixture-pages">${items.map(r=>html`<article class="compact-fixture"><b>${r.year}年度</b>${tab==='年度'?html`<span>当時の部員 ${r.squad.length}人</span><button onClick=${()=>setSelected(r.year)}>振り返り</button>`:html`<span>声かけ${r.invited.length}人 · 入部${r.joined.length}人 · 他の進路${r.declined.length}人</span>`}</article>`)}</div>`}${tab!=='目標'&&tab!=='ユニフォーム'&&!items.length?html`<p class="empty-state">年度を終えると、ここに記録が残ります。</p>`:null}</div></section>`;
}
