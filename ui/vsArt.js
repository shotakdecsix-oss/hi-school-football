// VS紹介の絵（市の競技場の背景と、腕組み・ボールを抱える上半身）。原案は Gemini の案A。頭はゲームの顔（portrait.js の Face）。
import {html} from './vendor/preact-htm.js';
import {faceFeatures} from '../data/faceparts.js';
import {japanWcFaceParts} from '../data/japanWcFaceParts.js';
import {SHAPE_SPEC,SKIN_PAL} from '../data/faceart2d.js';
import {Face,moodOf} from './portrait.js';
import {onAccent} from './onAccent.js';

const INK = '#1d242e';
const TORSO = 'M108,137C98,140 89,144 82,150L92,202L94,312L176,312L175,200L187,149C179,143 170,139 160,137Q136,170 108,137Z';
const SLEEVES = ['M87,147C72,155 63,172 62,193L94,199L96,174Z', 'M182,147C195,155 204,170 205,190L174,195L172,172Z'];

export function VsBody({player, kit, side, id}) {
  const f = faceFeatures(player.face.seed, japanWcFaceParts(player.id)), skin = SKIN_PAL[f.skin], fill = skin.mid;
  const {shirt, pat, sub} = kit, ink = onAccent(shirt), right = side === 1, cx = right ? 135 : 135, s = 2.3;
  const limb = d => html`<path d=${d} fill=${fill} stroke=${INK} stroke-width="2.5" stroke-linejoin="round"/>`;
  return html`<svg class="vs-body" viewBox="0 0 260 310" role="img" aria-label=${`${player.label} 背番号${player.no ?? ''}`}>
    <clipPath id=${id}><path d=${TORSO}/>${SLEEVES.map(d => html`<path d=${d}/>`)}</clipPath>
    <g transform=${right ? 'translate(270 0) scale(-1 1)' : null}>
      ${right ? html`${limb('M177,188L199,185L202,274L181,274Z')}<ellipse cx="192" cy="283" rx="10.5" ry="12" fill=${fill} stroke=${INK} stroke-width="2.5"/>${limb('M64,190L88,195L86,232L61,226Z')}` : null}
      <path d="M106,136C122,130 148,130 163,136L158,154L111,154Z" fill="#18202c"/>
      <g clip-path=${`url(#${id})`}>
        <rect x="40" y="130" width="190" height="190" fill=${shirt}/>
        ${pat && sub ? html`<g fill=${sub}>${pat === 'h' ? [156, 189, 222, 255, 288].map(y => html`<rect x="40" y=${y} width="190" height="17"/>`)
          : pat === 'v' ? [66, 96, 127, 158, 188].map(x => html`<rect x=${x} y="130" width="14" height="190"/>`) : html`<rect x="135" y="130" width="95" height="190"/>`}</g>` : null}
        <path d="M82,146H104V314H82ZM164,146H186V314H164Z" fill="#0f172a" opacity=".1"/>
      </g>
      ${[...SLEEVES, TORSO].map(d => html`<path d=${d} fill="none" stroke=${INK} stroke-width="2.6" stroke-linejoin="round"/>`)}
      ${limb('M116,116L115,134C113,138 109,140 105,142Q136,158 164,142C159,140 156,138 154,134V116Z')}
      <path d="M116,129C125,140 145,140 154,129V138C144,146 126,146 116,138Z" fill=${skin.sh} opacity=".48"/>
      <path d="M104,137C115,146 126,150 136,152C146,150 156,145 165,137L169,142C158,152 146,158 136,160C125,158 112,153 100,142Z" fill=${sub || shirt} stroke=${INK} stroke-width="2.4" stroke-linejoin="round"/>
      ${right ? html`<ellipse cx="96" cy="224" rx="22" ry="34" fill="#111827" opacity=".16"/>
        <circle cx="76" cy="221" r="34" fill="#f7f9fc" stroke=${INK} stroke-width="2.7"/>
        <path d="M76,208L87.5,216.5L83,230H69L64.5,216.5ZM66,188H86L82,196L76,199L70,196ZM100,202L109,207V222L100,217ZM92,243L104,240L101,251L88,253ZM60,243L64,253L52,250L46,240ZM52,202V217L43,222V207Z" fill=${INK}/>
        <path d="M76,208V199M87.5,216.5L100,217M83,230L92,243M69,230L60,243M64.5,216.5L52,217" stroke=${INK} stroke-width="1.9" fill="none"/>
        ${limb('M58,216C56,236 70,248 92,246L112,242C120,239 119,227 110,224L84,228C74,228 70,223 70,214Z')}
        <ellipse cx="109" cy="233" rx="10.5" ry="11" fill=${fill} stroke=${INK} stroke-width="2.4"/>`
      : html`<path d="M66,204L198,200L196,236L66,240Z" fill="#111827" opacity=".16"/>
        ${limb('M66,190L90,194L89,226C77,232 65,228 65,216Z')}${limb('M177,187L199,184L201,214C199,226 186,230 176,222Z')}
        ${limb('M196,202C202,212 200,224 185,226L90,226C78,225 74,214 82,206L176,204Z')}
        <ellipse cx="87" cy="214" rx="9" ry="10.5" fill=${fill} stroke=${INK} stroke-width="2.3"/>
        ${limb('M65,211C63,223 73,234 90,233L182,226C192,224 195,212 186,206H168L84,211Z')}
        ${limb('M174,205C177,195 194,195 196,207C198,216 190,224 180,222L173,215Z')}`}
    </g>
    <text x=${right ? 123 : 135} y=${right ? 232 : 196} text-anchor="middle" font-size=${right ? 40 : 25} font-weight="900" fill=${ink} stroke=${ink === '#FFFFFF' ? '#111827' : '#ffffff'} stroke-width="3.6" stroke-linejoin="round" paint-order="stroke">${player.no ?? ''}</text>
    <g transform=${`translate(${cx - 24 * s} ${136 - SHAPE_SPEC[f.shape].chin * s}) scale(${s})`}><${Face} features=${f} smile=${moodOf(player)} clean=${true}/></g>
  </svg>`;
}

export function VsVenue({colors}) {
  const dots = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 56; c++) {
    const n = (r * 53 + c * 19) % 100;
    const fill = c < 18 && n % 3 === 0 ? colors[0] : c > 37 && n % 3 === 0 ? colors[1] : n < 28 ? '#64748b' : n < 52 ? '#94a3b8' : n < 74 ? '#f8fafc' : '#cbd5e1';
    dots.push(html`<circle cx=${18 + c * 14.8 + (r % 2) * 5} cy=${196 + r * 11.5} r=${2.2 + (n % 2) * .8} fill=${fill}/>`);
  }
  return html`<svg class="vs-back" viewBox="0 0 844 390" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <linearGradient id="vs-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f6fc0"/><stop offset=".55" stop-color="#8cc4ee"/></linearGradient>
    <rect width="844" height="390" fill="url(#vs-sky)"/>
    <path d="M0,210Q180,154 390,180T844,168V220H0Z" fill="#74a0bf" opacity=".65"/>
    ${[110, 290, 554, 734].map((x, i) => { const y = i === 0 || i === 3 ? 74 : 92, w = i === 0 || i === 3 ? 34 : 26;
      return html`<g><path d=${`M${x} ${y}V188`} stroke="#64748b" stroke-width="5"/><rect x=${x - w / 2} y=${y - 14} width=${w} height="18" rx="3" fill="#cbd5e1" stroke="#334155" stroke-width="1.8"/></g>`; })}
    <path d="M0 182H844V244H0Z" fill="#cfd7e3"/><path d="M120,162H724L750,184H94Z" fill="#4a5c73"/>
    ${dots}
    <path d="M0 238H320V248H0Z" fill=${colors[0]}/><path d="M320 238H524V248H320Z" fill="#334155"/><path d="M524 238H844V248H524Z" fill=${colors[1]}/>
    <path d="M0 246H844V274H0Z" fill="#b85c4a"/><path d="M0 252H844M0 258H844" stroke="#f8fafc" opacity=".38"/>
    <path d="M0 264H844V390H0Z" fill="#24753f"/>
    ${[0, 2, 4, 6, 8, 10].map(i => html`<path d=${`M${160 + (i - 1) * 52} 264H${160 + i * 52}L${-160 + (i + 1) * 98} 390H${-160 + i * 98}Z`} fill="#2d8a4b"/>`)}
    <path d="M0 266H844M422 266V390M158 266L-48 390M686 266L892 390M0 342H146L204 292H0M844 342H698L640 292H844M304 322a118 34 0 1 0 236 0a118 34 0 1 0-236 0" fill="none" stroke="#f8fafc" stroke-width="2.6" opacity=".88"/>
  </svg>`;
}
