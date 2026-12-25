// 新入生の入部発表（docs/design/gemini/14_新入生の入部発表_v2 の C案: 12人の整列）。
// 見せるだけで、状態も保存も変えない。カードの中身は ui/hsReveal.js の revealCards が作る。
// 流れ: 伏せる（顔は出さない・1.8秒かタップで開く）→ 1人ずつ発表。「まとめて飛ばす」で全員の一覧 → 結果。
import {html,useState,useEffect} from './vendor/preact-htm.js';
import {useId} from './vendor/hooks.module.js';
import {japanWcFaceParts} from '../data/japanWcFaceParts.js';
import {FACE_SKIN} from '../data/faceparts.js';
import {lum} from '../data/kits.js';
import {faceFeatures,Face,moodOf,SIMPLE_MAX} from './portrait.js';
import {onAccent} from './onAccent.js';
import {LineIcon} from './lineIcon.js';

const CHARGE_MS=1800,GUARD_MS=450; // successFeel.js の発表と同じ（開いた直後は次へ進めない）
const RANKS='GFEDCBAS';

// 学校のユニフォームを着た顔
function Player({card,size}) {
  const {player,kit}=card,f=faceFeatures(player.face.seed,japanWcFaceParts(player.id)),id=`ent${useId()}`;
  const pat=kit.mainPat,sub=kit.mainSub||kit.alt,body='M3 60q2-14 15-16l6 5 6-5q13 2 15 16Z';
  return html`<svg class="face" viewBox="-4 -4 56 61" width=${size} height=${size*61/56} role="img" aria-label=${`${player.name.join(' ')}の顔`}>
    <path d="M19 36h10v9l-5 5-5-5Z" fill=${FACE_SKIN[f.skin]}/>
    <clipPath id=${id}><path d=${body}/></clipPath>
    <path d=${body} fill=${kit.main}/>
    ${pat?html`<path clip-path=${`url(#${id})`} d=${pat==='v'?'M10 40h5v20h-5zM22 40h5v20h-5zM34 40h5v20h-5z':pat==='h'?'M0 49h48v3H0zM0 55h48v3H0z':'M24 40h24v20H24z'} fill=${sub}/>`:null}
    <path d=${body} fill="none" stroke="#182b24" stroke-width="1.3"/>
    <path d="M18 44l6 5 6-5" fill="none" stroke=${kit.alt} stroke-width="2"/>
    <${Face} features=${f} smile=${moodOf(player)} simple=${size<=SIMPLE_MAX}/>
  </svg>`;
}
// 伏せている間の影（顔は出さない）
const Shadow=({size})=>html`<svg class="ent-shadow" viewBox="-4 -4 56 61" width=${size} height=${size*61/56} aria-hidden="true">
  <path d="M24 9q12 0 12 16t-12 16q-12 0-12-16t12-16ZM3 57q2-12 15-14h12q13 2 15 14Z"/><text x="24" y="31" text-anchor="middle">？</text></svg>`;
const Star=()=>html`<svg class="ent-star" viewBox="0 0 20 20" width="11" height="11" aria-hidden="true"><path d="M10 1.8l2.5 5.2 5.7.7-4.2 4 1 5.8-5-2.9-5 2.9 1-5.8-4.2-4 5.7-.7Z" fill="currentColor"/></svg>`;

