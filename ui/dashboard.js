import {html} from './vendor/preact-htm.js';
import {dateLabel,calendar} from '../sim/clock.js';
import {nextOwnMatch,opponentId} from '../sim/competitions.js';
import {menuForDay,sessions,sessionLabel} from '../sim/training.js';
import {actionUsed} from '../sim/recruiting.js';
import {TrainingPicture} from './trainingPicture.js';

const newsTitles={growth:'週次の練習・成長報告',monthly:'月次の活動報告',retirement:'3年生の引退',generation:'卒業・新入生の入部',recruiting:'視察・勧誘の開始'};
const shortMenu={basic:'基礎',pass:'パス',shoot:'シュート',defense:'守備',physical:'筋力',running:'走り込み',setplay:'セット',tactics:'戦術',scrimmage:'紅白戦',rest:'休養',match:'試合'};
export function Dashboard({state,onNavigate,onReview,ended}) {
  const day=state.clock.day,next=nextOwnMatch(state);
  const own=Object.values(state.matches).filter(m=>m.home===state.ownSchool||m.away===state.ownSchool);
  const practice=own.filter(m=>!m.res&&state.comps[m.comp]?.code==='friendly'&&m.day>=day).sort((a,b)=>a.day-b.day)[0];
  const news=state.inbox.filter(e=>newsTitles[e.kind]).slice().reverse().slice(0,6);
  const nextName=next?state.schools[opponentId(state,next)].name:'';
  return html`<main class="dashboard" aria-label="ダッシュボード"><section class="dashboard-lead"><article class="fixture-hero"><span class="eyebrow">NEXT OFFICIAL MATCH</span><h2>次の公式戦</h2>${next?html`<div class="fixture-heading"><div class="countdown"><b>${Math.max(0,next.day-day)}</b><span>${next.day<=day?'本日・試合日':'日後'}</span></div><div><p>${dateLabel(next.day)}</p><h3>vs ${nextName}</h3><p>${state.comps[next.comp].name} · 第${next.round}節／回戦</p></div></div><div class="fixture-meta"><span>${next.home===state.ownSchool?'HOME':'AWAY'}</span><span>${next.rules.half}分ハーフ</span><span>動作確認用の仮日程・規定</span></div><button onClick=${()=>onNavigate('試合')}>対戦・日程を見る →</button>`:html`<p>次の公式戦は未定です。</p>${ended?html`<button onClick=${onReview}>年度末の振り返り</button>`:null}`}</article>
    <div class="dashboard-side"><article class="card practice-card"><span class="eyebrow">PRACTICE MATCH</span><h3>次の練習試合</h3><p>${practice?dateLabel(practice.day):'予定なし'}</p><p class="muted">${practice?state.schools[opponentId(state,practice)].name:'練習試合は「試合」で当日開催できます。'}</p></article><article class="card action-card"><span class="eyebrow">TODAY'S ACTION</span><h3>視察・勧誘</h3><p>${actionUsed(state)?'今日の行動は使用済み':'今日の行動：残り1枠'}</p><button onClick=${()=>onNavigate('勧誘')}>候補を見る →</button></article></div></section>
    <section class="week-card card"><div class="section-heading"><h2>今後1週間</h2><span class="muted">午前 / 午後</span><button onClick=${()=>onNavigate('練習')}>練習を設定</button></div><div class="week-timeline">${Array.from({length:7},(_,i)=>{const d=day+i,c=calendar(d),fixture=own.find(m=>m.day===d),parts=sessions(menuForDay(state,d));return html`<article class=${`day-tile ${i===0?'today':''} ${fixture?'match-day':''}`}><h3>${i===0?'今日':`${c.month}/${c.date}`}<small>${'日月火水木金土'[c.weekday]}</small></h3>${fixture?html`<span class="match-badge">${state.comps[fixture.comp]?.code==='friendly'?'練習試合':'公式戦'}</span><p class="day-opponent">${state.schools[opponentId(state,fixture)].name}</p>`:null}${parts.map((part,j)=>html`<div class="tile-session"><small>${j?'午後':'午前'}</small><${TrainingPicture} menu=${part.menu}/><span title=${sessionLabel(part)}>${shortMenu[part.menu]}</span></div>`)}</article>`;})}</div></section>
    <section class="card news-card"><h2>ニュース</h2>${news.length?news.map(n=>html`<p><time>${dateLabel(n.day).slice(5)}</time><span>${newsTitles[n.kind]}</span><small>${n.done?'確認済み':'届いています'}</small></p>`):html`<p class="muted">新しいニュースはありません。</p>`}</section></main>`;
}
