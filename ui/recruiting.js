import {ScreenHelp} from './coachHelp.js';
import {LineIcon} from './lineIcon.js';
import {html,useState} from './vendor/preact-htm.js';
import {calendar} from '../sim/clock.js';
import {rankName} from '../sim/playerPresentation.js';
import {PlayerLabel} from './playerLabel.js';
import {primaryPosition} from '../sim/players.js';
import {legacyReason} from '../sim/legacy.js';
import {recruitingOpen,jhsDisplayName,actionUsed,recruitmentAction,openRecruiting,scoutingNotes,scoutingRanges,scoutRank,admissionChance,recruitRecommendation,setRecruitHidden,recruitMarks,positionStanding,standoutAbility,rivalPull,intakeBasis} from '../sim/recruiting.js';
import {ABILITY_LABELS} from './abilityLabels.js';
import {juniorIntro,scoutReport} from '../sim/words.js';
export function RecruitingScreen({state,busy,onChange,onTrialEnd}){
  const [selected,setSelected]=useState(null),[msg,setMsg]=useState({day:null,text:''}),[showHidden,setShowHidden]=useState(false);
  const [query,setQuery]=useState(''),[position,setPosition]=useState('全位置'),[status,setStatus]=useState('全状態'),[order,setOrder]=useState('名前');
  const hidden=state.recruit.hidden||[],pool=state.recruit.pool,positions=[...new Set(pool.map(id=>primaryPosition(state.persons[id])))].sort();
  const stateOf=id=>hidden.includes(id)?'非表示':state.recruit.offers[id]?'声かけ済み':state.recruit.obs[id]?'視察済み':'未視察';
  const ids=pool.filter(id=>{const q=state.persons[id];return (showHidden||!hidden.includes(id))&&(position==='全位置'||primaryPosition(q)===position)&&(status==='全状態'||stateOf(id)===status)&&(!query||[q.name,q.kana].flat().join('').includes(query.trim()));})
    .sort((a,b)=>order==='視察回数'?(state.recruit.obs[b]||0)-(state.recruit.obs[a]||0)||a.localeCompare(b):order==='位置'?primaryPosition(state.persons[a]).localeCompare(primaryPosition(state.persons[b]))||a.localeCompare(b):state.persons[a].kana.join('').localeCompare(state.persons[b].kana.join(''),'ja'));
  const p=state.persons[ids.includes(selected)?selected:ids[0]],open=recruitingOpen(state),used=actionUsed(state);
  const recommendation=p?recruitRecommendation(state,p.id):null,excluded=hidden.includes(p?.id);
  const {marks,provisional}=recruitMarks(state),mark=marks[p?.id],place=p?positionStanding(state,p.id):null,standout=p?standoutAbility(state,p.id):null;
  const chance=p&&state.recruit.obs[p.id]?admissionChance(state,p.id):null;
  const admissionNote=p&&!state.recruit.legacyOffers?.includes(p.id)?[rivalPull(intakeBasis(state),p.id)>=20&&chance!==null?'強豪校も狙っている':'',legacyReason(intakeBasis(state))].filter(Boolean).join(' '):'';
  const message=msg.day===state.clock.day?msg.text:'',setMessage=text=>setMsg({day:state.clock.day,text}); // 日が替われば前日の「使いました」は消える
  async function act(kind){if(await onChange(s=>recruitmentAction(s,p.id,kind)))setMessage(kind==='scout'?'視察しました。':'声をかけました。');}
  return html`<section class="recruit-layout soft-ui" aria-label="視察・勧誘"><main class="recruit-list card soft-card"><div class="coach-help-title"><h2><${LineIcon} name="target"/> 視察・勧誘</h2><${ScreenHelp} topic="視察・勧誘"/></div><p aria-label=${`今日の行動 ${used?'使用済み':'残り1回'}`}>残り ${used?'○':'●'}</p>
    ${onTrialEnd?html`<button disabled=${busy} onClick=${onTrialEnd}>確認用：声かけを残して年度末へ</button>`:null}
    <p class="muted">締切 1/31</p>
    ${hidden.length?html`<label><input type="checkbox" checked=${showHidden} onChange=${e=>setShowHidden(e.currentTarget.checked)}/>非表示の候補も表示</label>`:null}
    <div class="recruit-filters"><input aria-label="候補を検索" placeholder="名前・読み" value=${query} onInput=${e=>setQuery(e.currentTarget.value)}/>
      <select aria-label="位置で絞る" value=${position} onChange=${e=>setPosition(e.currentTarget.value)}>${['全位置',...positions].map(v=>html`<option>${v}</option>`)}</select>
      <select aria-label="状態で絞る" value=${status} onChange=${e=>setStatus(e.currentTarget.value)}>${['全状態','未視察','視察済み','声かけ済み','非表示'].map(v=>html`<option>${v}</option>`)}</select>
      <select aria-label="候補の並び順" value=${order} onChange=${e=>setOrder(e.currentTarget.value)}>${['名前','位置','視察回数'].map(v=>html`<option value=${v}>${v}順</option>`)}</select></div>
    ${!open?html`<p class="notice">${[2,3].includes(calendar(state.clock.day).month)?'視察・声かけは1月末で締め切りました。入部の結果は2月上旬に発表されます。':'今は準備期間です。10月から候補を確認できます。'}</p>`:!ids.length?state.recruit.pool.length?html`<p>表示中の候補はいません。</p>`:html`<button disabled=${busy} onClick=${()=>onChange(openRecruiting)}>候補を確認する</button>`:ids.map(id=>{
      const q=state.persons[id],obs=state.recruit.obs[id];
      return html`<button class="recruit-candidate" aria-pressed=${q.id===p?.id} onClick=${()=>{setSelected(id);setMessage('');}}><strong>${marks[id]?html`<b class="recruit-mark" title=${provisional?'能力の見立て（暫定）':'能力の見立て'}>${marks[id]}</b> `:''}<${PlayerLabel} player=${q} limited=${true}/> · ${primaryPosition(q)}</strong><span>${hidden.includes(id)?'非表示':state.recruit.offers[id]?'声かけ済み':obs?`視察 ${obs/25}回`:'未視察'}${scoutRank(state,id)?` · ${rankName(scoutRank(state,id))}`:''}</span></button>`;})}
    <p class="muted">「行動」から新しい候補を探せます。</p>${onTrialEnd?html`<p class="muted">年度末への即時進行は確認用だけです。以降の試合は簡易計算で進め、通常のゲームには影響しません。</p>`:null}</main>
    <aside class="recruit-detail card soft-card">${p?html`<h2><${LineIcon} name="player"/> <${PlayerLabel} player=${p} limited=${true}/></h2><p>${jhsDisplayName(state.jhs[p.life.now.org].name)} · 中学3年 · ${primaryPosition(p)}</p>
      ${state.recruit.obs[p.id]?html`<p class="recruit-intro">${juniorIntro(state.meta.seed,p)}</p>`:null}
      <div class="actions recruit-actions"><button aria-label="視察する（行動を1回使う）" disabled=${busy||used||!open||excluded||state.recruit.obs[p.id]>=100} onClick=${()=>act('scout')}>視察する ●</button><button aria-label="入部の声をかける（行動を1回使う）" disabled=${busy||used||!open||excluded||!state.recruit.obs[p.id]||!!state.recruit.offers[p.id]||Object.keys(state.recruit.offers).length>=12} onClick=${()=>act('invite')}>入部の声をかける ●</button><button disabled=${busy} onClick=${()=>onChange(s=>setRecruitHidden(s,p.id,!excluded))}>${excluded?'候補に戻す':'候補から外す'}</button></div>
      <div class="recruit-recommendation"><h3><${LineIcon} name="talk"/> おすすめ度</h3><p>${mark?html`<span>能力 <b class="recruit-mark">${mark}</b>${provisional?'（暫定）':''} · </span>`:null}<strong>${recommendation.label}</strong> · ${recommendation.reason}</p>${state.recruit.obs[p.id]?html`<p class="recruit-voice">「${scoutReport(state,p.id)}」</p>`:null}${place?html`<p>来春の${place.position}で ${place.rank}番手／${place.count}人</p>`:null}</div><h3><${LineIcon} name="report"/> 視察メモ</h3><details><summary aria-label=${`視察の進捗 ${state.recruit.obs[p.id]||0}%、押すと説明`}>視察の進捗 ${'●'.repeat(Math.floor((state.recruit.obs[p.id]||0)/25))}${'○'.repeat(4-Math.floor((state.recruit.obs[p.id]||0)/25))} ${state.recruit.obs[p.id]||0}%</summary><small>●は進捗25%分。100%で能力の基準が確定します。1回の進み方はマネージャーの人数で変わります。</small></details>${scoutRank(state,p.id)?html`<p><strong>高校レベル基準 ${scoutRank(state,p.id)}</strong></p>`:null}${state.recruit.obs[p.id]?[...scoutingNotes(state,p.id),...(standout?[`一芸: ${ABILITY_LABELS[standout]}は光るものがあります。`]:[])].map(note=>html`<p>${note}</p>`):html`<details><summary aria-label="視察で分かる内容の説明"><${LineIcon} name="lock"/> 視察で分かる</summary><small>能力や志向の目安は視察で分かります。</small></details>`}
      ${state.recruit.obs[p.id]?html`<p><strong>入部見込み ${state.recruit.legacyOffers?.includes(p.id)?'旧方式で判定':Math.round(chance)+'%'}</strong>${state.recruit.legacyOffers?.includes(p.id)?null:html` <meter min=${0} max=${100} value=${chance} aria-label=${`入部見込み ${Math.round(chance)}%`}/>`}</p>${admissionNote?html`<p class="muted">${admissionNote}</p>`:null}<div class="scouting-ranges">${scoutingRanges(state,p.id).map(r=>html`<span>${r.label} <b>${Math.round(r.low)===Math.round(r.high)?Math.round(r.low):Math.round(r.low)+'〜'+Math.round(r.high)}</b></span>`)}</div>`:null}

      <p class="notice" role="status">${message|| (used?'今日の行動は終わり':'')}</p>
      <p class="muted">声かけで本人の関心を高めます。声かけ後も本人が進学先を選び、入部した選手を翌春の12人に含めます。残りは一般入部です。</p><p class="muted">視察を重ねると能力の幅が狭まり、声かけ後の入部見込みが上がります。</p>`:html`<h2>候補を選ぶ</h2>`}</aside></section>`;
}
