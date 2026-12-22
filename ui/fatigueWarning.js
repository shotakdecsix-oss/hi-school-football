// 試合前のスタメン画面の疲労の警告と入れ替えの提案（B140）
import { html } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { fatigueSwaps, applyFatigueSwap } from '../sim/fatigueRest.js';

export function FatigueWarning({ state, setup, eligible, busy, onChange }) {
  const rows = fatigueSwaps(state, setup, eligible);
  if (!rows.length) return null;
  const name = id => { const p = state.persons[id]; return `${p.play.no} ${p.name[0]} ${Math.round(p.play.cond.fatigue)}`; };
  return html`<section class="fatigue-warning soft-card" aria-label="疲労の警告"><b><${LineIcon} name="pulse"/> 疲労大 ${rows.length}人</b><small>数字は疲労</small>
    <ul>${rows.map(r => html`<li key=${r.outId}><span>${name(r.outId)}</span>${r.inId ? html`<span>→ ${name(r.inId)}</span>
      <button type="button" disabled=${busy} onClick=${() => onChange(applyFatigueSwap(setup, r))}>入替</button>` : html`<span class="muted">控えなし</span>`}</li>`)}</ul></section>`;
}
