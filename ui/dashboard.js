import {goalPromptNeeded,newlyAchieved} from '../sim/yearGoals.js';
import {PlayerLabel} from './playerLabel.js';
import {html,useState,useRef} from './vendor/preact-htm.js';
import {WORLD_MATCHES} from '../data/worldmatches.js';
import {dateLabel,calendar} from '../sim/clock.js';
import {opponentId} from '../sim/competitions.js';
import {dueSlots} from '../sim/equipment.js';
import {menuForDay,planForDay,sessions,sessionLabel} from '../sim/training.js';
import {nextOfficial,ownFixtures,shortComp,firstTeamCondition,teamFatigueImpact,schoolDisplayName} from '../sim/coach.js';
import {actionUsed} from '../sim/recruiting.js';
import {fatigueLabel,effectArrow} from './playerMood.js';
import {Portrait} from './portrait.js';
import {MatchStrength} from './matchStrength.js';
import {CampCallout} from './campCallout.js';
import {TalkHomeCard} from './talk.js';

const newsTitles={growth:'週次の練習・成長報告',monthly:'月次の活動報告',retirement:'3年生の引退',generation:'卒業・新入生の入部',recruiting:'視察・勧誘の開始',injury:'怪我・復帰',camp:'合宿の報告',birthday:'選手の誕生日',alumni:'卒業生のキャリア',league:'県リーグの昇降格',suspension:'出場停止',compEnd:'大会の優勝・準優勝'};
export function Dashboard({state,onNavigate,onNews,talk,onWorldMatch,busy}) {
  const worldPicker=useRef(null);
  const [tab,setTab]=useState('今後7日');
  const day=state.clock.day,next=nextOfficial(state),fixtures=ownFixtures(state),condition=firstTeamCondition(state),impact=teamFatigueImpact(state);
  const news=state.inbox.filter(e=>newsTitles[e.kind]).slice().sort((a,b)=>b.day-a.day||b.id.localeCompare(a.id));

  const hasAdvice=Array.from({length:7},(_,i)=>sessions(planForDay(state,day+i)).some(e=>e.menu==='manager')).some(Boolean);
  const practice=fixtures.filter(m=>!m.res&&state.comps[m.comp]?.code==='friendly').sort((a,b)=>a.day-b.day)[0];
  const setupPrompt=!state.archive.records[`setup:${calendar(day).season}`];
  const goalPrompt=goalPromptNeeded(state), achieved=!goalPrompt&&newlyAchieved(state).length>0;
  return html`<main class="coach-screen home-screen"><header class="screen-tabs"><div class="match-tabs">${['今後7日','ニュース'].map(t=>html`<button aria-pressed=${tab===t} onClick=${()=>setTab(t)}>${t}</button>`)}</div><h1 class="home-school-name">${schoolDisplayName(state,state.ownSchool)}</h1><button class="world-match-open" disabled=${busy} onClick=${()=>worldPicker.current.showModal()}>世界最高峰の試合を観戦</button></header>
    <dialog ref=${worldPicker} aria-labelledby="world-match-title">
      <div class="dialog-heading"><h2 id="world-match-title">世界最高峰の試合を観戦</h2><button onClick=${()=>worldPicker.current.close()}>閉じる</button></div>
      <div class="world-match-cards">${WORLD_MATCHES.map(card=>html`
        <button key=${card.id} disabled=${busy} onClick=${()=>{worldPicker.current.close();onWorldMatch(card);}}>
          <small>${card.title}</small><strong>${card.teams.map(team=>team.name).join(' vs ')}</strong>
        </button>`)}</div>
    </dialog><div class="screen-body">
    ${tab==='今後7日'?html`<div class="home-week"><div class="week-summary"><button onClick=${()=>onNavigate('行動')}>行動 ${actionUsed(state)?'使用済み':'残り1回'}</button><span>スタメンの疲労 <b>${fatigueLabel(condition.fatigue)}</b></span><button onClick=${()=>onNavigate('練習')}>練習を変更</button></div>
      <div class="fatigue-impact"><span>チームの疲労 <b>${fatigueLabel(impact.fatigue)}</b></span><span>発揮能力 ${effectArrow(1-impact.abilityLoss/100)}</span><span>練習効率 ${effectArrow(1-impact.trainingLoss/100)}</span></div><div class="week-strip" aria-label="今後1週間">${Array.from({length:7},(_,i)=>{const c=calendar(day+i),m=fixtures.find(m=>m.day===day+i),plan=menuForDay(state,day+i);return html`<article class=${`week-day ${m&&state.comps[m.comp]?.profile?'official-day':''}`}><strong>${i===0?'今日':`${c.month}/${c.date}`}<small>${'日月火水木金土'[c.weekday]}</small></strong><span>${m?shortComp(state.comps[m.comp]):plan.winterBreak?'年末年始の休養':plan.camp?'合宿':sessions(plan).map((p,j)=>`${j?'後':'前'} ${sessionLabel(p)}${p.menu==='rest'?'':'・'+({light:'低',normal:'中',hard:'高'}[p.intensity])}`).map(label=>html`<small class="week-menu">${label}</small>`)}</span></article>`;})}</div>
      <div class="home-match-summary">${next?html`<section class="next-official"><div><span class="eyebrow">次の公式戦 · あと${Math.max(0,next.day-day)}日</span><h2>${schoolDisplayName(state,opponentId(state,next))}</h2><p><b>${dateLabel(next.day)}</b> · ${shortComp(state.comps[next.comp])}</p></div><${MatchStrength} state=${state} fixture=${next} compact=${true}/></section>`:html`<p>次の公式戦：未定</p>`}<div class="next-fixture-line">練習試合：${practice?`${dateLabel(practice.day)} · ${schoolDisplayName(state,opponentId(state,practice))}`:'予定なし'}</div></div>

      ${setupPrompt||goalPrompt||achieved?html`<div class="home-prompts">
        ${setupPrompt?html`<aside class="season-setup-prompt"><span>新年度の基本戦術とスタメンを見直しましょう。</span><button onClick=${()=>onNavigate('戦術')}>戦術を確認・保存</button></aside>`:null}
        ${goalPrompt?html`<aside class="season-setup-prompt"><span>今年度の目標を決められます（任意）。</span><button onClick=${()=>onNavigate('部')}>部 → 目標</button></aside>`:achieved?html`<aside class="season-setup-prompt"><span>追加の目標を達成しました。</span><button onClick=${()=>onNavigate('部')}>部で確認</button></aside>`:null}
      </div>`:null}
      ${talk?html`<${TalkHomeCard} state=${state} busy=${talk.busy} seen=${talk.seen} onJoin=${talk.onJoin} onSeen=${talk.onSeen} onOpen=${talk.onOpen}/>`:null}
      <div class="home-week-notes"><${CampCallout} state=${state} onNavigate=${onNavigate}/>
        ${dueSlots(state).length?html`<small class="equip-home-note">用具が整備時期です（部 → 運営）。直すまでは加点が止まります。</small>`:null}
        ${hasAdvice?html`<small class="advice-preview-note">おすすめの予定は現在の状態による見込みです。当日の疲労に合わせて調整します。</small>`:null}
      </div></div>`:tab==='ニュース'?html`<div class="news-pages">${news.map(n=>{
        const player=n.kind==='birthday'?state.persons[n.params.players[0]]:n.kind==='injury'?state.persons[n.params.id]:null;
        return html`<button onClick=${()=>onNews(n.id)}><time>${dateLabel(n.day).slice(5)}</time><strong class="news-person">${player?html`<${Portrait} player=${player} size=${28}/><span><${PlayerLabel} player=${player} grade=${true}/> · ${newsTitles[n.kind]}</span>`:newsTitles[n.kind]}</strong><span>${n.done?'確認済み':n.need?'要確認':''} →</span></button>`;
      })}${!news.length?html`<p>ニュースはまだありません。</p>`:null}</div>`:null}  </div></main>`;
}
