import {html,useState} from './vendor/preact-htm.js';
import {dateLabel,calendar} from '../sim/clock.js';
import {opponentId} from '../sim/competitions.js';
import {menuForDay,planForDay,sessions,sessionLabel,INTENSITIES} from '../sim/training.js';
import {nextOfficial,ownFixtures,shortComp,firstTeamCondition,teamFatigueImpact,goalOptions,chooseGoal,goalProgress} from '../sim/coach.js';
import {Strength} from './coachParts.js';

const newsTitles={growth:'週次の練習・成長報告',monthly:'月次の活動報告',retirement:'3年生の引退',generation:'卒業・新入生の入部',recruiting:'視察・勧誘の開始'};
export function Dashboard({state,onNavigate,onReview,ended,onNews,onChange}) {
  const [tab,setTab]=useState('今週'),[editGoal,setEditGoal]=useState(false);
  const day=state.clock.day,next=nextOfficial(state),fixtures=ownFixtures(state),condition=firstTeamCondition(state),impact=teamFatigueImpact(state),goal=state.club.coach.goal;
  const news=state.inbox.filter(e=>newsTitles[e.kind]).slice().sort((a,b)=>b.day-a.day||b.id.localeCompare(a.id));

  const hasAdvice=Array.from({length:7},(_,i)=>sessions(planForDay(state,day+i)).some(e=>e.menu==='manager')).some(Boolean);
  const practice=fixtures.filter(m=>!m.res&&state.comps[m.comp]?.code==='friendly').sort((a,b)=>a.day-b.day)[0];
  return html`<main class="coach-screen home-screen"><header class="screen-tabs"><div class="match-tabs">${['今週','ニュース','目標'].map(t=>html`<button aria-pressed=${tab===t} onClick=${()=>setTab(t)}>${t}</button>`)}</div><small>${state.schools[state.ownSchool].name}</small></header><div class="screen-body">
    ${tab==='今週'?html`<div class="week-summary"><span>現在の先発平均疲労 <b>${condition.fatigue}</b>/100</span><meter min="0" max="100" value=${condition.fatigue}/><span>疲労50以上：${condition.tired}人</span><button onClick=${()=>onNavigate('練習')}>練習を変更</button></div>
      <div class="fatigue-impact"><span>現役${impact.count}人の平均疲労 <b>${impact.fatigue}</b>/100</span><span>発揮能力：対象能力 ${impact.abilityLoss}%減少</span><span>練習効率：${impact.trainingLoss}%減少</span><small>疲労による平均。能力は身体・判断・GK等が対象。調子の補正は含みません。</small></div><div class="week-strip" aria-label="今後1週間">${Array.from({length:7},(_,i)=>{const c=calendar(day+i),m=fixtures.find(m=>m.day===day+i);return html`<article class=${`week-day ${m&&state.comps[m.comp]?.profile?'official-day':''}`}><strong>${i===0?'今日':`${c.month}/${c.date}`}<small>${'日月火水木金土'[c.weekday]}</small></strong><span>${m?shortComp(state.comps[m.comp]):sessions(menuForDay(state,day+i)).map((p,j)=>`${j?'午後':'午前'} ${sessionLabel(p)}${p.menu==='rest'?'':'・'+INTENSITIES[p.intensity].name}`).map(label=>html`<small class="week-menu">${label}</small>`)}</span></article>`;})}</div>
      ${hasAdvice?html`<small class="advice-preview-note">おすすめの予定は現在の状態による見込みです。当日の疲労に合わせて調整します。</small>`:null}<div class="home-match-summary">${next?html`<section class="next-official"><div><span class="eyebrow">次の公式戦 · あと${Math.max(0,next.day-day)}日</span><h2>${state.schools[opponentId(state,next)].name}</h2><p><b>${dateLabel(next.day)}</b> · ${shortComp(state.comps[next.comp])}</p></div><${Strength} state=${state} opponent=${opponentId(state,next)}/></section>`:html`<p>次の公式戦：未定</p>`}<div class="next-fixture-line">練習試合：${practice?`${dateLabel(practice.day)} · ${state.schools[opponentId(state,practice)].name}`:'予定なし'}</div></div>

      ${!state.archive.records[`setup:${calendar(day).season}`]?html`<aside class="season-setup-prompt"><span>新年度のメンバーで、基本戦術と先発を見直しましょう。</span><button onClick=${()=>onNavigate('戦術')}>戦術を確認・保存</button></aside>`:null}`:tab==='ニュース'?html`<div class="news-pages">${news.map(n=>html`<button onClick=${()=>onNews(n.id)}><time>${dateLabel(n.day).slice(5)}</time><strong>${newsTitles[n.kind]}</strong><span>${n.done?'確認済み':'未確認'} →</span></button>`)}${!news.length?html`<p>ニュースはまだありません。</p>`:null}</div>`:!goal||editGoal?html`<div class="goal-options"><h2>今季の部目標を選ぶ</h2><p>現在の戦力からの提案です。ゲーム内の試験用大会に合わせています。</p><div>${goalOptions(state).map(o=>html`<article><h3>${o.label}</h3>${o.targets.map(t=>html`<p>${shortComp(state.comps[t.comp])}：${t.kind==='rank'?`${t.value}位以内`:`${t.value}勝`}</p>`)}<button onClick=${async()=>{if(await onChange(s=>chooseGoal(s,o.level)))setEditGoal(false);}}>この目標にする</button></article>`)}</div></div>`:html`<section class="goal-progress"><header><h2>${goal.year}年度 · ${goal.label}の目標</h2><button onClick=${()=>setEditGoal(true)}>選び直す</button></header><div>${goal.targets.map(t=>html`<article><b>${shortComp(state.comps[t.comp])}</b><span>${goalProgress(state,t)}</span></article>`)}</div></section>`}
  </div></main>`;
}
