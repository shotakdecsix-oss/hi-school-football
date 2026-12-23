// 高校の試合前の「VS紹介」（見本: docs/design/gemini/VS_試合前の紹介_v1.html）。表示だけで、試合の入力・保存には含めない。
import {html,useEffect,useRef} from './vendor/preact-htm.js';
import {schoolDisplayName} from '../sim/coach.js';
import {opponentId,roundLabel,previewOpponent} from '../sim/competitions.js';
import {rivalEmblemOf,emblemOf} from '../data/emblem.js';
import {faceFeatures} from '../data/faceparts.js';
import {competitionTitle} from './competitionTitle.js';
import {importantMatchCue} from './importantMatch.js';
import {Emblem} from './emblem.js';
import {Face,moodOf} from './portrait.js';
import {faceOf} from './cutIn.js';
import {onAccent} from './onAccent.js';

export const VS_MS = 2400; // 代表の対戦紹介と同じ長さ
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;

export function vsInfo(state, fixture, session) {
  const comp = state.comps[fixture.comp], opp = opponentId(state, fixture), own = state.ownSchool;
  const stage = comp.code === 'friendly' || !fixture.round ? '' : comp.kind === 'cup' ? roundLabel(comp, fixture.round) : `第${fixture.round}節`;
  // 紹介する選手: 自校は先発のフィールド選手で能力の平均が一番高い人。相手は「相手」タブの注目選手のうちフィールドの先頭。
  const mine = session.input.teams[0].players.slice(1).sort((a, b) => mean(b.ab) - mean(a.ab))[0];
  const theirs = previewOpponent(state, fixture).notable.find(p => p.pos !== 'GK');
  const side = (school, emblem, player, kit) => ({name: schoolDisplayName(state, school), emblem, kit,
    player: player ? {...faceOf(state.persons, player), no: player.no, label: faceOf(state.persons, player).name.join(' ')} : null});
  return {
    title: [comp.code === 'friendly' ? '練習試合' : competitionTitle(comp.name), stage].filter(Boolean).join(' '),
    reward: importantMatchCue(state, fixture)?.reward || '',
    sides: [side(own, emblemOf(state.schools[own], own), mine, session.colors[0]),
      side(opp, rivalEmblemOf(state.schools[opp], opp), theirs, session.colors[1])]
  };
}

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
    <g transform="translate(44.8 -1) scale(1.47)"><${Face} features=${faceFeatures(player.face.seed)} smile=${moodOf(player)}/></g>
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
    <p class="vs-title">${info.title}</p>
    <div class="vs-duel">
      ${info.sides.map((s, i) => html`<div class=${`vs-side vs-side-${i}`}>
        <${Emblem} emblem=${s.emblem} size=${56}/>
        <b class=${`vs-name${s.name.length >= 14 ? ' is-longer' : s.name.length >= 10 ? ' is-long' : ''}`}>${s.name}</b>
        ${s.player ? html`<${Bust} player=${s.player} kit=${s.kit} id=${`vs-shirt${i}`}/><span class="vs-player">${s.player.label}</span>` : null}
      </div>`)}
      <strong class="vs-mark">VS</strong>
    </div>
    <div class="vs-foot">${info.reward ? html`<b class="vs-reward">勝てば ${info.reward}</b>` : null}
      <button type="button" class="primary vs-go" onClick=${e => { e.stopPropagation(); done.current(); }}>試合へ</button></div>
  </div>`;
}
