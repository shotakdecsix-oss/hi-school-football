// 試合演出（派手版。見本 docs/design/gemini/18_試合演出_v1.html を移植）。表示だけ。試合は止めないので観戦の時間は延びない。
// どの演出もタップで飛ばせる。動きは transform / opacity だけ（実機で重くしない）。
import {html,useState,useEffect,useCallback} from './vendor/preact-htm.js';
import {Portrait} from './portrait.js';
import {onAccent,luminance} from './onAccent.js';
import {playGoalSound,playCrowdSound} from './crowdSound.js';
import {FX_MS,enqueueFx} from './matchFxScenes.js';
import {wornKit} from '../data/kits.js';
import {GOAL_DELAY_MS} from './goalTiming.js';

let serial = 0;
export function useFxQueue() {
  const [queue, setQueue] = useState([]);
  useEffect(() => { if (!queue.length) return; const t = setTimeout(() => setQueue(q => q.slice(1)), FX_MS[queue[0].kind] + (['goal','concede'].includes(queue[0].kind) ? GOAL_DELAY_MS : 0)); return () => clearTimeout(t); }, [queue[0]?.id]);
  const push = useCallback(items => { if (items.length) { const list = items.map(s => ({...s, id: ++serial})); setQueue(q => enqueueFx(q, list)); } }, []);
  return {queue, push, skip: useCallback(() => setQueue(q => q.slice(1)), []), clear: useCallback(() => setQueue([]), [])};
}

