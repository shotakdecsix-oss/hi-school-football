import {retirementDay,newTeamGoalOf,newTeamOptions,homeGoalTargets} from '../sim/newTeamGoal.js';
import {goalPromptNeeded,newlyAchieved,judgeTarget,judgeExtra} from '../sim/yearGoals.js';
import {PlayerLabel} from './playerLabel.js';
import {html,useState,useEffect,useRef} from './vendor/preact-htm.js';
import {dateLabel,calendar,dayFromDate} from '../sim/clock.js';
import {opponentId,previewLineups} from '../sim/competitions.js';
import {lineupStrength,matchOutlook} from '../sim/matchOutlook.js';
import {equipSubOf} from '../sim/equipPlans.js';
import {menuForDay,planForDay,sessions,sessionLabel} from '../sim/training.js';
import {seasonWindow,canChooseSeasonFocus} from '../sim/trainingSeason.js';
import {nextOfficial,ownFixtures,shortComp,firstTeamCondition,teamFatigueImpact,schoolDisplayName} from '../sim/coach.js';
import {actionUsed} from '../sim/recruiting.js';
import {effectArrow} from './playerMood.js';
import {Portrait} from './portrait.js';
import {CampCallout} from './campCallout.js';
import {TalkHomeCard} from './talk.js';
import {homeInterrupts} from '../sim/interrupts.js';
import {openTalks} from '../sim/talkView.js';
import {openBigEvents} from '../sim/bigEvent.js';
import {openVisits} from '../sim/alumniVisit.js';
import {arcEnding,openArcScenes} from '../sim/arcView.js';
import {YearCycle} from './yearCycle.js';
import {AutumnCard} from './autumn.js';
import {LineIcon} from './lineIcon.js';
import {stairsOf} from '../sim/honors.js';

import {successTargets} from './seasonReview.js';
import {sponsorOf} from '../sim/sponsor.js';
import {schoolKit,dist} from '../data/kits.js';
import {StrengthRatio,shareRatio} from './strengthRatio.js';
import {baseSetup} from '../sim/friendly.js';
import {TrainingScene} from './trainingScene.js';
import {FatigueTop,RecentResults,LeagueStanding} from './homePanels.js';
import { HeadRow } from './bars.js';
import {HomeGuide} from './guide.js';
const newsTitles={sponsor:'スポンサーの打診',vendor:'業者の売り込み',yearEvent:'次の代づくり・年度のしめくくり',growth:'週次の練習・成長報告',monthly:'月次の活動報告',retirement:'3年生の引退',generation:'卒業・新入生の入部',recruiting:'視察・勧誘の開始',injury:'怪我・復帰',camp:'合宿の報告',trainingSeason:'鍛錬期の成長報告',birthday:'選手の誕生日',alumni:'卒業生のキャリア',league:'県リーグの昇降格',suspension:'出場停止',compEnd:'大会の優勝・準優勝',cupSeed:'次の大会のシード',arc:'続きもの 結末'};

