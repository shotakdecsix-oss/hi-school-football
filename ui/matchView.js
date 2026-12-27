import {displayKits2d} from './kitContrast.js';
import {faceOf} from './cutIn.js';
// 試合画面の共通部品（高校モードの ui/matches.js と、サクセスの ui/successMatch.js で使う）。見た目は ui/matches.css。
import {wornKit} from '../data/kits.js';
import {Emblem} from './emblem.js';
import {Portrait} from './portrait.js';
import {html,useState,useEffect} from './vendor/preact-htm.js';
import {EVENT} from '../sim/matchSession.js';
import {matchTimeLabel} from '../sim/matchClock.js';
import {actorsSvg} from '../render/view2d.js';
import {playGoalSound,playCrowdSound} from './crowdSound.js';
import {GOAL_DELAY_MS} from './goalTiming.js';

function SchoolColor({name, shirt, emblem}) {
  let style;
  if (typeof shirt === 'string' && /^#[0-9a-f]{6}$/i.test(shirt)) {
    const [r,g,b] = [1,3,5].map(i => {
      const s = parseInt(shirt.slice(i,i+2),16)/255;
      return s<=.04045 ? s/12.92 : ((s+.055)/1.055)**2.4;
    });
    const color = .2126*r+.7152*g+.0722*b > .179 ? '#000' : '#fff';
    style = {backgroundColor:shirt,color,borderColor:color};
  }
  return html`<span class=${`score-school${style?' score-school-color':''}`} title=${name} style=${style}>${emblem?html`<${Emblem} emblem=${emblem}/> `:null}${name}</span>`;
}
export function NamedScore({names, score, colors, emblem}) {
  // emblem: 自校（0番側）の校章。他校には付けない
  return html`<strong class="named-score"><${SchoolColor} name=${names[0]} shirt=${colors?.[0]?.shirt} emblem=${emblem}/><span>${score[0]} - ${score[1]}</span><${SchoolColor} name=${names[1]} shirt=${colors?.[1]?.shirt}/></strong>`;
}

// 画面最大の状態。既定は最大。交代・指示などは最大のまま上にかぶせて開く（side）。
// bare: 何もないところをタップでバー・ボタンを隠して試合画面だけにする。
export function useMatchMax() {
  const [max,setMax]=useState(true),[side,setSide]=useState(false),[bare,setBare]=useState(false);
  const blankTap = () => { if (max && !side) setBare(b => !b); };
  useEffect(() => { if (!max || side) setBare(false); }, [max, side]);
  const toggleMax = on => { setMax(on); setSide(false); try { const d = document, el = d.documentElement; if (on) el.requestFullscreen?.().catch(() => {}); else if (d.fullscreenElement) d.exitFullscreen?.().catch(() => {}); } catch {} };
  useEffect(() => { const h = () => { if (!document.fullscreenElement) setMax(false); }; document.addEventListener('fullscreenchange', h); return () => document.removeEventListener('fullscreenchange', h); }, []);
  return {max,setMax,side,setSide,bare,blankTap,toggleMax};
}

// 画面最大のメニューの「📊 スタッツ」。開いているときにもう一度押すと閉じる。試合は止めない。
export function StatsMenuButton({panel,setPanel,setSide}) {
  return html`<button aria-label="スタッツ" onClick=${()=>{setPanel('スタッツ');setSide(s=>panel==='スタッツ'?!s:true);}}>📊 スタッツ</button>`;
}

// 得点の全画面表示。順に2.2秒ずつ出す（ui/goalOverlay.js の goalNotices を積む）。
export function useGoalQueue() {
  const [queue,setQueue]=useState([]);
  useEffect(()=>{if(!queue.length)return;const t=setTimeout(()=>setQueue(q=>q.slice(1)),(queue[0].dramatic?3200:1200) + (queue[0].kind==='pk'?0:GOAL_DELAY_MS));return()=>clearTimeout(t);},[queue[0]]);
  return [queue,setQueue];
}
export function GoalOverlay({goal,names,persons,colors,onSkip}) {
  const [readyGoal,setReady]=useState(null),ready=!!goal&&readyGoal===goal;
  useEffect(()=>{
    setReady(null);
    if(!goal)return;
    if(goal.kind==='pk'){setReady(goal);return;}
    const t=setTimeout(()=>setReady(goal),GOAL_DELAY_MS);
    return()=>clearTimeout(t);
  },[goal]);
  useEffect(()=>{
    if(!ready||!goal||(goal.kind==='pk'&&goal.outcome!=='成功'))return;
    const stopGoal=playGoalSound(),stopCrowd=playCrowdSound();
    return()=>{stopGoal?.();stopCrowd?.();};
  },[goal,ready]);
  if(!goal||!ready)return null;
  const face=goal.face||(goal.id?faceOf(persons,goal):null);
  return html`<div class=${'goal-overlay '+(goal.team===0?'goal-own':'goal-away')+(goal.dramatic?' goal-dramatic':'')} role="status">
    <div>${face?html`<${Portrait} player=${face} size=${goal.dramatic?96:56} mood=${goal.ownGoal?0:goal.kind==='pk'&&goal.outcome!=='成功'?undefined:2} kit=${wornKit(colors,goal.side,goal.gk)}/>`:null}
      <strong>${goal.kind==='pk'?`PK ${goal.outcome}`:names?names[goal.team]+' GOAL!':goal.team===0?'GOAL!':'失点'}</strong>
      <span>${goal.name}${goal.ownGoal?'（オウンゴール）':''}</span><small>${goal.time} ${goal.score?.join(' – ')}</small>
      ${onSkip&&goal.dramatic?html`<button onClick=${onSkip}>演出をスキップ</button>`:null}</div>
  </div>`;
}

