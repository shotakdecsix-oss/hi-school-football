import {GuideMessage} from './guide.js';
import {competitionTitle} from './competitionTitle.js';
import {html,useEffect,useRef} from './vendor/preact-htm.js';
import {schoolDisplayName,shortComp} from '../sim/coach.js';
import {CompEndOwn} from './autumn.js';

// 大会が終わったときの優勝・準優勝のお知らせ。自校が敗退していても出す。
export function compEndText(state,report) {
  const comp=state.comps[report.params.comp],own=id=>id===state.ownSchool?'（自校）':'';
  return {title:`${competitionTitle(comp?.name)||shortComp(comp)}が終わりました`,
    champion:`${schoolDisplayName(state,report.params.champion)}${own(report.params.champion)}`,
    runnerUp:report.params.runnerUp?`${schoolDisplayName(state,report.params.runnerUp)}${own(report.params.runnerUp)}`:'―'};
}
export function CompEndPopup({state,report,busy,onClose}) {
  const dialog=useRef(null),seed=report.kind==='cupSeed',t=seed?null:compEndText(state,report);
  useEffect(()=>{dialog.current.showModal();},[]);
  if(seed)return html`<dialog ref=${dialog} class="birthday-popup comp-end-popup" aria-label="次の大会のお知らせ" onCancel=${e=>{e.preventDefault();if(!busy)onClose();}}>
    <div class="dialog-heading"><h2>次の大会のシード</h2><button disabled=${busy} onClick=${onClose}>閉じる</button></div><${GuideMessage}><p>${report.params.text}</p><//></dialog>`;
  return html`<dialog ref=${dialog} class="birthday-popup comp-end-popup" aria-label="大会結果のお知らせ" onCancel=${e=>{e.preventDefault();if(!busy)onClose();}}>
    <div class="dialog-heading"><h2>${t.title}</h2><button disabled=${busy} onClick=${onClose}>閉じる</button></div>
    <dl class="comp-end-result"><div><dt>優勝</dt><dd>${t.champion}</dd></div><div><dt>準優勝</dt><dd>${t.runnerUp}</dd></div></dl>
    <${CompEndOwn} state=${state} comp=${report.params.comp}/>
  </dialog>`;
}