// ---- 高校ホーム（B112-a）: 疲労は1か所・1語、7日は1行の帯、下馬評は1行。説明は「？」へ。作りはサクセス「今週」（ゲージ・？・▼続き）にそろえる ----
const FATIGUE_WORDS=[[70,'疲労大'],[50,'疲れ気味'],[25,'やや疲れ'],[0,'余裕']];
export const fatigueWord=n=>FATIGUE_WORDS.find(([min])=>n>=min)[1];
const MENU_SHORT={basic:'基礎',pass:'パス',shoot:'シュート',defense:'守備',physical:'フィジカル',running:'走り込み',setplay:'セット',tactics:'戦術',scrimmage:'紅白',camp:'合宿',rest:'休養',manager:'おすすめ',match:'試合'};
const MENU_ICON={basic:'target',pass:'transfer',shoot:'ball',defense:'team',physical:'body',running:'speed',setplay:'flag',tactics:'table',scrimmage:'ball',camp:'camp',rest:'rest',manager:'mind',match:'cups'};
const GUIDE_TEXT={
  '戦術を保存':'戦術とスタメンを確認して、今季の設定を保存します。',
  '目標を決める':'部の目標から、今年度の目標を選べます。',
  '目標を確認':'達成した目標を部の画面で確認できます。',
  '引き継ぎ':'次の主将と特別な背番号の引き継ぎを確認します。',
  '部員の話':'届いている部員の話や誕生日を確認します。',
  '兆し':'部員に変化の兆しがあります。関わり方を選びます。',
};
const LEVEL={light:1,normal:2,hard:3},LEVEL_NAME={light:'軽め',normal:'通常',hard:'強め'};
const WEEKDAY='日月火水木金土';
const menuWord=e=>MENU_SHORT[e.menu]||sessionLabel(e);
// 「？」: 押すと説明が出る（押し直すと閉じる）。位置はカードの右上で、行を増やさない
export function Q({title,children}) {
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
  return {own,other,ratio:shareRatio(own,other),score,pct:outcome.map(p=>Math.round(p*100)),mark:d>0?'▲':d<0?'▼':'●',word:d>0?'有利':d<0?'不利':'互角'};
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
    <${LineIcon} name=${MENU_ICON[a.menu]||'train'}/>
    ${words.map(w=>html`<span class="home-word">${w}</span>`)}
    <span class="home-lv" aria-hidden="true">${[1,2,3].map(n=>html`<i class=${n<=lv?'on':''}></i>`)}</span></li>`;
}
// 下に続きがあるときだけ「▼ 続き」を出す（サクセスと同じ。押すと送る）
function ScrollBody({children,dep}) {
  const ref=useRef(null),[more,setMore]=useState(false);
  const check=()=>{const el=ref.current;if(el)setMore(el.scrollHeight-el.scrollTop-el.clientHeight>8);};
  useEffect(()=>{check();const t=setTimeout(check,60);window.addEventListener('resize',check);return()=>{clearTimeout(t);window.removeEventListener('resize',check);};},[dep]);
  return html`<div class="home-scroll-wrap"><div class="screen-body" ref=${ref} onScroll=${check} onClickCapture=${()=>setTimeout(check,60)}>${children}</div>
    ${more?html`<button type="button" class="home-more" onClick=${()=>ref.current.scrollBy({top:ref.current.clientHeight*.8,behavior:'smooth'})}>▼ 続き</button>`:null}</div>`;
}
// 「今日やること」: 戦術の保存・目標の促しを先頭の1行に集める（ボタンは44px、絵＋短い語）
function TodayRow({todo,onNavigate,onNews}) {
  const [selected,setSelected]=useState(null),dialog=useRef(null);
  useEffect(()=>{if(selected&&!dialog.current.open)dialog.current.showModal();},[selected]);
  function proceed(){
    const item=selected;dialog.current.close();setSelected(null);
    if(item?.act)item.act();else if(item?.to)onNavigate(item.to);
  }
  return html`<section class="home-today" aria-label="今日やること"><span class="home-eyebrow"><${LineIcon} name="check"/>今日やること</span>
    <div class="home-todo">${todo.length?todo.map(t=>html`<button class="home-chip" aria-haspopup="dialog" onClick=${()=>setSelected(t)}><${LineIcon} name=${t.icon}/>${t.word}${t.badge?html`<b class="talk-unread">${t.badge}</b>`:null}</button>`):html`<span class="home-chip done" role="status"><i aria-hidden="true">✓</i>急ぎはなし</span>`}</div>
    <button class="home-news-button" onClick=${onNews}><${LineIcon} name="report"/>ニュース</button>
    <dialog ref=${dialog} class="home-guide" aria-label="今日やることの案内" onClose=${()=>setSelected(null)}>
      ${selected?html`<h2><${LineIcon} name=${selected.icon}/> ${selected.word}</h2><p>${GUIDE_TEXT[selected.word]}</p>
        <div><button onClick=${()=>dialog.current.close()}>戻る</button><button class="home-guide-go" onClick=${proceed}>${selected.act?'確認する':`${selected.to}へ`} →</button></div>`:null}
    </dialog></section>`;
}
// 「次の目標」: 今年度の目標を印と短い語で。詳しい判定は「？」へ（sim/yearGoals.js は読むだけ）
const GOAL_MARK={achieved:['✓','達成'],onTrack:['▲','順調'],pending:['●','これから'],missed:['×','届かず'],void:['－','対象外']};
const targetWord=(state,t)=>`${shortComp(state.comps[t.comp])} ${t.kind==='rank'?`${t.value}位`:t.kind==='reach'?`ベスト${t.value}`:`${t.value}勝`}`;
// 長い階段（県リーグ昇格→…→全国制覇）。今の段を1行で。✓達成 ●今の段 ・まだ。説明は目標の「？」へ
const STAIR_NOTE='長い階段：県リーグ昇格→県8強→県4強→全国→全国8強→全国制覇。一度でも届けば✓で、消えません（総体・選手権のどちらでも数えます）。';
function StairsLine({state}) {
  const st=stairsOf(state),cur=st.current;
  return html`<p class="home-stairs" aria-label=${`長い階段 ${cur?`次は${st.currentLabel}`:'すべて達成'} ${st.doneCount}／${st.steps.length}`}><${LineIcon} name="stairs"/><b>${cur?st.currentLabel:'全段達成'}</b>
    <span class="home-stair-pips" aria-hidden="true">${st.steps.map(x=>html`<i key=${x.id} class=${x.done?'done':x.id===cur?'cur':''}>${x.done?'✓':x.id===cur?'●':'・'}</i>`)}</span></p>`;
}
function GoalCard({state,onNavigate}) {
  const g=state.club.coach?.goal,season=calendar(state.clock.day).season,retired=retirementDay(state)!==null;
  const team=newTeamGoalOf(state),pick=retired&&!team&&newTeamOptions(state).length>0,title=team||pick?'新チームの目標':'部目標';
  const list=homeGoalTargets(state),has=list.length&&!pick;
  if(!has)return html`<section class="home-card home-goal" aria-label=${title}><header><span class="home-eyebrow"><${LineIcon} name="target"/>${title}</span></header>
    <p class="home-none">未設定（任意）</p>${retired&&!pick?null:html`<button class="home-goal-button" onClick=${()=>onNavigate('部')}>目標を決める</button>`}${(()=>{const xs=g&&g.year===season?g.extras||[]:[],d=xs.filter(x=>judgeExtra(state,x).status==='achieved').length;return xs.length?html`<p class="home-extra" aria-label=${`物語の目標 ${d}／${xs.length}`}><${LineIcon} name="talk"/>物語 ${d}/${xs.length}</p>`:null;})()}<${Q} title="目標"><p>${pick?'引退後の最初の公式戦の結果が出るまで、部の画面で新チームの目標を1つ選べます。決めなくても進められます。':retired?'今年度の目標を選ぶ期間は終わりました。':'今年度の目標は4〜6月に部の画面で決められます。決めなくても進められます。'}</p><${StairsLine} state=${state}/><p>${STAIR_NOTE}</p><//></section>`;
  const rows=list.map(t=>({t,r:judgeTarget(state,t)})).sort((a,b)=>!!b.t.newTeam-!!a.t.newTeam||(a.r.status==='achieved')-(b.r.status==='achieved')).slice(0,2);
  const ex=(g.extras||[]).map(x=>judgeExtra(state,x).status),exDone=ex.filter(x=>x==='achieved').length;
  return html`<section class="home-card home-goal" aria-label=${title}><header><span class="home-eyebrow"><${LineIcon} name="target"/>${title}</span></header>
    <ul class="home-goals">${rows.map(({t,r})=>html`<li class=${`goal-${r.status}`} aria-label=${`${targetWord(state,t)} ${(GOAL_MARK[r.status]||GOAL_MARK.pending)[1]}`}><i aria-hidden="true">${(GOAL_MARK[r.status]||GOAL_MARK.pending)[0]}</i><span class="home-word">${t.newTeam?'新・':''}${targetWord(state,t)}${t.newTeam&&r.status==='missed'?' 届かず':''}</span></li>`)}</ul>
    ${ex.length?html`<p class="home-extra" aria-label=${`物語の目標 ${exDone}／${ex.length}`}><${LineIcon} name="talk"/>物語 ${exDone}/${ex.length}</p>`:null}
    <${Q} title="目標"><p>${g.year}年度の目標です。✓達成 ▲順調 ●これから ×届かず。</p>${list.map(t=>html`<p>${t.newTeam?'新チーム ':''}${targetWord(state,t)}: ${judgeTarget(state,t).text}</p>`)}<p>詳しくは 部 → 目標。</p><${StairsLine} state=${state}/><p>${STAIR_NOTE}</p><//>
    <button class="home-link" onClick=${()=>onNavigate('部')}>部で見る</button></section>`;
}
// head があるとき（横向きの高校ホーム）は、上の帯と「今日やること」を1段にして自分で描く。head={info,tools}
export function Dashboard({state,onNavigate,onNews,talk,head,guide=false}) {
  const [tab,setTab]=useState('今後7日');
  const day=state.clock.day,next=nextOfficial(state),fixtures=ownFixtures(state),condition=firstTeamCondition(state),impact=teamFatigueImpact(state);
  const news=state.inbox.filter(e=>newsTitles[e.kind]&&(e.kind!=='arc'||arcEnding(state,e))).slice().sort((a,b)=>b.day-a.day||b.id.localeCompare(a.id));

  const hasAdvice=Array.from({length:7},(_,i)=>sessions(planForDay(state,day+i)).some(e=>e.menu==='manager')).some(Boolean);
  const practice=fixtures.filter(m=>!m.res&&state.comps[m.comp]?.code==='friendly').sort((a,b)=>a.day-b.day)[0];
  const setupPrompt=!state.archive.records[`setup:${calendar(day).season}`];
  const opp=next?schoolDisplayName(state,opponentId(state,next)):'',nextDate=next?`${calendar(next.day).month}/${calendar(next.day).date}（${WEEKDAY[calendar(next.day).weekday]}）`:'',outlook=next?outlookOf(state,next):null;
  const ownSchool=state.schools[state.ownSchool],otherId=next?opponentId(state,next):null,otherSchool=state.schools[otherId];
  const ownKit=schoolKit(ownSchool,state.ownSchool),otherKit=otherSchool?schoolKit(otherSchool,otherId):null;
  const awayColor=otherKit&&dist(ownKit.main,otherKit.main)<175?otherKit.alt:otherKit?.main;
  const todayPlan=menuForDay(state,day),scenePlayers=baseSetup(state).selection.slice(0,6).map(id=>state.persons[id]).filter(Boolean);
  const goalPrompt=goalPromptNeeded(state), achieved=!goalPrompt&&newlyAchieved(state).length>0;
  const todo=[setupPrompt?{to:'戦術',icon:'team',word:'戦術を保存',kind:'setup',key:`setup:${calendar(day).season}`}:null,goalPrompt?{to:'部',icon:'target',word:'目標を決める',kind:'goal',key:`goal:${calendar(day).season}`}:achieved?{to:'部',icon:'target',word:'目標を確認',kind:'achieved',key:`achieved:${newlyAchieved(state).map(x=>x.id).join()}`}:null].filter(Boolean);
  const season=seasonWindow(day),seasonRecord=season&&state.club.training.seasonFocus?.[`${calendar(day).season}:${season}`];
  if(season&&!seasonRecord&&canChooseSeasonFocus(state))todo.unshift({to:'練習',icon:'target',word:'鍛錬の重点',kind:'trainingSeason',key:`trainingSeason:${calendar(day).season}:${season}`});
  // B115: 大事でない会話と誕生日はポップアップにせず、ここ（と「今日の一人」）に未読の数で出す。
  const home=talk?homeInterrupts(state,openTalks):null;
  if(talk?.succession)todo.unshift({icon:'band',word:'引き継ぎ',act:talk.onSuccession,kind:'succession',key:`succession:${calendar(day).season}`}); // B100 段3: 次期主将・先輩の特別な番号が未決定
  const arcOpen=talk?openArcScenes(state):[]; // B79-A4 続きもの（届いた話。ポップアップを「あとで」にしたものを含む）
  if(home?.unread||arcOpen.length)todo.push({icon:'talk',word:'部員の話',kind:home.talks.length||arcOpen.length?'talk':'birthday',key:home.talks.length?`talk:${home.talks[0].id}`:arcOpen.length?`talk:${arcOpen[0].id}`:`birthday:${home.birthdays[0].notice}`,badge:(home?.unread??0)+arcOpen.length,act:()=>home.talks.length?talk.onOpen(home.talks[0].id):arcOpen.length?talk.onArc?.(arcOpen[0].id):talk.onBirthday?.(home.birthdays[0].notice,home.birthdays[0].player)});
  const big=talk?openBigEvents(state)[0]:null;
  if(big)todo.unshift({icon:'trait',word:'兆し',kind:'big',key:`big:${big.id}`,act:()=>talk.onBig(big.id)});
  const visit=talk?openVisits(state)[0]:null;
  if(visit)todo.unshift({icon:'talk',word:'卒業生',kind:'visit',key:`visit:${visit.id}`,act:()=>talk.onVisit(visit.id)});
  const todayRow=html`<${TodayRow} todo=${todo} onNavigate=${onNavigate} onNews=${()=>setTab('ニュース')}/>`;
  return html`<main class="coach-screen home-screen" aria-label="高校ホーム">${head?html`<${HeadRow} class="home-head" right=${head.right} main=${head.main}>${head.info}${todayRow}</${HeadRow}>`:null}<${ScrollBody} dep=${tab}>
    ${guide?html`<${HomeGuide} state=${state} todo=${todo} onNavigate=${onNavigate}/>`:null}
    ${tab==='今後7日'?html`<div class="home-week">
      ${day===dayFromDate(2026,4,1)?html`<p class="home-first" role="note"><b>次にすること</b>${setupPrompt?'「戦術を保存」して、':''}右上の「${next&&next.day===day?'公式戦へ':'1日進める'}」を押そう</p>`:null}
      ${head?null:todayRow}
      <${AutumnCard} state=${state}/>
      <div class="home-top">
        <section class="home-card home-next" aria-label="次の公式戦">${next?html`<header><span class="home-eyebrow"><${LineIcon} name="cups"/>次の公式戦</span><b class="home-days">あと${Math.max(0,next.day-day)}日</b></header>
          <h2 class="home-opp" title=${opp}>${opp}</h2><p class="home-when">${nextDate} · ${shortComp(state.comps[next.comp])}</p>
          ${outlook?html`<div class="home-outlook-line"><b>下馬評</b><span class="home-word">${outlook.mark} ${outlook.word} ${outlook.score.join('–')}</span></div>
            <${StrengthRatio} ratio=${outlook.ratio} label=${`${ownSchool.name} ${Math.round(outlook.ratio)}、${otherSchool.name} ${100-Math.round(outlook.ratio)}`} leftText="自校" rightText="相手" leftTitle=${ownSchool.name} rightTitle=${otherSchool.name} leftColor=${ownKit.main} rightColor=${awayColor}/>
            <${Q} title="下馬評"><p>スタメン11人の力を比べた見込みです（自校 ${outlook.own.toFixed(1)} ／ 相手 ${outlook.other.toFixed(1)}）。</p><p>勝ち ${outlook.pct[0]}% ／ 分け ${outlook.pct[1]}% ／ 負け ${outlook.pct[2]}%（PK戦を除く）</p><p>バーは自校と相手の力の割合です。各ポジションの主要能力を11人で平均（20段階）。相手は想定メンバーです。</p><//>`
            :html`<p class="home-outlook"><b>下馬評</b> <span class="home-word">スタメン未確定</span></p>`}`
          :html`<header><span class="home-eyebrow"><${LineIcon} name="cups"/>次の公式戦</span></header><p class="home-opp">未定</p>`}</section>
        <${YearCycle} state=${state}/><${GoalCard} state=${state} onNavigate=${onNavigate}/>
      </div>
      <div class="home-bottom">
      <section class="home-card home-band" aria-label="練習予定">
        <div class="home-band-plan"><header><span class="home-eyebrow"><${LineIcon} name="week"/>練習予定</span><button class="home-act" onClick=${()=>onNavigate('練習')}>練習を変更</button></header>
        <ol class="home-days-strip">${Array.from({length:7},(_,i)=>html`<${DayChip} key=${i} state=${state} i=${i} day=${day} fixtures=${fixtures}/>` )}</ol>
        <${Q} title="7日の予定"><p>1日1枠。上が午前・下が午後（同じときは1つ）。線の数が強度です（1=軽め・2=通常・3=強め）。</p>${hasAdvice?html`<p>おすすめの予定は現在の状態による見込みです。当日の疲労に合わせて調整します。</p>`:null}<//></div>
        <figure class="home-scene"><${TrainingScene} menu=${todayPlan.menu} intensity=${todayPlan.intensity} winterBreak=${!!todayPlan.winterBreak} animated=${true} players=${scenePlayers} kit=${ownKit} label=${`自校の${sessionLabel(todayPlan)}の風景`}/><figcaption>今日の練習</figcaption></figure>
      </section>
        <section class="home-card home-body-state" aria-label="体調"><header><span class="home-eyebrow"><${LineIcon} name="pulse"/>体調</span></header>
          <${Gauge} label="スタメンの疲労" value=${condition.fatigue} marks=${[25,50,70]} word=${fatigueWord(condition.fatigue)}/>
          <${FatigueTop} state=${state} word=${fatigueWord}/>
          <${Q} title="疲労"><p>スタメン11人の疲労の平均です${condition.tired?`（疲れ気味以上 ${condition.tired}人）`:''}。目盛りは やや疲れ・疲れ気味・疲労大 の境目です。</p><p>部全体では 発揮能力 ${effectArrow(1-impact.abilityLoss/100)} ・ 練習効率 ${effectArrow(1-impact.trainingLoss/100)} に影響します（→ は普段どおり）。</p><//></section>
      </div>
      <div class="home-records">
        <${RecentResults} state=${state} onNavigate=${onNavigate}/><${LeagueStanding} state=${state}/>
        <button class="home-act" onClick=${()=>onNavigate('行動')}>行動 ${actionUsed(state)?'使用済み':'残り1回'}</button></div>
      <div class="home-lower">
      ${talk?html`<${TalkHomeCard} state=${state} busy=${talk.busy} seen=${talk.seen} onJoin=${talk.onJoin} onSeen=${talk.onSeen} onOpen=${talk.onOpen} onBirthday=${talk.onBirthday} onArc=${talk.onArc} onBig=${talk.onBig}/>`:null}</div>
      <div class="home-week-notes"><${CampCallout} state=${state} onNavigate=${onNavigate}/>
        ${practice?html`<p class="home-practice-note">練習試合 ${calendar(practice.day).month}/${calendar(practice.day).date} ${schoolDisplayName(state,opponentId(state,practice))}</p>`:null}
        ${sponsorOf(state)?.status==='offer'?html`<small class="equip-home-note">スポンサーの打診が届いています（部 → 運営）。</small>`:null}
        ${equipSubOf(state).stopped?html`<small class="equip-home-note">用具の月額が払えず、今月は効果が止まっています（部 → 運営）。</small>`:null}
      </div></div>`:tab==='ニュース'?html`<div class="home-news"><button class="home-news-button" onClick=${()=>setTab('今後7日')}><${LineIcon} name="week"/>今後7日へ</button><div class="news-pages">${news.map(n=>{
        const player=n.kind==='birthday'?state.persons[n.params.players[0]]:n.kind==='injury'?state.persons[n.params.id]:n.kind==='arc'?state.persons[n.params.a]:null;
        return html`<button onClick=${()=>onNews(n.id)}><time>${dateLabel(n.day).slice(5)}</time><strong class="news-person">${player?html`<${Portrait} player=${player} size=${28}/><span><${PlayerLabel} player=${player} grade=${true}/> · ${newsTitles[n.kind]}</span>`:html`<${LineIcon} name="report"/> ${newsTitles[n.kind]}`}${successTargets(state,n).length?html` <b class="success-mark">サクセス対象</b>`:null}</strong><span>${n.done?'確認済み':n.need?'要確認':''} →</span></button>`;
      })}${!news.length?html`<p>ニュースはまだありません。</p>`:null}</div></div>`:null}  <//></main>`;
}