// 見せ場の帯（B77。ui/cutIn.js の中身）。順に0.8秒ずつ
export function useCutQueue() {
  const [queue,setQueue]=useState([]);
  useEffect(()=>{if(!queue.length)return;const t=setTimeout(()=>setQueue(q=>q.slice(1)),queue[0].ms??800);return()=>clearTimeout(t);},[queue[0]]);
  return [queue,setQueue];
}
// onSkip: タップで飛ばせる帯（cut.skip。B120 の交代）だけ押せる
export function CutIn({cut,colors,onSkip}) {
  if(!cut)return null;
  if(cut.pairs)return html`<div key=${`sub:${cut.team}:${cut.t}`} class=${`cut-in cut-sub${cut.own?'':' cut-opp'}${cut.pairs.length>1?' cut-multi':''}`} role="status" style=${{animationDuration:`${cut.ms}ms`}} onClick=${onSkip} aria-label=${`${cut.title}。タップで閉じる`}>
    <strong class="sub-title">${cut.title}</strong>
    ${cut.pairs.map(p=>html`<div class="sub-pair">${subSide(p.out,'OUT',cut,colors,p.injury)}<${CutMark} kind="sub"/>${subSide(p.in,'IN',cut,colors)}</div>`)}</div>`;
  return html`<div key=${`${cut.kind}:${cut.title}:${cut.name}`} class=${`cut-in cut-${cut.kind}`} role="status"><${Portrait} player=${cut.face} size=${68} kit=${wornKit(colors,cut.side,cut.gk)}/>${cut.mark?html`<${CutMark} kind=${cut.mark}/>`:null}<div><strong>${cut.title}</strong><span>${cut.no} ${cut.name}</span></div></div>`;
}
// 交代の片側（顔・背番号・名前・IN/OUT）。OUT の顔は少し暗く、負傷なら負傷の印を重ねる
function subSide(p,label,cut,colors,injury){
  const size=cut.own?(cut.pairs.length>1?44:60):(cut.pairs.length>1?34:44);
  return html`<div class=${`sub-side sub-${label.toLowerCase()}`}><span class="sub-face"><${Portrait} player=${p.face} size=${size} kit=${wornKit(colors,p.side,p.gk)}/>${injury?html`<${CutMark} kind="injury"/>`:null}</span><div><b class="sub-tag">${label}</b><span>${p.no} ${p.name}</span></div></div>`;
}
// 退場・負傷・交代の印（B96。自作の SVG。形で見分けられる＝色だけに頼らない）
function CutMark({kind}) {
  const body = kind === 'red' ? html`<rect x="13" y="6" width="22" height="32" rx="3" fill="#e5322d" stroke="#fff" stroke-width="2.5" transform="rotate(12 24 22)"/>`
    : kind === 'injury' ? html`<circle cx="11" cy="31" r="5" fill="#fff"/><path d="M16 33 L40 33 M24 33 L30 25 M33 33 L38 27" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M33 6 h6 v6 h6 v6 h-6 v6 h-6 v-6 h-6 v-6 h6z" fill="#fff" stroke="#c22" stroke-width="1.5"/>`
    : html`<path d="M6 16 H30 V8 L44 22 L30 36 V28 H6 Z" fill="#3fbf6a" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>`;
  return html`<svg class="cut-mark" viewBox="0 0 48 44" width="48" height="44" aria-hidden="true">${body}</svg>`;
}

// 自校の攻める向き。ex が 0（試合前・PK戦）なら出さない。3D の矢印の角度は Pitch3D が arrowRef に書く。
export function AttackBadge({ex,on,onToggle,arrowRef,mode3d,color}) {
  return ex?html`<button class=${`attack-badge${on==='on'?'':' off'}`} aria-pressed=${on==='on'} title="自校が攻める向きの表示を切り替え" onClick=${onToggle}>${on==='on'?html`<i ref=${arrowRef} style=${{...(mode3d?{}:{transform:`rotate(${ex>0?0:180}deg)`}),color:color||'#e8453c'}}>➜</i> 自校の攻め`:'攻め向き：オフ'}</button>`:null;
}
export function PitchButtons({mode3d,onMode,max,onMax}) {
  return html`<button class="pitch-mode" aria-label=${mode3d?'2D表示に切り替え':'3D表示に切り替え'} onClick=${onMode}>${mode3d?'2D':'3D'}</button>
    <button class="pitch-full" aria-label=${max?'画面最大を終了':'ピッチを画面最大にする'} onClick=${onMax}>${max?'縮小':'⛶'}</button>`;
}
// 2D の選手。actorsSvg の数字（枠の番号）を label(チーム, 枠) の文字に差し替える。
export function pitch2d(frame, colors, label) {
  let i = 0;
  return actorsSvg(frame, false, { colors: displayKits2d(colors) }).replace(/(<text\b[^>]*>)[^<]*(<\/text>)/g, (_, a, b) => { const k = Math.floor(i / 11), slot = i++ % 11; return a + label(k, slot) + b; });
}
// 実況の一覧（新しい順）。lines は commentary() の結果。
export function Commentary({rules,events,lines}) {
  return html`<ol class="commentary">${lines.slice().reverse().map(e => html`<li class=${e.type === EVENT.GOAL ? 'notice' : ''}><time>${matchTimeLabel(rules,events,e.t)}</time> ${e.text}${e.telop?html`<small class="commentary-telop">${e.telop}</small>`:null}</li>`)}</ol>`;
}
