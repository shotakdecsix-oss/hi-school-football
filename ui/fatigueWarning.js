// 試合前のスタメン画面の疲労の警告と入れ替えの提案（B140）
import { html, useState } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { fatigueSwaps, applyFatigueSwap } from '../sim/fatigueRest.js';

export function FatigueWarning({ state, setup, eligible, busy, onChange }) {
  const [open, setOpen] = useState(false);
  const rows = fatigueSwaps(state, setup, eligible);
  if (!rows.length) return null;
  const name = id => { const p = state.persons[id]; return `${p.play.no} ${p.name[0]} ${Math.round(p.play.cond.fatigue)}`; };
  return html`<div class="fatigue-warning"><button type="button" aria-expanded=${open} onClick=${() => setOpen(!open)}><${LineIcon} name="pulse"/> 疲労大 ${rows.length}人</button>
    ${open ? html`<section class="fatigue-pop" role="dialog" aria-label="疲労の大きい先発の入れ替え"><header><span><b>疲労大の先発</b>（数字は疲労）</span><button type="button" onClick=${() => setOpen(false)}>閉じる</button></header>
      <ul>${rows.map(r => html`<li key=${r.outId}><span>${name(r.outId)}${r.inId ? ` → ${name(r.inId)}` : ''}</span>${r.inId
        ? html`<button type="button" disabled=${busy} onClick=${() => onChange(applyFatigueSwap(setup, r))}>入替</button>` : html`<span class="muted">控えなし</span>`}</li>`)}</ul></section>` : null}</div>`;
}
