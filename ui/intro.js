// 就任と主力紹介の演出（指摘台帳 B235。見本は docs/design/gemini/16_就任と主力紹介_v1 の落ち着いた版）。
// 就任 → 主将のあいさつ → 主力3人 → 今年の目標 → ホーム。新規開始の直後だけ app.js が出す（保存しない）。
// 状態を変えるのは目標のボタンだけ。主将は任命しない（任命済みでなければ「主将候補」と呼ぶ）。乱数は使わない。
import {html,useEffect,useRef,useState} from './vendor/preact-htm.js';
import {Portrait} from './portrait.js';
import {Emblem} from './emblem.js';
import {emblemOf} from '../data/emblem.js';
import {INTRO_LINES,INTRO_STANDING,INTRO_GOAL_LEAD} from '../data/introLines.js';
import {PREFS} from '../data/prefs/index.js';
import {calendar} from '../sim/clock.js';
import {powerOf} from '../sim/competitions.js';
import {goalOptions,shortComp} from '../sim/coach.js';
import {captainId} from '../sim/captain.js';
import {captainCandidates} from '../sim/succession.js';
import {captainScore} from '../sim/playerMood.js';
import {personalityOf} from '../sim/personality.js';
import {highSchoolRank,rankName,squadRatings,starsLabel} from '../sim/playerPresentation.js';
import {ownPlayers,isActivePlayer,primaryPosition,roleScore} from '../sim/players.js';

// 各場面が自動で進むまでの時間（合計36秒。目標の場面はボタンを押すまで進まない）
export const INTRO_MS=[8000,7000,7000,7000,7000];
const GUARD_MS=350; // 連打で場面を飛ばさない
const posWord=pos=>pos==='GK'?'ゴールを守る':pos.endsWith('B')?'守備の要':pos.endsWith('M')?'中盤の軸':'攻撃の軸';

