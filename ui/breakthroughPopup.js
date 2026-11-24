import {PlayerLabel,PlayerLabelLegend} from './playerLabel.js';
import {html,useEffect,useRef} from './vendor/preact-htm.js';
import {Portrait} from './portrait.js';
import {ABILITY_LABELS} from './abilityLabels.js';

const abilityLabels=Object.values(ABILITY_LABELS);
export const breakthroughPhrases={training:'練習を重ねて',match:'試合経験を機に',challenge:'奮起を機に',spontaneous:'思いがけず'};
export function BreakthroughPopup({state,report,busy,error,onClose}) {
  const dialog=useRef(null);
  useEffect(()=>{dialog.current.showModal();},[]);
  return html`<dialog ref=${dialog} class="breakthrough-popup" aria-label="飛躍的な成長" onCancel=${e=>{e.preventDefault();if(!busy)onClose();}}>
    <div class="dialog-heading"><h2>飛躍的な成長</h2><button disabled=${busy} onClick=${onClose}>閉じる</button></div><${PlayerLabelLegend}/>
    <ul class="breakthrough-players">${report.params.breakthroughs.map(({id,trigger})=>{
      const p=state.persons[id];
      const abilities=report.params.changes.filter(c=>c[0]===id)
        .sort((a,b)=>(b[3]-b[2])-(a[3]-a[2])).slice(0,3).map(c=>abilityLabels[c[1]]);
      return html`<li key=${id}><${Portrait} player=${p} size=${52}/><div><b><${PlayerLabel} player=${p}/> · ${p.grade}年</b>
        <p>${breakthroughPhrases[trigger]}大きく成長しました。</p>
        ${abilities.length?html`<small>主に伸びた能力　${abilities.join('・')}</small>`:null}
      </div></li>`;
    })}</ul>
    ${error?html`<p class="error" role="alert">${error}</p>`:null}
  </dialog>`;
}
