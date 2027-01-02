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

// 一覧と詳細の共通の枠。表示値や追加情報は呼び出し側が渡す。
export function PlayerList({players, selected, onSelect, number, position, level, extra, columns = [], detail, controls, className = "", rowClass = "", scrollTo = null, previewProps = null, onSort = null, sortKey = null, sortDirection = 1, sideClass = "", detailClass = "", nameWidth = "11em", formText = false, levelWidth = "3em", wide = {}}) {
  const quick=usePlayerPreview(), listRef=useRef(null);
  useEffect(()=>{if(scrollTo != null) listRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:'nearest'});},[scrollTo]);
  const form = players.some(p => formPercent(p) !== null), hasFatigue = fatigueShown.on && players.some(p => Number.isFinite(p.play?.cond?.fatigue));
  const grid = `2.5em ${nameWidth} 3em ${levelWidth}${form?(formText?' 4em':' 3em'):''}${hasFatigue?' 3.5em':''}${columns.map(c=>` ${c.width ?? '5em'}`).join('')}`;
  // 横画面は列を詰める（縦画面は上の幅のまま）。並べ替えできる一覧は見出しの矢印の分を残す。
  const narrowCell=onSort?'3em':'2.5em';
  const wideGrid = `2em ${wide.name ?? nameWidth} ${narrowCell} ${wide.level ?? '2.5em'}${form?` ${wide.form ?? narrowCell}`:''}${hasFatigue?` ${narrowCell}`:''}${columns.map(c=>` ${c.wide ?? c.width ?? '5em'}`).join('')}`;
  const heading=(label,key,cls="")=>onSort&&key?html`<button class=${cls} type="button" aria-label=${`${label}で並べ替え`} onClick=${()=>onSort(key)}>${label}${sortKey===key?(sortDirection===1?' ↑':' ↓'):''}</button>`:html`<span class=${cls}>${label}</span>`;
  return html`<div class=${`player-list-layout ${className}`} style=${{'--player-columns-narrow':grid,'--player-columns-wide':wideGrid}}><div class=${`player-list-side ${sideClass}`}>${controls}
    <div class="player-list-rows" ref=${listRef}><div class="player-list-head">${heading('番号',null)}${heading('名前','name','player-list-fixed')}${heading('位置','position')}${heading('総合',null)}${form?heading('調子','form'):null}${hasFatigue?heading('疲労','fatigue'):null}${columns.map(c=>heading(c.label,c.key))}</div>${players.map(p => {
      const f=formPercent(p), fatigue=p.play?.cond?.fatigue;
      return html`<button type="button" key=${p.id} class=${`player-list-row ${typeof rowClass==='function'?rowClass(p):rowClass}`} ...${quick.bind(p,previewProps?.(p) ?? {})} aria-pressed=${p.id===selected} onClick=${()=>onSelect(p.id)}>
        <span>${number ? number(p) : p.play?.no}</span><span class="player-list-name player-list-fixed"><${Portrait} player=${p} size=${28}/><span class="player-list-text"><b>${Array.isArray(p.name)?p.name.join(' '):p.name}</b>${extra?html`<span class="player-list-meta">${extra(p)}</span>`:null}</span></span>
        <span>${position ? position(p) : p.play?.mainPosition ?? primaryPosition(p)}</span><span>${level?.(p)}</span>
        ${form?html`<span>${f!==null ? html`<span title=${'調子 '+f+'%'}>${formArrow(p)}${formText?`${f}%`:''}</span>` : null}</span>`:null}
        ${hasFatigue?html`<span>${Number.isFinite(fatigue) ? html`<meter min="0" max="100" value=${fatigue} aria-label=${'疲労 '+Math.round(fatigue)+'%'}/>` : null}</span>`:null}${columns.map(c=>html`<span>${c.value(p)}</span>`)}</button>`;
    })}</div></div><div class=${`player-list-detail ${detailClass}`}>${detail}</div><${PlayerPreviewDialog} preview=${quick.preview} onClose=${quick.close}/></div>`;
}
