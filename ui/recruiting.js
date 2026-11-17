import {html,useState} from './vendor/preact-htm.js';
import {primaryPosition} from '../sim/players.js';
import {recruitingOpen,actionUsed,recruitmentAction,openRecruiting,scoutingNotes,scoutingRanges,admissionChance} from '../sim/recruiting.js';
export function RecruitingScreen({state,busy,onChange,onTrialEnd}){
  const [selected,setSelected]=useState(null),[message,setMessage]=useState('');
  const ids=state.recruit.pool,p=state.persons[ids.includes(selected)?selected:ids[0]],open=recruitingOpen(state),used=actionUsed(state);
  async function act(kind){if(await onChange(s=>recruitmentAction(s,p.id,kind)))setMessage(kind==='scout'?'視察しました。今日の行動を使いました。':'入部の声をかけました。本人の希望を尊重し、入部の確約はしません。');}
  return html`<section class="recruit-layout" aria-label="視察・勧誘"><main class="recruit-list card"><h2>視察・勧誘</h2><p>${state.recruit.year}年度 · 今日の行動：${used?'使用済み':'未使用'}</p>
    ${onTrialEnd?html`<button disabled=${busy} onClick=${onTrialEnd}>確認用：声かけを残して年度末へ</button>`:null}
    <p class="muted">10月〜翌3月。1日1回、視察か声かけを行えます。</p>
    ${!open?html`<p class="notice">今は準備期間です。10月から候補を確認できます。</p>`:!ids.length?html`<button disabled=${busy} onClick=${()=>onChange(openRecruiting)}>候補を確認する</button>`:ids.map(id=>{
      const q=state.persons[id],obs=state.recruit.obs[id];
      return html`<button class="recruit-candidate" aria-pressed=${q.id===p?.id} onClick=${()=>{setSelected(id);setMessage('');}}><strong>${q.name.join(' ')} · ${primaryPosition(q)}</strong><span>${state.recruit.offers[id]?'声かけ済み':obs?`視察 ${obs/25}回`:'未視察'}</span></button>`;})}
    <p class="muted">まず1学年12人分の試験候補です。県内の全中学生ではありません。</p>${onTrialEnd?html`<p class="muted">年度末への即時進行は確認用だけです。以降の試合は仮の結果で進め、通常のゲームには影響しません。</p>`:null}</main>
    <aside class="recruit-detail card">${p?html`<h2>${p.name.join(' ')}</h2><p>${state.jhs[p.life.now.org].name} · 中学3年 · ${primaryPosition(p)}</p>
      <h3>コーチの見立て</h3>${scoutingNotes(state,p.id).map(note=>html`<p>${note}</p>`)}
      ${state.recruit.obs[p.id]?html`<p><strong>声かけ後の入部見込み ${state.recruit.legacyOffers?.includes(p.id)?'旧方式で判定':admissionChance(state,p.id)+'%'}</strong></p><div class="scouting-ranges">${scoutingRanges(state,p.id).map(r=>html`<span>${r.label} <b>${r.low===r.high?r.low:r.low+'〜'+r.high}</b></span>`)}</div>`:null}
      <div class="actions"><button disabled=${busy||used||!open||state.recruit.obs[p.id]>=100} onClick=${()=>act('scout')}>視察する</button><button disabled=${busy||used||!open||!state.recruit.obs[p.id]||!!state.recruit.offers[p.id]} onClick=${()=>act('invite')}>入部の声をかける</button></div>
      <p class="notice" role="status">${message|| (used?'今日の行動は使用済みです。翌日また行動できます。':'')}</p>
      <p class="muted">声かけで本人の関心を高めます。声かけ後も本人が進学先を選び、入部した選手を翌春の12人に含めます。残りは一般入部です。</p><p class="muted">視察を重ねると能力の幅が狭まり、声かけ後の入部見込みが上がります。</p>`:html`<h2>翌春の戦力を考える</h2><p>候補から選手を選ぶと、視察の記録や声かけ状況を見られます。</p>`}</aside></section>`;
}
