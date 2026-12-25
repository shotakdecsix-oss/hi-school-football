// 試合前の「VS紹介」の表示（高校・サクセス・Jリーグで共通）。表示だけで、試合の入力・保存には含めない。
// info = { title, reward, sides: [{ name, kit（着るユニ）, player: faceOf の人＋no・label / null, emblem（高校の校章）か mark（クラブの色の印 {color, round}） }] }
import {html,useEffect,useRef} from './vendor/preact-htm.js';
import {faceFeatures} from '../data/faceparts.js';
import {japanWcFaceParts} from '../data/japanWcFaceParts.js';
import {Emblem} from './emblem.js';
import {Face,moodOf} from './portrait.js';
import {onAccent} from './onAccent.js';

export const VS_MS = 2400; // 代表の対戦紹介と同じ長さ

const SHIRT = 'M46 61L66 57H94L114 61L146 86L127 101L114 87V121H46V87L33 101L14 86Z';
function Bust({player, kit, id}) {
  const {shirt, pat, sub} = kit, ink = onAccent(shirt);
  return html`<svg class="vs-bust" viewBox="0 0 160 124" role="img" aria-label=${`${player.label} 背番号${player.no ?? ''}`}>
    <clipPath id=${id}><path d=${SHIRT}/></clipPath>
    <path d=${SHIRT} fill=${shirt}/>
    ${pat && sub ? html`<g clip-path=${`url(#${id})`} fill=${sub}>${pat === 'h' ? [70, 90, 110].map(y => html`<rect x="0" y=${y} width="160" height="10"/>`)
      : pat === 'v' ? [30, 54, 78, 102, 126].map(x => html`<rect x=${x} y="50" width="12" height="75"/>`) : html`<rect x="80" y="50" width="80" height="75"/>`}</g>` : null}
    <path d=${SHIRT} fill="none" stroke="#241c16" stroke-width="2.8" stroke-linejoin="round"/>
    <text x="80" y="108" text-anchor="middle" font-size="27" font-weight="900" fill=${ink} stroke=${ink === '#FFFFFF' ? '#111827' : '#ffffff'} stroke-width="2.6" paint-order="stroke">${player.no ?? ''}</text>
    <g transform="translate(44.8 -1) scale(1.47)"><${Face} features=${faceFeatures(player.face.seed,japanWcFaceParts(player.id))} smile=${moodOf(player)}/></g>
  </svg>`;
}

// 画面のどこを押しても飛ばせる。押さなければ VS_MS で閉じる。
export function VsIntro({info, onDone}) {
  const done = useRef(onDone), root = useRef(null);
  done.current = onDone;
  useEffect(() => {
    root.current?.focus();
    const t = setTimeout(() => done.current(), VS_MS);
    return () => clearTimeout(t);
  }, []);
  return html`<div class="vs-intro" ref=${root} tabindex="-1" role="dialog" aria-label="試合前の対戦紹介" onClick=${() => done.current()} onKeyDown=${e => { if (e.key === 'Escape') done.current(); }}>
    <svg class="vs-back" viewBox="0 0 844 390" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path class="vs-turf" d="M0 168H844V390H0Z"/>
      <path class="vs-line" d="M0 168H844M0 216H844M0 274H844M0 342H844M180 168L66 390M664 168L778 390M310 242a112 44 0 1 0 224 0a112 44 0 1 0 -224 0"/>
      <path class="vs-split-edge" d="M450 0L394 390"/><path class="vs-split" d="M450 0L394 390"/>
    </svg>
    <div class="vs-top"><p class="vs-title">${info.title}</p>${info.reward ? html`<b class="vs-reward">勝てば ${info.reward}</b>` : null}</div>
    <div class="vs-duel">
      ${info.sides.map((s, i) => html`<div class=${`vs-side vs-side-${i}`}>
        ${s.mark ? html`<i class=${`vs-mark-club${s.mark.round ? ' is-round' : ''}`} style=${{background: s.mark.color}} aria-hidden="true"></i>` : html`<${Emblem} emblem=${s.emblem} size=${56}/>`}
        <b class=${`vs-name${s.name.length >= 14 ? ' is-longer' : s.name.length >= 10 ? ' is-long' : ''}`}>${s.name}</b>
        ${s.player ? html`<${Bust} player=${s.player} kit=${s.kit} id=${`vs-shirt${i}`}/><span class="vs-player">${s.player.label}</span>` : null}
      </div>`)}
      <strong class="vs-mark">VS</strong>
    </div>
    <button type="button" class="primary vs-go" onClick=${e => { e.stopPropagation(); done.current(); }}>試合へ</button>
  </div>`;
}
