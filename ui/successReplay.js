// 場面の再生の画面部品: 場面の絵・採点のゲージ・場面の札・試合中の選択の設定。DOM に触る処理は無い（純粋な描画と計算）。
import { html } from './vendor/preact-htm.js';
import { usePreference } from './preferences.js';
import { LineIcon } from './lineIcon.js';
import { HL, HW } from '../engine/consts.js';
import { KINDS } from '../sim/success/replay.js';

// 自作の線画（24×24）。同じ意味は同じ絵。色だけに頼らず、絵と短い語・▲▼を添える
const PATH = {
  goal: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5 3 2-1 4h-4l-1-4z', assist: 'M4 12h13m-4-4 4 4-4 4M4 7v10', shot: 'M12 3v4m0 10v4M3 12h4m10 0h4M12 12h.01M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z',
  key: 'M7 9a3 3 0 1 0 .01 0M10 12h10m-3 0v3m-3-3v2', tackle: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', lost: 'M5 5l14 14M19 5 5 19',
  conceded: 'M12 3a9 9 0 1 0 .01 0M8.5 9.5h.01m7 0h.01M8 16c2-2.5 6-2.5 8 0', fruit: 'M12 3l2.6 5.6 6 .7-4.4 4.1 1.2 6L12 16.5 6.6 19.4l1.2-6L3.4 9.3l6-.7z',
  red: 'M8 4h8v16H8z', foul: 'M4 20 12 4l8 16zM12 10v4m0 3h.01', og: 'M12 3a9 9 0 1 0 .01 0M9 9l6 6m0-6-6 6', miss_shot: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM4 4l16 16', passmiss: 'M4 12h9m4-4 4 8M17 8l-4 8',
  total: 'M4 19h16M7 16v-4m5 4V6m5 10v-7',
};
export function SceneIcon({ kind, size = 22 }) {
  return html`<svg class="sx-ic" width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${PATH[kind] ?? PATH.total}/></svg>`;
}
const fmt = (n) => n.toFixed(1), sign = (d) => (d > 0.04 ? `▲+${fmt(d)}` : d < -0.04 ? `▼${fmt(d)}` : '±0');
// 採点のゲージ（4〜10）と数字。delta: いまの場面の増減（▲▼つき）
export function RatingHud({ value, delta = 0, final = false }) {
  const w = Math.max(0, Math.min(100, (value - 4) / 6 * 100));
  return html`<div class=${`sx-rate${final ? ' final' : ''}`} role="status" aria-label=${`採点 ${fmt(value)}`}>
    <span class="sx-rate-k">★採点</span><b class="sx-rate-v">${fmt(value)}</b>
    <span class="sx-rate-bar" aria-hidden="true"><i style=${`width:${w}%`}></i><u style="left:50%"></u></span>
    ${Math.abs(delta) > 0.04 ? html`<span class=${`sx-rate-d ${delta > 0 ? 'up' : 'down'}`}>${sign(delta)}</span>` : null}</div>`;
}
// 場面の札: 絵・場面の名前・練習や方針とのつながりの一言
export function BeatCard({ beat }) {
  const k = KINDS[beat.kind], good = beat.delta > 0.04 || (Math.abs(beat.delta) <= 0.04 && k.good);
  return html`<div class=${`sx-beat ${good ? 'good' : 'bad'}${beat.note ? ' linked' : ''}`} role="status"><span class="sx-beat-main"><${SceneIcon} kind=${beat.kind}/><b>${k.label}</b></span>
    ${beat.note ? html`<span class="sx-beat-note"><${SceneIcon} kind="fruit" size=${16}/>${beat.note}${beat.sub ? html`<small>${beat.sub}</small>` : null}</span>` : null}</div>`;
}
// 試合前の選択: 見方（結果だけ／見る／プレーする）と流し方（フル／ハイライト）。「プレーする」は止まる場面で線を引く（success.choice がそのオン・オフ）
export const useChoiceSetting = () => usePreference('success.choice', false, { valid: (v) => typeof v === 'boolean' });
const VIEWS = [['result', '結果だけ'], ['watch', '見る'], ['play', 'プレーする']], LENGTHS = [['full', 'フル'], ['highlight', 'ハイライト']];
export function MatchChoice({ onPlay, children }) {
  const [, setPlay] = useChoiceSetting();
  const [view, setView] = usePreference('success.view', 'watch', { valid: (v) => VIEWS.some(([k]) => k === v) });
  const [len, setLen] = usePreference('success.length', 'highlight', { valid: (v) => LENGTHS.some(([k]) => k === v) });
  const start = () => {
    if (view === 'result') return onPlay('skip');
    setPlay(view === 'play');
    onPlay(len === 'full' ? 'watch' : 'highlight');
  };
  const row = (label, items, value, set, off) => html`<div role="group" aria-label=${label} style="display:flex;gap:6px;margin:4px 0">${items.map(([k, name]) => html`<button style="flex:1" class=${value === k && !off ? 'primary' : ''} aria-pressed=${value === k} disabled=${off} onClick=${() => set(k)}>${name}</button>`)}</div>`;
  return html`${row('見方', VIEWS, view, setView)}${row('試合の流し方', LENGTHS, len, setLen, view === 'result')}
    <div class="sx-next">${children}<button class="primary" onClick=${start}><${LineIcon} name="ball" className="sx-icon"/>試合開始</button></div>`;
}
// 2D: 主人公を追うカメラ。zoom=true で寄る。ピッチの外へ出ない
export function followBox(x, y, zoom) {
  const W = 2 * HL + 8, H = 2 * HW + 8, w = zoom ? 40 : 66, h = w * H / W;
  const cx = Math.max(-HL - 4 + w / 2, Math.min(HL + 4 - w / 2, x)), cy = Math.max(-HW - 4 + h / 2, Math.min(HW + 4 - h / 2, y));
  return `${(cx - w / 2).toFixed(1)} ${(cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
}
