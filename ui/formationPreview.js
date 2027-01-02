import './bars.js';
import {html,useState} from './vendor/preact-htm.js';
import {formationShape,shapeName} from '../data/shape.js';
import {pitchSvg,VIEWBOX} from '../render/view2d.js';
import {loadTacticPreset,tacticSlotNo} from '../sim/friendly.js';

export function FormationPreview({tactic}) {
  if(!tactic?.shape&&!tactic?.formation)return null;
  const shape=Array.isArray(tactic.shape)?tactic.shape:tactic.shape?.pos||formationShape(tactic.shape?.def||tactic.formation);
  return html`<svg class="formation-preview" viewBox=${VIEWBOX} role="img" aria-label=${'陣形 '+shapeName(shape)}>
    <g dangerouslySetInnerHTML=${{__html:pitchSvg()}}/>
    ${shape.map(([depth,lane],i)=>html`<circle key=${i} cx=${(depth-.5)*105} cy=${lane*30.6} r="2.35" fill=${i===0?'#f3d06e':'#fff'} stroke="#233c29" stroke-width=".65"/>`)}
  </svg>`;
}

// 試合前の呼び出し:「この試合」の横に枠の札。押すとこの試合の下書きだけが替わる（選手の選択は維持する）
const SKIP=new Set(['selection','benchPos']);
export function MatchPresetPicker({state,setup,onChange,busy}) {
  const presets=[...state.club.tactics].sort((a,b)=>tacticSlotNo(a.id)-tacticSlotNo(b.id)),inUse=state.club.lineup.tactic;
  const [picked,setPicked]=useState(inUse);
  // 下書きの形・指示が枠と同じ札だけを選択中にする（手で直したら、どれも選ばれない）
  const same=t=>{const loaded=loadTacticPreset(state,setup,t);return [...new Set([...Object.keys(loaded),...Object.keys(setup)])].every(k=>SKIP.has(k)||JSON.stringify(loaded[k])===JSON.stringify(setup[k]));};
  const on=[picked,inUse,...presets.map(t=>t.id)].find(id=>{const t=presets.find(x=>x.id===id);return t&&same(t);});
  return html`<section class="prematch-presets bar-ops" aria-label="この試合の戦術"><small class="prematch-label">この試合</small>
    ${presets.map(t=>html`<button key=${t.id} aria-pressed=${on===t.id} disabled=${busy} title=${t.name} onClick=${()=>{setPicked(t.id);onChange(loadTacticPreset(state,setup,t));}}><b>${tacticSlotNo(t.id)}</b> ${t.name}</button>`)}
  </section>`;
}
