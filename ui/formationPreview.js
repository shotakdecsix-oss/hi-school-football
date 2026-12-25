import './bars.js';
import {html,useState} from './vendor/preact-htm.js';
import {formationShape,shapeName} from '../data/shape.js';
import {pitchSvg,VIEWBOX} from '../render/view2d.js';
import {loadTacticPreset} from '../sim/friendly.js';

export function FormationPreview({tactic}) {
  if(!tactic?.shape&&!tactic?.formation)return null;
  const shape=Array.isArray(tactic.shape)?tactic.shape:tactic.shape?.pos||formationShape(tactic.shape?.def||tactic.formation);
  return html`<svg class="formation-preview" viewBox=${VIEWBOX} role="img" aria-label=${'陣形 '+shapeName(shape)}>
    <g dangerouslySetInnerHTML=${{__html:pitchSvg()}}/>
    ${shape.map(([depth,lane],i)=>html`<circle key=${i} cx=${(depth-.5)*105} cy=${lane*30.6} r="2.35" fill=${i===0?'#f3d06e':'#fff'} stroke="#233c29" stroke-width=".65"/>`)}
  </svg>`;
}

// 試合前の下書きだけに反映する。選手の選択は維持する。
export function MatchPresetPicker({state,setup,onChange,busy}) {
  const presets=state.club.tactics,[id,setId]=useState(''),[notice,setNotice]=useState('');
  const chosen=presets.find(t=>t.id===id);
  return html`<section class="prematch-presets bar-ops" aria-label="試合前のプリセット">
    <label><span class="prematch-label">プリセット </span><select aria-label="プリセット" value=${id} disabled=${busy} onChange=${e=>{setId(e.currentTarget.value);setNotice('');}}>
      <option value="">プリセット</option>${presets.map(t=>html`<option value=${t.id}>${t.name}</option>`)}
    </select></label>
    ${chosen?html`<${FormationPreview} tactic=${chosen}/>`:null}
    <button disabled=${busy||!chosen} onClick=${()=>{onChange(loadTacticPreset(state,setup,chosen));setNotice('この試合の下書きに反映しました');}}>呼び出す</button>
    <small role="status">${notice}</small>
  </section>`;
}
