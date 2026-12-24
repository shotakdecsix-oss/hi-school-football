import {PlayerLabel,LabelHelpLink} from './playerLabel.js';
import {html,useEffect,useRef} from './vendor/preact-htm.js';
import {Portrait} from './portrait.js';
import {schoolPortraitKit} from './schoolPortraitKit.js';
import {ABILITY_LABELS} from './abilityLabels.js';

const abilityLabels=Object.values(ABILITY_LABELS);
export const breakthroughPhrases={training:'練習を重ねて',match:'試合経験を機に',challenge:'奮起を機に',spontaneous:'思いがけず'};
export function BreakthroughPopup({state,report,busy,error,onClose}) {
  const dialog=useRef(null);
  useEffect(()=>{dialog.current.showModal();},[]);
  return html`<dialog ref=${dialog} class="breakthrough-popup" aria-label="飛躍的な成長" onCancel=${e=>{e.preventDefault();if(!busy)onClose();}}>
    <div class="dialog-heading"><h2>飛躍的な成長</h2><button disabled=${busy} onClick=${onClose}>閉じる</button></div><${LabelHelpLink}/>
    <ul class="breakthrough-players">${report.params.breakthroughs.map(({id,trigger})=>{
      const p=state.persons[id];
      const abilities=report.params.changes.filter(c=>c[0]===id)
        .sort((a,b)=>(b[3]-b[2])-(a[3]-a[2])).slice(0,3);
      return html`<li key=${id}><${Portrait} player=${p} size=${52} kit=${schoolPortraitKit(state,p)}/><div><b><${PlayerLabel} player=${p}/> · ${p.grade}年</b>
        <p>${breakthroughPhrases[trigger]}大きく成長しました。</p>
        ${abilities.length?html`<div class="breakthrough-gains">${abilities.map(c=>html`<span class="breakthrough-gain"><span>${abilityLabels[c[1]]}</span><i><b style=${{width:Math.max(0,Math.min(100,c[3]/2))+"%"}}/></i><strong>${(c[2]/10).toFixed(1)} → ${(c[3]/10).toFixed(1)}</strong></span>`)}</div>`:null}
      </div></li>`;
    })}</ul>
    ${error?html`<p class="error" role="alert">${error}</p>`:null}
  </dialog>`;
}
