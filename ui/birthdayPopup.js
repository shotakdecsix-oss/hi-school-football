import {PlayerLabel,LabelHelpLink} from './playerLabel.js';
import {html,useEffect,useRef} from './vendor/preact-htm.js';
import {Portrait} from './portrait.js';
import {schoolPortraitKit} from './schoolPortraitKit.js';

export function BirthdayPopup({state,report,busy,onClose,onAct}) {
  const dialog=useRef(null);
  useEffect(()=>{dialog.current.showModal();},[]);
  return html`<dialog ref=${dialog} class="birthday-popup" aria-label="今日の誕生日" onCancel=${e=>{e.preventDefault();if(!busy)onClose();}}>
    <div class="dialog-heading"><h2>今日の誕生日</h2><button disabled=${busy} onClick=${onClose}>閉じる</button></div><${LabelHelpLink}/>
    <div class="report-member-grid">${report.params.players.map(id=>{
      const p=state.persons[id];
      return html`<div key=${id}><${Portrait} player=${p} kit=${schoolPortraitKit(state,p)}/><b><${PlayerLabel} player=${p}/> · ${p.grade}年</b><button disabled=${busy} onClick=${()=>onAct(id)}>行動へ</button></div>`;
    })}</div>
  </dialog>`;
}
