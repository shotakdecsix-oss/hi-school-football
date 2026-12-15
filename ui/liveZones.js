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

export function LiveZoneEditor({view,persons,gone,busy,onApply,applyLabel='配置・役割を予約'}) {
  const team=view.input.teams[0];
  const last=view.input.changes.filter(c=>c.type==='zones'&&c.k===0&&c.gone===gone).at(-1);
  const free=team.shape!==undefined,base=team.zones||(free?shapeZones(team.shape):ZONES[team.formation]);
  const eleven=view.input.changes.findLast(c=>c.type==='zones'&&c.k===0&&!c.gone)?.zones??base;
  const standard=gone?(team.zones10?.[gone]??tenZonesTab(team.formation,eleven,gone)??base):base;
  const queued=view.lineupQueue?.zones?.gone===gone?view.lineupQueue.zones:null;
  const table=z=>({att:z.att,def:z.def});
  const [setup,setSetup]=useState(()=>({formation:team.formation,...(free?{shape:team.shape}:{}),selection:view.players[0].map(p=>p.id),
    zones:structuredClone(table(queued?.zones??last?.zones??standard))}));
  const now=currentRoles(view.input,0,view.frame.t,view.events),[roles,setRoles]=useState(()=>({...now,...queued?.roles}));
  const setRole=(s,r)=>setRoles({...roles,[s]:r});
  const zones=setup.zones??table(standard);
  const changed=JSON.stringify(zones)!==JSON.stringify(table(queued?.zones??last?.zones??standard))||
    Object.keys(roles).some(s=>Number(s)!==gone&&roles[s]!==(queued?.roles?.[s]??now[s]));
  return html`<div class="live-zone-editor">
    <${RoleBar} formation=${team.formation} shape=${team.shape} gone=${gone} roles=${roles} onRole=${setRole} players=${view.players[0]} tab=${zones} busy=${busy}/>
    <${ZoneEditor} state=${{persons}} setup=${{...setup,zones,roles}} onChange=${setSetup} busy=${busy} excludedSlot=${gone} standardZones=${table(standard)}/>
    <button class="primary" disabled=${busy||!changed} onClick=${()=>onApply(zones,roles)}>${applyLabel}</button>
  </div>`;
}

export function LiveZones({view,persons,gone,busy,onApply,onClose}) {
  const dialog=useRef(null),p=view.players[0][gone];
  const injured=view.events.some(e=>e[1]===17&&e[2]===0&&e[3]===gone&&e[5]===2);
  useEffect(()=>{dialog.current.showModal();},[]);
  return html`<dialog ref=${dialog} class="live-zones-dialog" aria-label="退場後の配置" onCancel=${e=>{e.preventDefault();if(!busy)onClose();}}>
    <div class="dialog-heading"><h2><${PlayerLabel} player=${persons?.[p.id]||p} name=${`${p.no}番 ${p.name}`} grade=${true}/>が${injured?'負傷で離脱':'退場'}したときの配置</h2><button disabled=${busy} onClick=${onClose}>閉じる</button></div><${LabelHelpLink}/>
    <${LiveZoneEditor} view=${view} persons=${persons} gone=${gone} busy=${busy} onApply=${onApply} applyLabel="この配置を適用"/>
  </dialog>`;
}