function Board({cards,at,open}) {
  return html`<ol class="ent-board" aria-hidden="true">${cards.map((c,i)=>{
    if(i>at)return html`<li key=${i} class="wait">${i+1}</li>`;
    const hidden=i===at&&!open;
    return html`<li key=${`${i}:${hidden}`} class=${i<at?'done':hidden?'current hidden':'current'}>
      ${hidden?html`<${Shadow} size=${26}/>`:html`<${Player} card=${c} size=${26}/>`}
      <b>${hidden?'？':c.join.pos}</b>${c.join.scouted?html`<${Star}/>`:null}</li>`;
  })}</ol>`;
}
function RankBox({rank,name}) {
  return html`<div class="ent-rank"><b>${rank}</b><div><p><small>推定ランク</small> ${name}</p>
    <i aria-hidden="true">${[...RANKS].map((r,i)=>html`<u class=${i<=RANKS.indexOf(rank)?'on':''}></u>`)}</i></div></div>`;
}
function One({cards,at,onNext,onSkip}) {
  const card=cards[at],join=card.join,last=at===cards.length-1;
  const [open,setOpen]=useState(false),[ready,setReady]=useState(false);
  useEffect(()=>{const t=setTimeout(()=>setOpen(true),CHARGE_MS);return()=>clearTimeout(t);},[]);
  useEffect(()=>{if(!open)return undefined;const t=setTimeout(()=>setReady(true),GUARD_MS);return()=>clearTimeout(t);},[open]);
  // 点線は下の段の選手だけ（上の段から引くと、下の空き枠を指して見える）
  const columns=6,linked=Math.floor(at/columns)===Math.floor((cards.length-1)/columns);
  return html`<div class=${`ent-screen${open?'':' charge'}`} onClick=${()=>setOpen(true)}>
    <header class="ent-top"><span class="ent-pill">同期整列 ${at+1} / ${cards.length}</span>
      ${open?html`<h2 class="ent-pill">入部の日</h2>`:html`<span></span>`}
      <button class="ent-skip" onClick=${e=>{e.stopPropagation();onSkip();}}>まとめて飛ばす</button></header>
    <${Board} cards=${cards} at=${at} open=${open}/>
    <div class="ent-link" aria-hidden="true">${linked?html`<i style=${{left:`${(at%columns+.5)/columns*100}%`}}></i>`:null}</div>
    <div class=${`ent-card${join.scouted?' scouted':''}${open&&join.special?' special':''}${open?' opened':''}`} aria-live="assertive">
      <div class="ent-avatar">${open?html`<${Player} card=${card} size=${108}/>`:html`<${Shadow} size=${108}/>`}</div>
      <div class="ent-info">
        <p class="ent-badges"><span class="ent-pos">${open?join.pos:'新入部員'}</span>
          ${join.scouted?html`<span class="ent-scout"><${Star}/>声をかけた選手</span>`:null}
          ${open&&join.special?html`<span class="ent-special"><${LineIcon} name="star"/>特別・${join.special}</span>`:null}</p>
        ${open?html`<h3>${card.head}</h3><${RankBox} rank=${join.rank} name=${join.rankName}/>
          ${join.words?html`<p class="ent-words">「${join.words}」</p>`:null}
          ${join.futures.length?html`<p class="ent-futures">${join.futures.map(n=>html`<span key=${n}>未来の${n}</span>`)}</p>`:null}`:
          html`<h3>入部の日</h3><p class="ent-lead">${card.lead}</p><span class="ent-timer" aria-hidden="true"><i></i></span>`}
      </div>
      ${open?null:html`<button key="open" class="ent-primary" onClick=${e=>{e.stopPropagation();setOpen(true);}}>すぐ見る</button>`}
    </div>
    <footer>${open?html`<button key="next" class="ent-primary" disabled=${!ready} onClick=${e=>{e.stopPropagation();onNext();}}>${last?'結果を見る':'次の発表へ'}</button>`:null}</footer>
  </div>`;
}
function All({cards,onDone}) {
  return html`<div class="ent-screen">
    <header class="ent-top"><span class="ent-pill">全員整列 ${cards.length} / ${cards.length}</span><h2 class="ent-pill">入部の日</h2><span></span></header>
    <ul class="ent-all">${cards.map(c=>html`<li key=${c.key} class=${`${c.join.scouted?'scouted':''}${c.join.special?' special':''}`}>
      <div class="ent-avatar"><${Player} card=${c} size=${44}/></div>
      <div><p><span class="ent-pos">${c.join.pos}</span><span class="ent-letter" aria-label=${`推定ランク ${c.join.rank}`}>${c.join.rank}</span></p>
        <b class=${c.head.replace(/\s/g,'').length>=7?'long':''}>${c.head}</b>
        ${c.join.scouted||c.join.special?html`<p>${c.join.scouted?html`<span class="ent-scout"><${Star}/>声かけ</span>`:null}${c.join.special?html`<span class="ent-special"><${LineIcon} name="star"/>${c.join.special}</span>`:null}</p>`:null}</div>
    </li>`)}</ul>
    <footer><button class="ent-primary" onClick=${onDone}>結果を見る</button></footer>
  </div>`;
}
export function EntranceCeremony({cards,children}) {
  const [at,setAt]=useState(0),[all,setAll]=useState(false),[done,setDone]=useState(false);
  if(done||!cards.length)return children;
  const kit=cards[0].kit;
  return html`<div class=${`entrance${lum(kit.main)>.9?' light':''}`} role="dialog" aria-modal="true" aria-label="入部の日"
    style=${`--school:${kit.main};--school-on:${onAccent(kit.main)}`}>
    <svg class="ent-pitch" viewBox="0 0 844 390" preserveAspectRatio="none" aria-hidden="true"><path d="M26 20H818V370H26ZM422 20V370M26 102h110v186H26M818 102H708v186h110"/><circle cx="422" cy="195" r="58"/></svg>
    ${all?html`<${All} cards=${cards} onDone=${()=>setDone(true)}/>`:
      html`<${One} key=${at} cards=${cards} at=${at} onSkip=${()=>setAll(true)} onNext=${()=>at===cards.length-1?setDone(true):setAt(at+1)}/>`}
  </div>`;
}
