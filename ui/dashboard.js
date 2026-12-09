import {goalPromptNeeded,newlyAchieved,judgeTarget} from '../sim/yearGoals.js';
import {yearCycle,nextEvents,QUARTERS} from '../sim/yearCycle.js';
import {peekView,openTalks,TOPIC_LABELS} from '../sim/talkView.js';
import {PlayerLabel} from './playerLabel.js';
import {html,useState,useEffect,useRef,useMemo} from './vendor/preact-htm.js';
import {dateLabel,calendar} from '../sim/clock.js';
import {opponentId,previewLineups} from '../sim/competitions.js';
import {lineupStrength,matchOutlook} from '../sim/matchOutlook.js';
import {equipSubOf} from '../sim/equipPlans.js';
import {menuForDay,planForDay,sessions,sessionLabel} from '../sim/training.js';
import {nextOfficial,ownFixtures,shortComp,firstTeamCondition,teamFatigueImpact,schoolDisplayName} from '../sim/coach.js';
import {actionUsed} from '../sim/recruiting.js';
import {effectArrow} from './playerMood.js';
import {Portrait} from './portrait.js';
import {CampCallout} from './campCallout.js';
import {LineIcon} from './lineIcon.js';

import {successTargets} from './seasonReview.js';
import {sponsorOf} from '../sim/sponsor.js';
const newsTitles={sponsor:'スポンサーの打診',vendor:'業者の売り込み',yearEvent:'次の代づくり・年度のしめくくり',growth:'週次の練習・成長報告',monthly:'月次の活動報告',retirement:'3年生の引退',generation:'卒業・新入生の入部',recruiting:'視察・勧誘の開始',injury:'怪我・復帰',camp:'合宿の報告',birthday:'選手の誕生日',alumni:'卒業生のキャリア',league:'県リーグの昇降格',suspension:'出場停止',compEnd:'大会の優勝・準優勝'};

