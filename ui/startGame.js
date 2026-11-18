import {html,useState} from './vendor/preact-htm.js';
import {GAME_SLOTS,slotLabel} from '../sim/store.js';
import {dateLabel} from '../sim/clock.js';

export function GameSlots({entries,active,busy,onChoose,mode,trial}) {
  const [slot,setSlot]=useState(null);
  const [schoolName,setName]=useState(''),[schoolKind,setKind]=useState('public'),[level,setLevel]=useState('weak');
  const settings=mode==='new'&&!trial;
  return html`<form class="save-setup" onSubmit=${e=>{e.preventDefault();if(slot)onChoose(entries.find(s=>s.id===slot)||{id:slot},{schoolName,schoolKind,level,pref:'kanagawa'});}}>
    ${settings?html`<fieldset><legend>自校を設定</legend><label>架空の校名（任意）<input value=${schoolName} onInput=${e=>setName(e.currentTarget.value)} maxlength="24" placeholder="空欄なら自動で命名"/></label><label>設置区分<select value=${schoolKind} onChange=${e=>setKind(e.currentTarget.value)}><option value="public">公立</option><option value="private">私立</option></select></label><label>初期戦力<select value=${level} onChange=${e=>setLevel(e.currentTarget.value)}><option value="weak">弱小</option><option value="standard">中堅</option><option value="strong">強豪</option></select></label><small class="school-strength-note">初期戦力で、集まる選手の経験や能力の分布が変わります。</small></fieldset>`:null}
    <fieldset><legend>${mode==='load'?'再開するスロット':'自動保存するスロット'}</legend>
      ${GAME_SLOTS.map(id=>{const entry=entries.find(s=>s.id===id);return html`<label class="save-slot" key=${id}><input type="radio" name="save-slot" value=${id} checked=${slot===id} disabled=${busy||(mode==='load'&&!entry)} onChange=${()=>setSlot(id)}/><strong>${slotLabel(id)}</strong><span>${entry?`${entry.school||'保存データ'} · ${dateLabel(entry.day)}`:'空き'}${active===id?' · プレイ中':''}</span></label>`;})}
    </fieldset>
    <button class="primary" disabled=${busy||!slot} type="submit">${mode==='new'?'このスロットで始める':mode==='load'?'選んだスロットから再開':'このスロットに取り込む'}</button>
  </form>`;
}
