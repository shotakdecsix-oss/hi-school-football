import {Portrait} from './portrait.js';
import {Pager} from './coachParts.js';
import {GrowthList} from './coachParts.js';
import {growthMark} from '../sim/coach.js';
import {html,useState} from './vendor/preact-htm.js';
import {dateLabel} from '../sim/clock.js';
import {MENUS} from '../sim/training.js';
import {seasonReview} from '../sim/seasonReview.js';
import {ABILITY_LABELS} from './players.js';
import {AB} from '../engine/abil.js';
import {transitionReason} from '../sim/seasonTransition.js';
export const playTimeLabel=seconds=>`${Math.floor(seconds/3600)}時間${Math.floor(seconds%3600/60)}分`;
function Summary({summary}) {
  const t=summary.tally;
  return html`<p>${dateLabel(summary.from)} 〜 ${dateLabel(Math.max(summary.from,summary.to-1))}</p>
    <p><strong>${t.played}試合 · ${t.win}勝 ${t.draw}分 ${t.loss}敗</strong> ／ ${t.gf}得点 ${t.ga}失点</p>
    <p class="muted">PK戦は引き分けに含む（PK勝ち ${t.pkWin}・負け ${t.pkLoss}）。練習試合を含む。</p>`;
}
export function ReportScreen({state,report,busy,onAcknowledge,readOnly=false}) {
  const [tab,setTab]=useState('概要'),[page,setPage]=useState(0),[group,setGroup]=useState('入部');
  if(!report)return null;
  const weekly=report.kind==='growth',monthly=report.kind==='monthly',generation=report.kind==='generation',retiring=report.kind==='retirement';
  const summary=weekly?report.params.summary:monthly?report.params:null,changes=weekly?report.params.changes:monthly?report.params.changes:[],ids=[...new Set(changes.map(c=>c[0]))];
  const title={growth:'週次報告',monthly:'月次報告',generation:'卒業・新入生の入部',retirement:'3年生の引退',recruiting:'視察・勧誘の開始'}[report.kind]||'報告';
  const tabs=weekly||monthly?['概要','成長','練習']:generation||retiring?['概要','メンバー']:['概要'];
  const members=retiring?report.params.players:generation?(group==='入部'?report.params.entrants:report.params.graduates):[];
  return html`<section class="period-report coach-report" aria-label=${readOnly?'ニュースの本文':'定期報告'}><header><h2>${title}</h2><small>${dateLabel(report.day)} · ${readOnly?'保存した報告':'上のボタンで確認して続けられます'}</small></header><div class="match-tabs">${tabs.map(t=>html`<button aria-pressed=${tab===t} onClick=${()=>{setTab(t);setPage(0);}}>${t}</button>`)}</div><div class="report-body">
    ${tab==='概要'?summary?html`<${Summary} summary=${summary}/><div class="report-highlight"><b>${ids.length}人に成長の手応え</b><p>${ids.length?'「成長」から選手ごとの変化を見られます。':'練習を積み重ねています。能力の変化がない週もあります。'}</p></div>`:retiring?html`<h3>3年生${members.length}人が引退しました</h3><p>選手権を終え、試合への出場と練習による成長を終えます。卒業までは選手一覧に残ります。</p><p>次の試合は1・2年生のチームです。戦術からメンバーを確認できます。</p>`:generation?html`<div class="generation-counts"><span>卒業<strong>${report.params.graduates.length}人</strong></span><span>入部<strong>${report.params.entrants.length}人</strong></span><span>声かけから<strong>${report.params.recruited?.length||0}人</strong></span></div><p>在校生は進級し、新入生が加わりました。卒業生の記録は「部」に残ります。</p>`:html`<h3>10月から、来春のチームを考える</h3><p>「部」から視察・勧誘へ進めます。1日1行動で候補を視察し、入部の声をかけられます。</p><p>推薦枠はありません。声かけは確約ではなく、本人が進学先を選びます。</p>`:tab==='成長'?html`<${GrowthList} state=${state} changes=${changes.filter(c=>ids.slice(page*4,page*4+4).includes(c[0]))}/><${Pager} page=${page} pages=${Math.ceil(ids.length/4)} onChange=${setPage}/>`:tab==='練習'?html`<div class="report-menu-grid">${Object.entries(weekly?report.params.menus:summary.menus).map(([key,n])=>html`<article><b>${MENUS[key]?.name||'試合'}</b><span>半日換算 ${n*2}回分</span></article>`)}</div>`:html`${generation?html`<div class="match-tabs">${['入部','卒業'].map(g=>html`<button aria-pressed=${group===g} onClick=${()=>{setGroup(g);setPage(0);}}>${g}</button>`)}</div>`:null}<div class="report-member-grid">${members.slice(page*6,page*6+6).map(id=>html`<div><${Portrait} player=${state.persons[id]}/><b>${state.persons[id].name.join(' ')}</b></div>`)}</div><${Pager} page=${page} pages=${Math.ceil(members.length/6)} onChange=${setPage}/>`}
  </div>${readOnly?html`<footer><button onClick=${()=>onAcknowledge(report.id)}>ニュースへ戻る</button></footer>`:null}</section>`;
}

export function SeasonReviewScreen({state,onClose,onExport,onNext,busy,record=null}) {
  const [tab,setTab]=useState('成績'),[page,setPage]=useState(0),review=record||seasonReview(state),reason=onNext?transitionReason(state):'';
  const squad=state.archive.seasons.find(s=>s.year===review.year)?.squad||[];
  return html`<section class="period-report coach-report" aria-label="年度末の振り返り"><header><h2>${review.year}年度の振り返り</h2><small>${record?'記録した年度の結果です':'確認後に卒業・入部して翌年度へ進めます'}</small></header><div class="match-tabs">${['成績','成長',...(record?['当時の部員']:[])].map(t=>html`<button aria-pressed=${tab===t} onClick=${()=>{setTab(t);setPage(0);}}>${t}</button>`)}</div><div class="report-body">${tab==='成績'?html`<${Summary} summary=${review.summary}/><div class="report-menu-grid">${review.competitions.map(c=>html`<article><b>${c.name}</b><span>${c.rank?`${c.rank}位`:c.champion?'優勝':`${c.played}試合`}</span></article>`)}</div>`:tab==='成長'?html`<div class="growth-chips">${review.growth.slice(page*4,page*4+4).map(p=>html`<span><b>${state.persons[p.id].name.join(' ')}</b>${growthMark(p.gain*10)}</span>`)}</div><${Pager} page=${page} pages=${Math.ceil(review.growth.length/4)} onChange=${setPage}/>`:html`<div class="report-member-grid">${squad.slice(page*6,page*6+6).map(([id,no,pos,grade])=>html`<div><${Portrait} player=${state.persons[id]}/><span><b>${no} ${state.persons[id].name.join(' ')}</b><small>${grade}年 · ${pos}</small></span></div>`)}</div><${Pager} page=${page} pages=${Math.ceil(squad.length/6)} onChange=${setPage}/>`}${reason?html`<p class="notice">${reason}</p>`:null}</div><footer class="actions"><button onClick=${onClose}>${record?'年度一覧へ':'ホームへ'}</button><button disabled=${busy} onClick=${onExport}>セーブを書き出す</button>${onNext?html`<button class="primary" disabled=${busy||!!reason} onClick=${onNext}>卒業・入部して翌年度へ</button>`:null}</footer></section>`;
}
