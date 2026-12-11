// B100 段3: 3年生の引退後の「引き継ぎ」。次期主将の任命と、引退した先輩の特別な番号の受け渡し。
// 引退の日に自動で出る（app.js）。閉じても、決めることが残っていればホームの「今日やること」から同じ画面を開ける。2/15 の「次期主将・背番号の検討」もこの画面を出す（yearEvent.js）。
import {html,useEffect,useRef,useState} from './vendor/preact-htm.js';
import {LineIcon} from './lineIcon.js';
import {Portrait} from './portrait.js';
import {Q,History} from './shirtNumbers.js';
import {successionView} from '../sim/succession.js';
import {ownPlayers,isActivePlayer} from '../sim/players.js';

const surname=p=>p?.name?.[0]??'';
const Bar=({v,max,label})=>html`<span class="succ-bar" role="img" aria-label=${`${label} ${v}`}><i style=${{width:`${Math.max(4,Math.min(100,v/max*100))}%`}}></i></span>`;
function Captain({state,view,busy,onCaptain}) {
  const [pick,setPick]=useState(view.candidates[0]?.id??null),[all,setAll]=useState(false),list=all?view.candidates:view.candidates.slice(0,4);
  return html`<section class="succ-part" aria-label="次期主将">
    <h3><${LineIcon} name="band"/>次期主将</h3><${Q} title="次期主将"><p>2年・1年から選びます。棒は 統率・やる気・人柄（協調）。主将の統率と人柄が高いほど、部のやる気の下支えが大きくなります。</p><p>任命した本人のやる気 +5。</p><//>
    <div class="succ-legend" aria-hidden="true"><span>統率</span><span>やる気</span><span>人柄</span></div>
    <ol class="succ-cands">${list.map(c=>{const p=state.persons[c.id];return html`<li key=${c.id}><button type="button" class="succ-cand" aria-pressed=${pick===c.id} disabled=${busy} onClick=${()=>setPick(c.id)}>
      <${Portrait} player=${p} size=${26}/><b>${surname(p)}</b><small>${c.grade}年</small>
      <${Bar} v=${c.ldr} max=${20} label="統率"/><${Bar} v=${c.morale} max=${100} label="やる気"/><${Bar} v=${c.coop} max=${100} label="人柄"/></button></li>`;})}</ol>
    ${view.candidates.length>4?html`<button type="button" class="succ-more" aria-pressed=${all} onClick=${()=>setAll(!all)}>${all?'上位4人':`全員（${view.candidates.length}人）`}</button>`:null}<button class="primary" disabled=${busy||!pick} onClick=${()=>onCaptain(pick)}><${LineIcon} name="band"/>${pick?`${surname(state.persons[pick])}を任命`:'任命'}</button>
  </section>`;
}
function AceNumber({state,item,busy,onInherit}) {
  const [to,setTo]=useState(''),[hist,setHist]=useState(false),from=state.persons[item.from];
  const list=ownPlayers(state).filter(isActivePlayer).sort((a,b)=>b.grade-a.grade||a.play.no-b.play.no);
  return html`<section class="succ-part" aria-label=${`${item.no}番`}>
    <h3><b class="succ-no">${item.no}</b>${surname(from)}先輩から<button type="button" class="succ-hist" aria-pressed=${hist} onClick=${()=>setHist(!hist)}><${LineIcon} name="medal"/>歴代</button></h3>
    ${hist?html`<${History} state=${state} no=${item.no} onClose=${()=>setHist(false)}/>`:null}
    <div class="succ-give"><select aria-label=${`${item.no}番を渡す部員`} value=${to} disabled=${busy} onChange=${e=>setTo(e.currentTarget.value)}>
      <option value="">選ぶ</option>${list.map(p=>html`<option value=${p.id}>${p.grade}年 ${surname(p)}（${p.play.no}）</option>`)}</select>
      <button class="primary" disabled=${busy||!to} onClick=${()=>onInherit(item.no,to)}>渡す</button>
      <button disabled=${busy} onClick=${()=>onInherit(item.no,null)}>空ける</button></div>
  </section>`;
}
// 本体（ポップアップと 2/15 の画面で共通）。決めることが無ければ、今の主将と特別な番号を短く出す
export function SuccessionBody({state,busy,onCaptain,onInherit}) {
  const view=successionView(state);
  return html`<div class="succ-body">
    <div class="succ-lead"><p>3年生が引退しました。後を託す人を決めます。</p><${Q} title="引き継ぎ"><p>先輩の特別な番号は、すぐ後輩に渡せます。歴代と実績には、引退時の背番号で先輩の最後の年が残ります。</p><p>受け取った部員のやる気 +5（特別な番号を持っていた部員は ±0）。渡さない番号は特別なまま空き番号になり、背番号タブからいつでも渡せます。</p><p>閉じても、決めるまでホームの「今日やること」に残ります。</p><//></div>
    ${view.captain?html`<${Captain} key=${'c'+view.candidates.length} state=${state} view=${view} busy=${busy} onCaptain=${onCaptain}/>`:null}
    ${view.numbers.map(n=>html`<${AceNumber} key=${n.no} state=${state} item=${n} busy=${busy} onInherit=${onInherit}/>`)}
  </div>`;
}
export function SuccessionPopup({state,busy,error,onCaptain,onInherit,onClose}) {
  const dialog=useRef(null);
  useEffect(()=>{dialog.current.showModal();},[]);
  return html`<dialog ref=${dialog} class="succ-popup" aria-label="引き継ぎ" onCancel=${e=>{e.preventDefault();if(!busy)onClose();}}>
    <div class="dialog-heading"><h2><${LineIcon} name="band"/>引き継ぎ</h2><button disabled=${busy} onClick=${onClose}>閉じる</button></div>
    ${error?html`<p role="alert" class="error">${error}</p>`:null}
    <${SuccessionBody} state=${state} busy=${busy} onCaptain=${onCaptain} onInherit=${onInherit}/>
  </dialog>`;
}
