import { createContext, html } from './vendor/preact-htm.js';
import { EMBLEM_SHAPES, EMBLEM_MARKS } from '../data/emblem.js';

// 高校監督モードの自校の校章（app.js が与える。無い画面では出ない）。Emblem は VS紹介の相手校にも使う
export const EmblemContext = createContext(null);
export function Emblem({ emblem: e, size = '1.2em' }) {
  if (!e) return null;
  return html`<svg class="emblem" viewBox="0 0 32 32" width=${size} height=${size} style="flex:none;vertical-align:-.2em" role="img" aria-label="校章">
    <path d=${EMBLEM_SHAPES[e.shape]} fill=${e.field} stroke=${e.edge} stroke-width="2.4" stroke-linejoin="round"/>
    <path d=${EMBLEM_MARKS[e.sign]} fill=${e.mark}/>
  </svg>`;
}
