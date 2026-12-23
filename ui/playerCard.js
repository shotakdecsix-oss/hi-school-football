import {html,useEffect,useRef,useState} from './vendor/preact-htm.js';
import {Portrait} from './portrait.js';
import {fatigueShown} from './fatigueShown.js';
import {formArrow,formPercent,traitIcons,playerTypeShort,usePlayerTypeReference} from './playerLabel.js';
import {abilityValues,highSchoolRank} from '../sim/playerPresentation.js';
import {primaryPosition} from '../sim/players.js';
import {starsLabel} from '../sim/playerPresentation.js';

// 同じ札を一覧と詳細に使い、表示密度だけを切り替える。
export function PlayerCard({player,number,position,level,rank,stars,compact=false,conditions=true,grade=false,formGauge=false,children}) {
  const reference=usePlayerTypeReference();
  if(!player)return null;
  const p=player,form=formPercent(p),fatigue=p.play?.cond?.fatigue,traits=traitIcons(p);
  const name=Array.isArray(p.name)?p.name.join(' '):p.name;
  return html`<span class=${'player-card'+(compact?' player-card-compact':'')}>
    <${Portrait} player=${p} size=${compact?28:42}/>
    <span class="player-card-copy"><b>${number??p.play?.no} ${name}${grade&&p.grade?html` <small>${p.grade}年</small>`:null}</b>
      <span class="player-card-meta"><strong>${position??primaryPosition(p)}</strong>
      ${level!=null?html`<span class="player-card-level" title="総合力">${level}</span>`:null}
      ${rank?html`<span class="player-card-rank" title="高校レベル">${rank}</span>`:null}
      ${stars!=null?html`<span class="player-card-stars" aria-label=${'序列 '+stars+'つ星'}>${starsLabel(stars)}</span>`:null}
      ${conditions&&form!==null?(formGauge?html`<span class="player-form-gauge" role="meter" aria-label="調子" aria-valuemin="80" aria-valuemax="120" aria-valuenow=${form} title=${'調子 '+form+'%'}><i style=${{width:Math.max(0,Math.min(100,(form-80)*2.5))+'%'}}/></span>`:html`<span title="調子">${formArrow(p)}${form}%</span>`):null}
      ${conditions&&fatigueShown.on&&Number.isFinite(fatigue)?html`<span title="疲労" aria-label=${'疲労 '+Math.round(fatigue)+'%'} class="player-card-fatigue"><i style=${{width:Math.max(0,Math.min(100,fatigue))+'%'}}/></span>`:null}</span>
      ${!compact&&playerTypeShort(p,reference)?html`<small class="player-card-type">${playerTypeShort(p,reference)}</small>`:null}
      ${!compact&&traits.length?html`<span class="player-card-traits">${traits.map(t=>html`<span title=${t.name} aria-label=${t.name}>${t.icon}</span>`)}</span>`:null}
    ${children}</span></span>`;
}

// ポインターが動いた時点で長押しを解除し、スクロールや並べ替えを妨げない。
export function usePlayerPreview() {
  const timer=useRef(null),start=useRef(null),held=useRef(false);
  const [preview,setPreview]=useState(null);
  function cancel(){clearTimeout(timer.current);timer.current=null;start.current=null;}
  useEffect(()=>{window.addEventListener('scroll',cancel,true);return()=>{cancel();window.removeEventListener('scroll',cancel,true);};},[]);
  function bind(player,props={}){return {
    onPointerDown:e=>{if(e.button!==0)return;cancel();held.current=false;start.current=[e.clientX,e.clientY];timer.current=setTimeout(()=>{held.current=true;setPreview({player,props});},550);},
    onPointerMove:e=>{if(start.current&&Math.hypot(e.clientX-start.current[0],e.clientY-start.current[1])>9)cancel();},
    onPointerUp:cancel,onPointerCancel:cancel,onPointerLeave:cancel,
    onContextMenu:e=>{if(start.current||held.current)e.preventDefault();},
    onClickCapture:e=>{if(held.current){held.current=false;e.preventDefault();e.stopPropagation();}}
  };}
  return {bind,preview,close:()=>{held.current=false;setPreview(null);}};
}
export function PlayerPreviewDialog({preview,onClose}) {
  const ref=useRef(null);
  useEffect(()=>{if(preview)ref.current.showModal();},[preview]);
  if(!preview)return null;
  const {player,props}=preview,values=abilityValues(player);
  return html`<dialog ref=${ref} class="player-preview-dialog" aria-label="選手の詳細" onCancel=${onClose}>
    <header class="dialog-heading"><h2>選手の詳細</h2><button onClick=${onClose}>閉じる</button></header>
    <${PlayerCard} player=${player} ...${props}/>
    <div class="preview-abilities">${values.map(v=>html`<div><span>${v.label}</span><i><b style=${{width:v.value*5+'%'}}/></i><strong>${highSchoolRank(v.value*10)} · ${v.value.toFixed(1)}</strong></div>`)}</div>
  </dialog>`;
}
