import {html,useState,useEffect,useRef} from './vendor/preact-htm.js';
import {ZoneEditor} from './tactics.js';
import {ZONES} from '../data/zones.js';
import {shapeZones} from '../data/shape.js';
import {tenZonesTab} from '../engine/zones.js';
import {ROLE_NAME,roleOptions,roleZoneFit,slotKind} from '../data/roles.js';
import {currentRoles,aptitudeAtRole,roleChoicesAt} from '../sim/friendly.js';
import {PlayerLabel,LabelHelpLink} from './playerLabel.js';

// 枠ごとの役割の選択（No.22）。役割はゾーンから自動では決めず、枠ごとに選ぶ（SHO）。ゾーンと役割がずれたら警告（確定は止めない）。
// 自由な配置（shape）でも選べる（B2′。選べる役割は配置の位置から。位置は動かないので領域とのずれの警告は出さない）
function RoleBar({formation,shape,gone,roles,onRole,players,tab,busy}) {
  const slots=[1,2,3,4,5,6,7,8,9,10].filter(s=>s!==gone);
  return html`<section class="live-roles" aria-label="枠ごとの役割（領域から自動では決まりません）"><small class="live-roles-cap">役割<br/>枠ごと</small>${slots.map(s=>{
    const p=players[s],free=shape!==undefined,opts=free?roleChoicesAt(formation,s,shape):roleOptions(formation,s),fixed=free?opts.length<=1:slotKind(formation,s)==='fixed',fit=free?null:roleZoneFit(formation,s,roles[s],tab);
    const apt=p?.pos?aptitudeAtRole(p.pos,formation,s,roles[s],shape):null;
    return html`<div class=${`live-role${fit?.warn?' warn':''}`} key=${s}><small>${p?`${p.no} ${p.name}`:`枠${s}`}${apt!==null?` · 適性${apt}`:''}</small>
      <select aria-label=${`${p?p.name:'枠'+s}の役割`} value=${roles[s]} disabled=${busy||fixed} onChange=${e=>onRole(s,e.currentTarget.value)}>${opts.map(r=>html`<option value=${r}>${ROLE_NAME[r]}</option>`)}</select>
      ${fit?.warn?html`<button class="live-role-warn" disabled=${busy||fit.nearest===roles[s]} onClick=${()=>onRole(s,fit.nearest)}>⚠ 領域は${ROLE_NAME[fit.nearest]}寄り→</button>`:null}</div>`;})}</section>`;
}

export function LiveZones({view,persons,gone,busy,onApply,onClose}) {
  const dialog=useRef(null),team=view.input.teams[0];
  const last=view.input.changes.filter(c=>c.type==='zones'&&c.k===0&&c.gone===gone).at(-1);
  // 自由な配置（shape）のチームは、土台の表を位置から作った表（shapeZones）にする。役割は配置の番号で選べる（B2′）
  const free=team.shape!==undefined,base=team.zones||(free?shapeZones(team.shape):undefined);
  const [setup,setSetup]=useState(()=>({formation:team.formation,...(free?{shape:team.shape}:{}),selection:view.players[0].map(p=>p.id),
    zones:structuredClone(last?.zones||tenZonesTab(team.formation,base,gone)||base||ZONES[team.formation])}));
  const now=currentRoles(view.input,0,view.frame.t),[roles,setRoles]=useState(()=>({...now}));
  useEffect(()=>{dialog.current.showModal();},[]);
  const p=view.players[0][gone];
  const injured=view.events.some(e=>e[1]===17&&e[2]===0&&e[3]===gone&&e[5]===2);
  const available=!!setup.zones;
  const changed=Object.keys(roles).some(s=>Number(s)!==gone&&roles[s]!==now[s]);
  const setRole=(s,r)=>setRoles({...roles,[s]:r});
  return html`<dialog ref=${dialog} class="live-zones-dialog" aria-label="退場後の配置" onCancel=${e=>{e.preventDefault();if(!busy)onClose();}}>
    <div class="dialog-heading"><h2><${PlayerLabel} player=${persons?.[p.id]||p} name=${`${p.no}番 ${p.name}`} grade=${true}/>が${injured?'負傷で離脱':'退場'}したときの配置</h2><button disabled=${busy} onClick=${onClose}>閉じる</button></div><${LabelHelpLink}/>
    <p>${free?'残る9人の担当範囲と役割を変更します（この試合だけ）。役割で変わるのは動き方の土台と適性で、立つ場所は変わりません。閉じると現在の配置で続けます。':'残る9人の担当範囲と役割を変更します（この試合だけ）。役割は枠ごとに選びます（領域から自動では決まりません）。閉じると現在の配置で続けます。'}</p>
    ${available?html`${html`<${RoleBar} formation=${team.formation} shape=${team.shape} gone=${gone} roles=${roles} onRole=${setRole} players=${view.players[0]} tab=${setup.zones} busy=${busy}/>`}<${ZoneEditor} state=${{persons}} setup=${setup} onChange=${setSetup} busy=${busy} excludedSlot=${gone}/>`:html`<p>この陣形には編集できる配置表がありません。現在の配置で続行します。</p>`}
    <button class="primary" disabled=${busy||!available} onClick=${()=>onApply(setup.zones,changed?roles:undefined)}>この配置${changed?'と役割':''}を適用</button>
  </dialog>`;
}
