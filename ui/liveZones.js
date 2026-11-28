import {html,useState,useEffect,useRef} from './vendor/preact-htm.js';
import {ZoneEditor} from './tactics.js';
import {ZONES} from '../data/zones.js';
import {tenZonesTab} from '../engine/zones.js';
import {PlayerLabel,LabelHelpLink} from './playerLabel.js';

export function LiveZones({view,persons,gone,busy,onApply,onClose}) {
  const dialog=useRef(null),team=view.input.teams[0];
  const last=view.input.changes.filter(c=>c.type==='zones'&&c.k===0&&c.gone===gone).at(-1);
  const [setup,setSetup]=useState(()=>({formation:team.formation,selection:view.players[0].map(p=>p.id),
    zones:structuredClone(last?.zones||tenZonesTab(team.formation,team.zones,gone)||team.zones||ZONES[team.formation])}));
  useEffect(()=>{dialog.current.showModal();},[]);
  const p=view.players[0][gone];
  const injured=view.events.some(e=>e[1]===17&&e[2]===0&&e[3]===gone&&e[5]===2);
  const available=!!setup.zones;
  return html`<dialog ref=${dialog} class="live-zones-dialog" aria-label="退場後の配置" onCancel=${e=>{e.preventDefault();if(!busy)onClose();}}>
    <div class="dialog-heading"><h2><${PlayerLabel} player=${persons?.[p.id]||p} name=${`${p.no}番 ${p.name}`} grade=${true}/>が${injured?'負傷で離脱':'退場'}したときの配置</h2><button disabled=${busy} onClick=${onClose}>閉じる</button></div><${LabelHelpLink}/>
    <p>残る9人の外野手の担当範囲を変更します。この試合だけに適用されます。閉じると現在の配置で続けます。</p>
    ${available?html`<${ZoneEditor} state=${{persons}} setup=${setup} onChange=${setSetup} busy=${busy} excludedSlot=${gone}/>`:html`<p>この陣形には編集できる配置表がありません。現在の配置で続行します。</p>`}
    <button class="primary" disabled=${busy||!available} onClick=${()=>onApply(setup.zones)}>この配置を適用</button>
  </dialog>`;
}
