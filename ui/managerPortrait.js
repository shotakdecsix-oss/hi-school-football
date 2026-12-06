import { html } from './vendor/preact-htm.js';
import { FACE_SKIN, faceFeatures } from '../data/faceparts.js';
import { Face } from './portrait.js';

// 在籍枠の順番から決まる。人数が変わっても、同じ枠の立ち絵は同じ。
const looks = [
  { seed: 18, hair: '#25272b', back: 'M25 50Q21 11 45 10Q70 6 69 52L73 67H23Z', jacket: '#447d73', backdrop: '#bfe8d8' },
  { seed: 13, hair: '#422e2b', back: 'M55 18Q82 10 78 41Q76 54 84 65Q69 65 64 54L56 39Z', jacket: '#476d95', backdrop: '#c2d9f0' },
  { seed: 15, hair: '#493633', back: 'M25 44Q21 9 45 10Q70 8 68 41L63 54H29Z', jacket: '#776391', backdrop: '#ddcfec' },
];

export function ManagerPortrait({ slot }) {
  const { seed, hair, back, jacket, backdrop } = looks[slot];
  const face = faceFeatures(seed), skin = FACE_SKIN[face.skin];
  return html`<svg viewBox="0 0 94 132" width="94" height="132" role="img" aria-label=${`女性マネージャー ${slot + 1}人目`}>
    <circle cx="47" cy="48" r="40" fill=${backdrop} opacity=".26"/>
    <ellipse cx="47" cy="126" rx="27" ry="4" fill="#081614" opacity=".55"/>
    <g stroke="#172723" stroke-width="1.3" stroke-linejoin="round">
      <path d=${back} fill=${hair}/>
      <path d="M32 86h30l-3 32 5 6H49l-2-24-4 24H28l5-6z" fill="#273943"/>
      <path d="M33 118h10v7H27q0-4 6-7zm18 0h9q7 3 7 7H51z" fill="#e1ebdf"/>
      <path d="M28 86h8l-2 9q-4 4-8-1zm30 0h8l2 8q-4 5-8 1z" fill=${skin}/>
      <path d="M43 43h9v10l12 5 4 29-8 3-3-17 2 19H35l2-19-3 17-8-3 4-29 13-5z" fill=${jacket}/>
      <path d="M43 43h9v10l-5 8-5-8z" fill=${skin}/>
      <path d="M42 54l5 7 6-7m-6 8v28M31 62l-4 24m36-24 4 24" fill="none" stroke="#d9ebe6" opacity=".7"/>
      <path d="M51 67h6v4h-6z" fill="#e8dba9" stroke="none"/>
    </g>
    <g transform="translate(23 6)">
      <${Face} features=${face} smile=${1} hair=${hair}/>
    </g>
  </svg>`;
}