const HEX = /^#[0-9a-f]{6}$/i;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (h, to, k) => '#' + rgb(h).map((v, i) => Math.round(v + (rgb(to)[i] - v) * k).toString(16).padStart(2, '0')).join('');
// チーム色。大きな面（白い文字が載る）は明るい色を暗くし、見出しの色は暗い色を明るくする
function sideVars(prefix, color) {
  const deep = luminance(color) > .3 ? mix(color, '#000000', .45) : color;
  const light = luminance(color) < .25 ? mix(color, '#ffffff', .55) : color;
  return `--${prefix}:${color};--${prefix}-on:${onAccent(color)};--${prefix}-rgb:${rgb(deep).join(',')};--${prefix}-light:${light};--${prefix}-deep:${deep};`;
}
function scaleNow() {
  const v = globalThis.visualViewport, w = v?.width ?? innerWidth, h = v?.height ?? innerHeight;
  return Math.min(1.6, w / 844, h / 390);
}
function useScale() {
  const [s, set] = useState(scaleNow);
  useEffect(() => { const f = () => set(scaleNow()); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  return s;
}

const ARROWS = html`<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><path d="M5 11H24L18 5M27 21H8l6 6" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const LINES = html`<svg class="mfx-lines" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">${[14, 36, 61, 88, 119, 143, 168, 187].map((y, i) => html`<path d=${`M${(i * 67) % 150} ${y}h${120 + (i * 41) % 130}`} stroke="#fff" stroke-width=${i % 3 ? 1 : 2.5}/>`)}</svg>`;
const Face = ({p, size, cls, colors, mood}) => html`<div class=${`mfx-face ${cls || ''}`}><${Portrait} player=${p.face} size=${size} mood=${mood} kit=${wornKit(colors, p.side, p.gk)}/></div>`;

// scene は matchFxScenes.js の形。load は支配率を読む関数（ハーフタイム・終了）
export function MatchFx({scene, names, colors, onSkip, load}) {
  const scale = useScale();
  const [readyId, setReady] = useState(null);
  const ready = !!scene && readyId === scene.id;
  useEffect(() => {
    setReady(null);
    if (!scene) return;
    const delay = scene.kind === 'goal' || scene.kind === 'concede' ? GOAL_DELAY_MS : 0;
    if (!delay) { setReady(scene.id); return; }
    const timer = setTimeout(() => setReady(scene.id), delay);
    return () => clearTimeout(timer);
  }, [scene?.id]);
  useEffect(() => {
    if (!ready || scene?.kind !== 'goal' && scene?.kind !== 'concede') return;
    const goal = playGoalSound(), crowd = playCrowdSound();
    return () => { goal?.(); crowd?.(); };
  }, [scene?.id, ready]);
  if (!scene || !ready) return null;
  const color = k => HEX.test(colors?.[k]?.shirt || '') ? colors[k].shirt : ['#1f70ff', '#d93048'][k];
  const k = scene.team ?? 0;
  // --c はその出来事のチーム、--h/--a は自校・相手
  const vars = sideVars('h', color(0)) + sideVars('a', color(1)) + sideVars('c', color(k)) + `--mfx-s:${scale}`;
  const skip = e => { e.stopPropagation(); onSkip(); };
  const Body = BODY[scene.kind];
  return html`<div key=${scene.id} class=${`mfx mfx-k-${scene.kind}${k === 0 ? ' mfx-own' : ' mfx-opp'}`} style=${vars} role="status" onClick=${skip} aria-label="試合の演出（タップで飛ばす）">
    <${Body} s=${scene} names=${names} colors=${colors} load=${load}/></div>`;
}

const Stage = ({children}) => html`<div class="mfx-safe"><div class="mfx-stage">${children}</div></div>`;
function Kickoff({s, names}) {
  return html`<${Stage}><div class="mfx-ko"><div class="mfx-ko-bg"><div class="mfx-ko-left"><span>${names[0]}</span></div><div class="mfx-ko-right"><span>${names[1]}</span></div></div>
    <div class="mfx-ko-center"><div><small>${s.half === 2 ? 'SECOND HALF' : 'FIRST HALF'}</small><b>KICK OFF</b><em>${s.line}</em></div></div></div><//>`;
}
function Chance({s, names, colors}) {
  return html`<${Stage}><div class="mfx-chance mfx-hit"><div class="mfx-chance-bg">${LINES}<span class="mfx-bgnum">${s.no}</span></div>
    <${Face} colors=${colors} p=${s} size=${158} cls="mfx-chance-face"/>
    <div class="mfx-chance-body"><span class="mfx-tag">${s.team === 0 ? 'BIG CHANCE' : 'PINCH'}</span><div class="mfx-name">${s.name}</div>
      <span class="mfx-meta">${names[s.team]} #${s.no}</span><span class="mfx-meta">${s.line}</span></div></div><//>`;
}
function Goal({s, names, colors}) {
  return html`<${Stage}>${LINES}<div class="mfx-bgword">GOAL! GOAL! GOAL!</div><div class="mfx-stripe-top"></div><div class="mfx-stripe-bot"></div>
    <div class="mfx-goal-content"><${Face} colors=${colors} p=${s} size=${224} mood=${s.ownGoal?0:2} cls="mfx-goal-face"/>
      <div class="mfx-goal-info"><div class="mfx-eyebrow">${names[s.team]} — ${s.time}</div><div class="mfx-word">GOAL!!</div>
        <div class="mfx-playerline"><span class="no">#${s.no}</span><span class="name">${s.name}</span></div>
        <div class="mfx-badges">${s.ownGoal ? html`<span class="mfx-chip accent">オウンゴール</span>` : html`<span class="mfx-chip accent">この試合 ${s.count}点目</span>`}
          ${s.assist ? html`<span class="mfx-chip">アシスト：#${s.assist.no} ${s.assist.name}</span>` : null}</div>
        <div class="mfx-telop">${s.line}</div></div>
      <div class="mfx-goal-score"><div><b>${s.score.join(' - ')}</b><small><span>${names[0]}</span><span>VS ${names[1]}</span></small></div></div></div><//>
    `;
}
function Concede({s, names, colors}) {
  return html`<div class="mfx-edge"></div><${Stage}><div class="mfx-concede mfx-hit"><${Face} colors=${colors} p=${s} size=${112}/>
    <div class="mfx-concede-mid"><span class="mfx-eyebrow">CONCEDED / 失点</span><div class="mfx-concede-name">#${s.no} ${s.name}${s.ownGoal ? '（OG）' : ''} <small>(${s.time})</small></div>
      <div class="mfx-concede-score">${names[0]} ${s.score.join(' - ')} ${names[1]}</div><span class="mfx-meta">${s.line}</span></div>
    ${s.keeper ? html`<${Face} colors=${colors} p=${s.keeper} size=${112}/>` : null}</div><//>`;
}
function Card({s, names, colors}) {
  const red = s.kind === 'red';
  return html`<${Stage}><div class=${`mfx-card mfx-hit${red ? ' is-red' : ''}`}><div class="mfx-card-bg"><div class="mfx-hazard"></div></div>
    <div class="mfx-card-stage">${s.second ? html`<div class="mfx-card-dual"><div class="y"></div><div class="r"></div></div>` : html`<div class="mfx-card-single"></div>`}</div>
    <div class="mfx-card-info"><span class="mfx-eyebrow">${red ? 'SENT OFF / 退場' : 'CAUTION / 警告'}</span><div class="mfx-card-name">#${s.no} ${s.name}</div>
      <span class="mfx-meta">${names[s.team]} ／ ${s.time}${!red && s.yellows > 1 ? ` ／ ${s.yellows}枚目` : ''}</span><span class="mfx-meta">${s.line}</span></div>
    <${Face} colors=${colors} p=${s} size=${118} cls="mfx-card-face"/></div><//>`;
}
function Sub({s, names, colors}) {
  const one = s.pairs.length === 1;
  const side = key => html`<div class=${`mfx-swap-panel ${key}`}>${one && key === 'out' ? html`<${Face} colors=${colors} p=${s.pairs[0].out} size=${112}/>` : null}
    <div class="mfx-swap-meta"><span class="mfx-swap-tag">${key === 'out' ? '▼ OUT / 交代アウト' : '▲ IN / 交代イン'}${key === 'out' && one && s.pairs[0].injury ? html`<i>負傷</i>` : null}</span>
      ${s.pairs.map(p => html`<span class="mfx-swap-name">#${p[key].no} ${p[key].name}${key === 'out' && !one && p.injury ? html`<i>負傷</i>` : null}</span>`)}
      <span class="mfx-meta">${key === 'out' ? names[s.team] : s.line}</span></div>
    ${one && key === 'in' ? html`<${Face} colors=${colors} p=${s.pairs[0].in} size=${112}/>` : null}</div>`;
  return html`<${Stage}><div class="mfx-swap mfx-hit">${side('out')}<div class="mfx-swap-badge">${ARROWS}<span>SUB</span></div>${side('in')}</div><//>`;
}
function Result({s, names, load}) {
  const ft = s.kind === 'ft', [poss, setPoss] = useState(null);
  useEffect(() => { let on = true; load?.()?.then(v => { const sum = v?.poss?.[0] + v?.poss?.[1]; if (on && sum) setPoss(Math.round(v.poss[0] / sum * 100)); }).catch(() => {}); return () => { on = false; }; }, []);
  const badge = {win: ['WIN', ''], lose: ['LOSE', 'lose'], draw: ['DRAW', 'draw']}[s.outcome];
  return html`<${Stage}><div class=${`mfx-result mfx-hit ${ft ? 'is-ft' : 'is-ht'}`}><div class="mfx-sheen"></div>
    <div class="mfx-res-top"><span class="mfx-eyebrow">${ft ? 'FULL TIME / 試合終了' : 'HALF TIME / 前半終了'}</span>${ft && badge ? html`<span class=${`mfx-res-badge ${badge[1]}`}>${badge[0]}</span>` : null}</div>
    <div class="mfx-res-row"><div class="mfx-res-team"><i class="home"></i><span>${names[0]}</span></div>
      <div class="mfx-res-score"><span>${s.score[0]}</span><em>-</em><span>${s.score[1]}</span></div>
      <div class="mfx-res-team right"><span>${names[1]}</span><i class="away"></i></div></div>
    ${s.pk ? html`<div class="mfx-res-pk">PK ${s.pk.join(' - ')}</div>` : null}
    ${s.line ? html`<div class="mfx-res-line">${s.line}</div>` : null}
    <div class="mfx-res-stats"><span>支配率 ${poss ?? '—'}${poss === null ? '' : '%'}</span><div class="mfx-bar">${poss === null ? null : html`<div style=${`width:${poss}%`}></div>`}</div><span>シュート ${s.shots.join(' - ')}</span></div></div><//>`;
}
const BODY = {kickoff: Kickoff, chance: Chance, goal: Goal, concede: Concede, yellow: Card, red: Card, sub: Sub, ht: Result, ft: Result};
