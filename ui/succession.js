// B100 段3: 3年生の引退後の「引き継ぎ」。次期主将の任命と、引退した先輩の特別な番号の受け渡し。
// 引退の日に自動で出る（app.js）。閉じても、決めることが残っていればホームの「今日やること」から同じ画面を開ける。2/15 の「次期主将・背番号の検討」もこの画面を出す（yearEvent.js）。
import {html,useEffect,useRef,useState} from './vendor/preact-htm.js';
import {LineIcon} from './lineIcon.js';
import {Portrait} from './portrait.js';
import {Q,History} from './shirtNumbers.js';
import {successionView} from '../sim/succession.js';
import {ownPlayers,isActivePlayer,primaryPosition,roleScore} from '../sim/players.js';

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
const ACE_PREVIEW_COUNT = 3;

function AceNumber({state,item,numbers,busy,pick,onPick,onNumber,onInherit}) {
  const [allNo,setAllNo]=useState(null),[histNo,setHistNo]=useState(null);
  const all=allNo===item.no,hist=histNo===item.no;
  const from=state.persons[item.from];
  const candidates=ownPlayers(state).filter(isActivePlayer).sort((a,b)=>b.grade-a.grade||a.play.no-b.play.no);
  const visible=all?candidates:candidates.slice(0,ACE_PREVIEW_COUNT);
  const chosen=candidates.find(p=>p.id===pick);
  const multiple=numbers.length>1;
  return html`<section class="succ-part succ-ace" aria-label=${`${item.no}番の引き継ぎ`}>
    <h3>
      ${multiple?html`<span class="succ-number-switch" role="group" aria-label="引き継ぐ番号">${numbers.map(n=>html`
        <button key=${n.no} type="button" class="succ-no" aria-label=${`${n.no}番`} aria-pressed=${n.no===item.no} disabled=${busy} onClick=${()=>onNumber(n.no)}>${n.no}</button>`)}</span>`:html`
        <b class="succ-no">${item.no}</b><span class="succ-ace-from">${surname(from)}先輩から</span>`}
      <button type="button" class="succ-hist" aria-pressed=${hist} onClick=${()=>setHistNo(hist?null:item.no)}><${LineIcon} name="medal"/>歴代</button>
    </h3>
    ${multiple?html`<p class="succ-ace-from">${surname(from)}先輩から</p>`:null}
    ${hist?html`<div class="succ-ace-scroll" key=${'history'+item.no}><${History} state=${state} no=${item.no} onClose=${()=>setHistNo(null)}/></div>`:visible.length?html`
      <div class="succ-ace-scroll" key=${item.no}>
        <div class="succ-ace-row succ-ace-legend" aria-hidden="true"><span>番号</span><span>候補</span><span></span><span>学年</span><span>位置</span><span>総合</span></div>
        <ol class="succ-ace-cands" aria-label="番号を渡す候補">${visible.map(p=>{
          const position=primaryPosition(p),total=(roleScore(p)/10).toFixed(1),selected=chosen?.id===p.id;
          return html`<li key=${p.id}><button type="button" class="succ-ace-row succ-ace-cand" aria-pressed=${selected} disabled=${busy}
            aria-label=${`${p.play.no}番 ${p.name.join(' ')} ${p.grade}年 ${position} 総合 ${total}`} title=${p.name.join(' ')} onClick=${()=>onPick(p.id)}>
            <strong>${p.play.no}</strong><b class="succ-ace-name">${surname(p)}</b>${selected?html`<${LineIcon} name="check"/>`:html`<span></span>`}
            <small>${p.grade}年</small><span>${position}</span><span>${total}</span>
          </button></li>`;
        })}</ol>
      </div>`:html`<p class="succ-ace-empty">候補なし</p>`}
    <div class="succ-give">
      ${!hist&&candidates.length>ACE_PREVIEW_COUNT?html`<button type="button" aria-pressed=${all} disabled=${busy} onClick=${()=>setAllNo(all?null:item.no)}>${all?'最初の3人':`全員（${candidates.length}人）`}</button>`:null}
      <button type="button" class="primary" disabled=${busy||!chosen} aria-label=${chosen?`${chosen.name.join(' ')}に${item.no}番を渡す`:'渡す'}
        onClick=${()=>onInherit(item.no,chosen.id)}>${chosen?`${chosen.play.no}番へ渡す`:'渡す'}</button>
      <button type="button" disabled=${busy} onClick=${()=>onInherit(item.no,null)}>空ける</button>
    </div>
  </section>`;
}

function AceNumbers({state,numbers,busy,onInherit}) {
  const [no,setNo]=useState(numbers[0].no),[picks,setPicks]=useState({});
  const item=numbers.find(n=>n.no===no)??numbers[0];
  return html`<${AceNumber} state=${state} item=${item} numbers=${numbers} busy=${busy} pick=${picks[item.no]}
    onPick=${id=>setPicks(previous=>({...previous,[item.no]:id}))} onNumber=${setNo} onInherit=${onInherit}/>`;
}
// 本体（ポップアップと 2/15 の画面で共通）。決めることが無ければ、今の主将と特別な番号を短く出す
export function SuccessionBody({state,busy,onCaptain,onInherit}) {
  const view=successionView(state);
  return html`<div class="succ-body">
    <div class="succ-lead"><p>3年生が引退。後を託す人を選ぶ。</p><${Q} title="引き継ぎ"><p>先輩の特別な番号は、すぐ後輩に渡せます。歴代と実績には、引退時の背番号で先輩の最後の年が残ります。</p><p>候補の番号は今の背番号です。位置は主ポジション、総合は本職で使う主な能力の平均（0〜20）です。「全員」で残りの候補を見られます。</p><p>受け取った部員のやる気 +5（特別な番号を持っていた部員は ±0）。渡さない番号は特別なまま空き番号になり、背番号タブからいつでも渡せます。</p><p>閉じても、決めるまでホームの「今日やること」に残ります。</p><//></div>
    ${view.captain?html`<${Captain} key=${'c'+view.candidates.length} state=${state} view=${view} busy=${busy} onCaptain=${onCaptain}/>`:null}
    ${view.numbers.length?html`<${AceNumbers} state=${state} numbers=${view.numbers} busy=${busy} onInherit=${onInherit}/>`:null}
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