// ---- 高校ホーム（B112-a）: 疲労は1か所・1語、7日は1行の帯、下馬評は1行。説明は「？」へ。作りはサクセス「今週」（ゲージ・？・▼続き）にそろえる ----
const FATIGUE_WORDS=[[70,'疲労大'],[50,'疲れ気味'],[25,'やや疲れ'],[0,'余裕']];
export const fatigueWord=n=>FATIGUE_WORDS.find(([min])=>n>=min)[1];
const MENU_SHORT={basic:'基礎',pass:'パス',shoot:'シュート',defense:'守備',physical:'フィジカル',running:'走り込み',setplay:'セット',tactics:'戦術',scrimmage:'紅白',camp:'合宿',rest:'休養',manager:'おすすめ',match:'試合'};
const LEVEL={light:1,normal:2,hard:3},LEVEL_NAME={light:'軽め',normal:'通常',hard:'強め'};
const WEEKDAY='日月火水木金土';
const menuWord=e=>MENU_SHORT[e.menu]||sessionLabel(e);
// 「？」: 押すと説明が出る（押し直すと閉じる）。位置はカードの右上で、行を増やさない
function Q({title,children}) {
  return html`<details class="home-q"><summary aria-label=${`${title}の説明`}><span aria-hidden="true">？</span></summary><div class="home-q-body">${children}</div></details>`;
}
function Gauge({label,value,marks,word}) {
  return html`<div class="home-meter"><strong class="home-word home-big">${word}</strong>
    <i role="meter" aria-label=${label} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${value} aria-valuetext=${word}><b style=${{width:`${Math.max(4,Math.min(100,value))}%`}}></b>${marks.map(m=>html`<em style=${{left:`${m}%`}}></em>`)}</i></div>`;
}
function outlookOf(state,fixture) {
  const lineups=previewLineups(state,fixture);
  if(!lineups)return null;
  const own=lineupStrength(lineups.own,lineups.positions),other=lineupStrength(lineups.other,lineups.otherPositions);
  const {score,outcome}=matchOutlook(own,other),d=score[0]-score[1];
  return {own,other,ratio:own+other>0?100*own/(own+other):50,score,pct:outcome.map(p=>Math.round(p*100)),mark:d>0?'▲':d<0?'▼':'●',word:d>0?'有利':d<0?'不利':'互角'};
}
function DayChip({state,i,day,fixtures}) {
  const d=day+i,c=calendar(d),m=fixtures.find(x=>x.day===d),official=!!(m&&state.comps[m.comp]?.profile),plan=menuForDay(state,d);
  const name=i===0?'今日':WEEKDAY[c.weekday],cls=`home-day${i===0?' today':''}${official?' official':''}`;
  if(m)return html`<li class=${cls} aria-label=${`${name} ${shortComp(state.comps[m.comp])}`}><strong>${name}</strong><span class="home-word">${official?html`<${LineIcon} name="cups"/>`:null}${shortComp(state.comps[m.comp])}</span></li>`;
  if(plan.winterBreak||plan.camp){
    const label=plan.winterBreak?'休み':'合宿';
    return html`<li class=${cls} aria-label=${`${name} ${label}`}><strong>${name}</strong><span class="home-word"><${LineIcon} name=${plan.winterBreak?'rest':'camp'}/>${label}</span></li>`;
  }
  const [a,b]=sessions(plan),words=a.menu===b.menu?[menuWord(a)]:[menuWord(a),menuWord(b)];
  const work=[a,b].filter(e=>e.menu!=='rest'&&LEVEL[e.intensity]),lv=work.length?Math.max(...work.map(e=>LEVEL[e.intensity])):0;
  const label=a.menu===b.menu?`${name} ${menuWord(a)}`:`${name} 午前${menuWord(a)} 午後${menuWord(b)}`;
  return html`<li class=${cls} aria-label=${lv?`${label} 強度${LEVEL_NAME[work.find(e=>LEVEL[e.intensity]===lv).intensity]}`:label}><strong>${name}</strong>
    ${words.map(w=>html`<span class="home-word">${w==='休養'?html`<${LineIcon} name="rest"/>`:null}${w}</span>`)}
    <span class="home-lv" aria-hidden="true">${[1,2,3].map(n=>html`<i class=${n<=lv?'on':''}></i>`)}</span></li>`;
}
// ---- B112-b: 今日やること（見出しの右に1行）・次の目標・年度の帯・今日の一人 ----
const goalWord=t=>t.kind==='rank'?`${t.value}位以内`:t.kind==='reach'?`ベスト${t.value}`:`${t.value}勝`;
const GOAL_MARK={achieved:'✓',missed:'×',onTrack:'↗',pending:'○'},GOAL_NAME={achieved:'達成',missed:'未達',onTrack:'順調',pending:'これから',void:'対象外'};
// 目標の進み具合（0〜1）。sim/yearGoals.js の judgeTarget の値だけを読む。判定の式は持たない
function goalRows(state,goal) {
  return (goal.targets||[]).map(t=>{
    const c=state.comps[t.comp],r=judgeTarget(state,t),done=r.status==='achieved'||r.status==='missed';
    let frac=r.status==='achieved'?1:0;
    if(c&&!done){
      if(t.kind==='rank'&&r.value>0){const n=c.table.length;frac=n>t.value?Math.max(0,Math.min(1,(n+1-r.value)/(n+1-t.value))):0;}
      else if(t.kind==='reach'){const need=c.plan.days.length-Math.log2(t.value)+1;frac=need>0?Math.max(0,Math.min(1,r.value/need)):0;}
      else if(t.kind!=='rank')frac=Math.max(0,Math.min(1,r.value/t.value));
    }
    return {key:`${t.comp}:${t.kind}`,name:shortComp(c),word:goalWord(t),status:r.status,frac,text:r.text,done};
  }).sort((a,b)=>a.done-b.done);
}
function GoalCard({state,onNavigate,promptOpen}) {
  const g=state.club.coach?.goal,thisYear=g&&g.year===calendar(state.clock.day).season&&g.targets?.length,rows=thisYear?goalRows(state,g).slice(0,2):[];
  return html`<section class="home-card home-goal" aria-label="次の目標"><header><span class="home-eyebrow"><${LineIcon} name="target"/>次の目標</span></header>
    ${rows.length?html`<ul class="home-goal-rows">${rows.map(r=>html`<li key=${r.key} aria-label=${`${r.name} ${r.word} ${GOAL_NAME[r.status]||''}`}><span class="home-goal-name">${r.name}</span><b class="home-word">${r.word}</b>
      <i role="meter" aria-label=${`${r.name}の進み`} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(r.frac*100)}><b style=${{width:`${Math.max(4,r.frac*100)}%`}}></b></i><span class=${`home-goal-mark ${r.status}`} aria-hidden="true">${GOAL_MARK[r.status]||'○'}</span></li>`)}</ul>`
      :html`<p class="home-big home-unset">未設定</p>${promptOpen?null:html`<button class="home-act home-small" onClick=${()=>onNavigate('部')}><${LineIcon} name="target"/>決める</button>`}`}
    <${Q} title="次の目標"><p>今年度の目標です。✓ 達成 ／ × 未達 ／ ↗ 順調 ／ ○ これから。バーは目標までの進み具合です。</p>${rows.length?rows.map(r=>html`<p>${r.name} ${r.text}</p>`):html`<p>目標は任意です。部 → 目標で決められます。</p>`}<//></section>`;
}
// 一年のサイクル: 4つの区間（いまの区間は月の進みで塗る）と、次の予定を1件
const shortEvent=l=>l.replace(/（.*?）/g,'');
function YearCycle({state}) {
  const {quarter,events}=yearCycle(state),c=calendar(state.clock.day),qi=QUARTERS.indexOf(quarter),step=Math.max(0,quarter.months.indexOf(c.month))+1,ev=nextEvents(state,40).find(e=>e.id!=='match'),evDate=ev?dateLabel(ev.day).slice(5):'';
  return html`<section class="home-card home-year" aria-label="一年のサイクル"><ol class="home-quarters">${QUARTERS.map((q,i)=>html`<li key=${i} class=${i===qi?'now':i<qi?'past':''} aria-current=${i===qi?'true':null} style=${i===qi?{'--p':`${step*33.3}%`}:null}><span>${q.name.replace('月','')}</span></li>`)}</ol>
    ${ev?html`<p class="home-next-ev"><${LineIcon} name="week"/><time>${evDate}</time><span>${shortEvent(ev.label)}</span></p>`:null}
    <${Q} title="一年のサイクル"><p>${quarter.name}：${quarter.theme}</p>${events.map(e=>html`<p><time>${e.date.slice(5)}</time> ${e.label}</p>`)}<//></section>`;
}
// 今日の一人: 相談が届いていればその人、なければ練習の覗き見の二人。顔＋名前＋ひと言＋ボタン
function OnePlayer({state,talk}) {
  const peek=useMemo(()=>peekView(state),[state]),talks=useMemo(()=>openTalks(state),[state]),showPeek=peek&&!talk.seen.includes(peek.key);
  if(talks.length){
    const n=talks[0],p=state.persons[n.params.player];
    return html`<section class="home-card home-one" aria-label="今日の一人"><${Portrait} player=${p} size=${36}/><span class="home-one-main"><b class="home-name" title=${p.name.join('')}>${p.name.join('')}</b><span class="home-word"><${LineIcon} name="talk"/>${TOPIC_LABELS[n.params.topic]}${talks.length>1?` ほか${talks.length-1}`:''}</span></span>
      <button class="home-act" disabled=${talk.busy} onClick=${()=>talk.onOpen(n.id)}>聞く</button></section>`;
  }
  if(!showPeek)return null;
  const [a,b]=peek.lines;
  return html`<section class="home-card home-one" aria-label="今日の一人"><span class="home-faces"><${Portrait} player=${a.who} size=${32}/><${Portrait} player=${b.who} size=${32}/></span><span class="home-one-main"><b class="home-name" title=${peek.names.join('・')}>${peek.names.join('・')}</b><span class="home-say" title=${a.text}>「${a.text}」</span></span>
    ${peek.canJoin?html`<button class="home-act" disabled=${talk.busy} onClick=${()=>talk.onJoin(peek)}>間に入る</button>`:null}<button class="home-act" disabled=${talk.busy} onClick=${()=>talk.onSeen(peek.key)}>見守る</button></section>`;
}
// 下に続きがあるときだけ「▼ 続き」を出す（サクセスと同じ。押すと送る）
function ScrollBody({children,dep}) {
  const ref=useRef(null),[more,setMore]=useState(false);
  const check=()=>{const el=ref.current;if(el)setMore(el.scrollHeight-el.scrollTop-el.clientHeight>8);};
  useEffect(()=>{check();const t=setTimeout(check,60);window.addEventListener('resize',check);return()=>{clearTimeout(t);window.removeEventListener('resize',check);};},[dep]);
  return html`<div class="home-scroll-wrap"><div class="screen-body" ref=${ref} onScroll=${check} onClickCapture=${()=>setTimeout(check,60)}>${children}</div>
    ${more?html`<button type="button" class="home-more" onClick=${()=>ref.current.scrollBy({top:ref.current.clientHeight*.8,behavior:'smooth'})}>▼ 続き</button>`:null}</div>`;
}
export function Dashboard({state,onNavigate,onNews,talk}) {
  const [tab,setTab]=useState('今後7日');
  const day=state.clock.day,next=nextOfficial(state),fixtures=ownFixtures(state),condition=firstTeamCondition(state),impact=teamFatigueImpact(state);
  const news=state.inbox.filter(e=>newsTitles[e.kind]).slice().sort((a,b)=>b.day-a.day||b.id.localeCompare(a.id));

  const hasAdvice=Array.from({length:7},(_,i)=>sessions(planForDay(state,day+i)).some(e=>e.menu==='manager')).some(Boolean);
  const practice=fixtures.filter(m=>!m.res&&state.comps[m.comp]?.code==='friendly').sort((a,b)=>a.day-b.day)[0];
  const setupPrompt=!state.archive.records[`setup:${calendar(day).season}`];
  const opp=next?schoolDisplayName(state,opponentId(state,next)):'',nextDate=next?`${calendar(next.day).month}/${calendar(next.day).date}（${WEEKDAY[calendar(next.day).weekday]}）`:'',outlook=next?outlookOf(state,next):null;
  const goalPrompt=goalPromptNeeded(state), achieved=!goalPrompt&&newlyAchieved(state).length>0;
  const todo=[setupPrompt?{key:'setup',icon:'team',word:'戦術を保存',tip:'新年度の基本戦術とスタメンを見直して保存しましょう',to:'戦術'}:null,
    goalPrompt?{key:'goal',icon:'target',word:'目標を決める',tip:'今年度の目標を決められます（任意）',to:'部'}:achieved?{key:'done',icon:'cups',word:'目標を達成',tip:'追加の目標を達成しました。部で確認できます',to:'部'}:null].filter(Boolean);
  return html`<main class="coach-screen home-screen"><header class="screen-tabs"><div class="match-tabs">${['今後7日','ニュース'].map(t=>html`<button aria-pressed=${tab===t} onClick=${()=>setTab(t)}><${LineIcon} name=${t==='今後7日'?'week':'report'}/> ${t}</button>`)}</div><h1 class="home-school-name">${schoolDisplayName(state,state.ownSchool)}</h1>
    ${todo.length?html`<div class="home-todo" role="group" aria-label="今日やること"><span class="home-todo-label"><${LineIcon} name="todo"/>今日</span>${todo.map(t=>html`<button key=${t.key} class="home-chip" title=${t.tip} aria-label=${t.tip} onClick=${()=>onNavigate(t.to)}><${LineIcon} name=${t.icon}/>${t.word}</button>`)}</div>`:null}</header><${ScrollBody} dep=${tab}>
    ${tab==='今後7日'?html`<div class="home-week">
      <div class="home-top">
        <section class="home-card home-next" aria-label="次の公式戦">${next?html`<header><span class="home-eyebrow"><${LineIcon} name="cups"/>次の公式戦</span><b class="home-days">あと${Math.max(0,next.day-day)}日</b></header>
          <h2 class="home-opp" title=${opp}>${opp}</h2><p class="home-when">${nextDate} · ${shortComp(state.comps[next.comp])}</p>
          ${outlook?html`<div class="home-ratio" role="img" aria-label=${`スタメン能力の構成比 自校${Math.round(outlook.ratio)}、相手${100-Math.round(outlook.ratio)}`}><span style=${{width:outlook.ratio+'%'}}></span><i></i></div>
            <p class="home-outlook"><b>下馬評</b> <span class="home-word">${outlook.mark} ${outlook.word}</span> <span class="home-word">${outlook.score.join('–')}</span></p>
            <${Q} title="下馬評"><p>スタメン11人の力を比べた見込みです（自校 ${outlook.own.toFixed(1)} ／ 相手 ${outlook.other.toFixed(1)}）。</p><p>勝ち ${outlook.pct[0]}% ／ 分け ${outlook.pct[1]}% ／ 負け ${outlook.pct[2]}%（PK戦を除く）</p><p>バーは左（緑）が自校、右が相手の力の割合です。各ポジションの主要能力を11人で平均（20段階）。相手は想定メンバーです。</p><//>`
            :html`<p class="home-outlook"><b>下馬評</b> <span class="home-word">スタメン未確定</span></p>`}`
          :html`<header><span class="home-eyebrow"><${LineIcon} name="cups"/>次の公式戦</span></header><p class="home-opp">未定</p>`}
          ${practice?html`<p class="home-practice">練習試合 ${calendar(practice.day).month}/${calendar(practice.day).date} ${schoolDisplayName(state,opponentId(state,practice))}</p>`:null}</section>
        <section class="home-card home-body-state" aria-label="体の状態"><header><span class="home-eyebrow"><${LineIcon} name="pulse"/>体の状態</span></header>
          <${Gauge} label="スタメンの疲労" value=${condition.fatigue} marks=${[25,50,70]} word=${fatigueWord(condition.fatigue)}/>
          <${Q} title="疲労"><p>スタメン11人の疲労の平均です${condition.tired?`（疲れ気味以上 ${condition.tired}人）`:''}。目盛りは やや疲れ・疲れ気味・疲労大 の境目です。</p><p>部全体では 発揮能力 ${effectArrow(1-impact.abilityLoss/100)} ・ 練習効率 ${effectArrow(1-impact.trainingLoss/100)} に影響します（→ は普段どおり）。</p><//></section>
 
        <${GoalCard} state=${state} onNavigate=${onNavigate} promptOpen=${goalPrompt}/>
      </div>
      <section class="home-card home-band" aria-label="今後7日">
        <ol class="home-days-strip">${Array.from({length:7},(_,i)=>html`<${DayChip} key=${i} state=${state} i=${i} day=${day} fixtures=${fixtures}/>`)}</ol>
        <button class="home-act home-train" onClick=${()=>onNavigate('練習')}><${LineIcon} name="train"/>練習を変更</button>
        <button class="home-act home-action" onClick=${()=>onNavigate('行動')}>行動 ${actionUsed(state)?'使用済み':'残り1回'}</button>
        <${Q} title="7日の予定"><p>1日1枠。上が午前・下が午後（同じときは1つ）。線の数が強度です（1=軽め・2=通常・3=強め）。</p>${hasAdvice?html`<p>おすすめの予定は現在の状態による見込みです。当日の疲労に合わせて調整します。</p>`:null}<//></section>

      ${talk?html`<${OnePlayer} state=${state} talk=${talk}/>`:null}
      <${YearCycle} state=${state}/>
      <div class="home-week-notes"><${CampCallout} state=${state} onNavigate=${onNavigate}/>
        ${sponsorOf(state)?.status==='offer'?html`<small class="equip-home-note">スポンサーの打診が届いています（部 → 運営）。</small>`:null}
        ${equipSubOf(state).stopped?html`<small class="equip-home-note">用具の月額が払えず、今月は効果が止まっています（部 → 運営）。</small>`:null}
      </div></div>`:tab==='ニュース'?html`<div class="news-pages">${news.map(n=>{
        const player=n.kind==='birthday'?state.persons[n.params.players[0]]:n.kind==='injury'?state.persons[n.params.id]:null;
        return html`<button onClick=${()=>onNews(n.id)}><time>${dateLabel(n.day).slice(5)}</time><strong class="news-person">${player?html`<${Portrait} player=${player} size=${28}/><span><${PlayerLabel} player=${player} grade=${true}/> · ${newsTitles[n.kind]}</span>`:html`<${LineIcon} name="report"/> ${newsTitles[n.kind]}`}${successTargets(state,n).length?html` <b class="success-mark">サクセス対象</b>`:null}</strong><span>${n.done?'確認済み':n.need?'要確認':''} →</span></button>`;
      })}${!news.length?html`<p>ニュースはまだありません。</p>`:null}</div>`:null}  <//></main>`;
}
