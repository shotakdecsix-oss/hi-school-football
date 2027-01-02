import {html,useState} from './vendor/preact-htm.js';
import {GAME_SLOTS,slotLabel} from '../sim/store.js';
import {dateLabel} from '../sim/clock.js';
import {PREFS} from '../data/prefs/index.js';

export const PLAYABLE_PREFS=PREFS.filter(p=>p.detail); // 詳細データのある県だけ選べる（B92）

const versionNote=entry=>entry.newer?'新しい版のセーブです。アプリを更新してください':`この版のセーブは使えません（版 ${entry.schema||'不明'}）`;
export function GameSlots({entries,active,busy,onChoose,onRemove,mode,trial}) {
  const [slot,setSlot]=useState(null);
  const [schoolName,setName]=useState(''),[schoolKind,setKind]=useState('public'),[level,setLevel]=useState('weak'),[pref,setPref]=useState('kanagawa');
  const settings=mode==='new'&&!trial;
  return html`<form class=${settings?'save-setup new-game-setup':'save-setup'} onSubmit=${e=>{e.preventDefault();if(slot)onChoose(entries.find(s=>s.id===slot)||{id:slot},{schoolName,schoolKind,level,pref});}}>
    ${settings?html`<fieldset><legend>自校を設定</legend><label>都道府県<select value=${pref} onChange=${e=>setPref(e.currentTarget.value)}>${PLAYABLE_PREFS.map(p=>html`<option value=${p.code}>${p.name}（${p.region}）</option>`)}</select></label><label>校名<input value=${schoolName} onInput=${e=>setName(e.currentTarget.value)} maxlength="24" placeholder="空欄なら自動で命名"/></label><label>設置区分<select value=${schoolKind} onChange=${e=>setKind(e.currentTarget.value)}><option value="public">公立</option><option value="private">私立</option></select></label><label>初期戦力<select value=${level} onChange=${e=>setLevel(e.currentTarget.value)}><option value="weak">弱小</option><option value="standard">中堅</option><option value="strong">強豪</option></select></label><small class="school-strength-note">${{weak:'負けから始まる伝統校づくり',standard:'初めての人におすすめ',strong:'はじめから上位を狙う'}[level]}</small></fieldset>`:null}
    <fieldset><legend>${mode==='load'?'再開するスロット':'セーブする場所'}</legend>
      <div class="save-slot-list">
      ${GAME_SLOTS.map(id=>{const entry=entries.find(s=>s.id===id),bad=entry?.unusable;return html`<label class="save-slot" key=${id}><input type="radio" name="save-slot" value=${id} checked=${slot===id} disabled=${busy||bad||(mode==='load'&&!entry)} onChange=${()=>setSlot(id)}/><strong>${slotLabel(id)}</strong><span>${bad?versionNote(entry):entry?`${entry.school||'保存データ'} · ${dateLabel(entry.day)}`:'空き'}${active===id?' · プレイ中':''}</span>${bad?html`<button type="button" disabled=${busy} onClick=${e=>{e.preventDefault();onRemove(entry);}}>削除</button>`:null}</label>`;})}
      ${entries.filter(s=>!GAME_SLOTS.includes(s.id)).map(entry=>html`<div class="save-slot" key=${entry.id}><strong>旧セーブ</strong><span>${versionNote(entry)}</span><button type="button" disabled=${busy} onClick=${()=>onRemove(entry)}>削除</button></div>`)}
      </div>
    </fieldset>
    <button class="primary" disabled=${busy||!slot} type="submit">${mode==='new'?'始める':mode==='load'?'選んだスロットから再開':'このスロットに取り込む'}</button>
  </form>`;
}