// 演出に出す内容。実データだけから作り、状態は変えない。
export function introData(state) {
  const players=ownPlayers(state).filter(isActivePlayer),ratings=squadRatings(players),school=state.schools[state.ownSchool];
  const rank=highSchoolRank(powerOf(state,state.ownSchool)*10);
  const appointed=players.find(p=>p.id===captainId(state));
  const fit=list=>list.slice().sort((a,b)=>captainScore(b)-captainScore(a)||(a.id<b.id?-1:1))[0];
  const seniors=players.filter(p=>p.grade===3);
  const captain=appointed??(seniors.length?fit(seniors):state.persons[captainCandidates(state)[0]?.id]);
  const card=(p,role)=>{const type=personalityOf(p);return {player:p,name:p.name.join(' '),kana:p.kana.join(' '),grade:p.grade,pos:primaryPosition(p),no:p.play.no,
    rank:ratings[p.id].rank,stars:ratings[p.id].stars,type:type.name,line:INTRO_LINES[type.type][role]};};
  const stars=players.filter(p=>p.id!==captain?.id).sort((a,b)=>roleScore(b)-roleScore(a)||(a.id<b.id?-1:1)).slice(0,3);
  const league=Object.values(state.comps).find(c=>c.kind==='league'&&c.season===calendar(state.clock.day).season&&c.teams.includes(state.ownSchool));
  return {
    school:{name:school.name,emblem:emblemOf(school,state.ownSchool),rank,rankName:rankName(rank),count:players.length,
      pref:PREFS.find(p=>p.code===school.area)?.name??'',kind:school.kind==='private'?'私立':'公立',league:league?.name??'',
      lead:INTRO_STANDING['SAB'.includes(rank)?'high':'CD'.includes(rank)?'mid':'low']},
    season:calendar(state.clock.day).season,
    captain:captain?{...card(captain,'captain'),title:appointed?'主将':'主将候補'}:null,
    stars:stars.map(p=>card(p,'player')),
    goals:goalOptions(state).map(o=>({level:o.level,label:o.label,targets:o.targets.map(t=>`${shortComp(state.comps[t.comp])} ${t.kind==='rank'?`${t.value}位以内`:`${t.value}勝`}`)}))
  };
}
function Person({card,kicker}) {
  return html`<div class="intro-person">
    <div class="intro-face"><${Portrait} player=${card.player} size=${132}/></div>
    <div class="intro-info">
      <p class="intro-kicker"><b>${kicker}</b><span>${card.pos}</span><span>${card.grade}年</span></p>
      <p class="intro-kana">${card.kana}</p><h2>${card.name}</h2>
      <p class="intro-stats"><span>背番号 ${card.no}</span><span>高校レベル ${card.rank}</span><span aria-label=${`部内 ${card.stars}つ星`}>${starsLabel(card.stars)}</span><span>${card.type}</span></p>
      <blockquote>「${card.line}」</blockquote>
    </div>
  </div>`;
}
export function Intro({state,busy,error,dark,onGoal,onClose}) {
  const [data]=useState(()=>introData(state)),[at,setAt]=useState(0),[pick,setPick]=useState(null);
  const scenes=[{id:'school'},...(data.captain?[{id:'captain',card:data.captain}]:[]),...data.stars.map((card,i)=>({id:`star${i}`,card,kicker:`主力 ${i+1}／${data.stars.length} · ${posWord(card.pos)}`})),{id:'goal'}];
  const scene=scenes[at],last=scene.id==='goal',ms=INTRO_MS[Math.min(at,INTRO_MS.length-1)],since=useRef(0),root=useRef(null);
  const next=()=>setAt(n=>Math.min(n+1,scenes.length-1));
  const tap=()=>{if(!last&&performance.now()-since.current>=GUARD_MS)next();};
  useEffect(()=>{
    since.current=performance.now();root.current?.focus();
    if(last)return undefined;
    const t=setTimeout(next,ms);return()=>clearTimeout(t);
  },[at]);
  const s=data.school;
  return html`<div ref=${root} class=${'intro'+(dark?' intro-dark':'')} role="dialog" aria-modal="true" aria-label="就任と主力紹介" tabindex="-1" onClick=${tap}
    onKeyDown=${e=>{if(e.key==='Escape')onClose();}}>
    <div class="intro-screen">
      <header><span>${at+1} / ${scenes.length}</span><button type="button" class="intro-skip" onClick=${e=>{e.stopPropagation();onClose();}}>スキップ</button></header>
      <main key=${scene.id} aria-live="polite">
        ${scene.id==='school'?html`<div class="intro-school">
          <div class="intro-emblem"><${Emblem} emblem=${s.emblem} size=${132}/></div>
          <div class="intro-info"><p class="intro-kicker"><b>監督就任</b><span>${data.season}年度</span></p>
            <h2>${s.name}<b class="intro-rank" aria-label=${`自校ランク ${s.rank}`}>${s.rank}</b></h2><p class="intro-lead">${s.lead}</p>
            <dl>${[['地域',`${s.pref}・${s.kind}`],['部員',`${s.count}人`],['高校レベル',s.rankName],['所属リーグ',s.league]].filter(x=>x[1]).map(([k,v])=>html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></div>
        </div>`:scene.id==='captain'?html`<${Person} card=${scene.card} kicker=${`${scene.card.title}のあいさつ`}/>`
        :scene.card?html`<${Person} card=${scene.card} kicker=${scene.kicker}/>`:html`<div class="intro-goal">
          <h2>今年の目標</h2><p class="intro-lead">${INTRO_GOAL_LEAD}</p>
          <div class="intro-goals" role="group" aria-label="目標の選択肢">${data.goals.map(g=>html`<button type="button" key=${g.level} aria-pressed=${pick===g.level} onClick=${()=>setPick(g.level)}>
            <b>${g.label}</b>${g.targets.map(t=>html`<span key=${t}>${t}</span>`)}</button>`)}</div>
          ${error?html`<p class="intro-error" role="alert">${error}</p>`:null}
        </div>`}
      </main>
      <footer>${last?html`<span>あとから「部」の画面でも決められます</span>
          <button type="button" onClick=${onClose}>あとで決める</button>
          <button type="button" class="intro-primary" disabled=${busy||pick===null} onClick=${async()=>{if(await onGoal(pick))onClose();}}>この目標で始める</button>`
        :html`<span class="intro-timer" aria-hidden="true"><i key=${at} style=${{animationDuration:`${ms}ms`}}></i></span>
          <button type="button" class="intro-primary" onClick=${e=>{e.stopPropagation();tap();}}>次へ</button>`}</footer>
    </div>
  </div>`;
}
