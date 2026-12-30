// 試作（?draw=1）: サクセスモードのシュートを、線を引いて狙う。線の終点がゴールの6分割（aim=行×3+列。撃つ側から見る）、引く速さが種類（速い=強く・ゆっくり=丁寧に）。
// 曲がりは反映しない（エンジンに指定の口がない）。結果の計算は従来の選択と同じ。
import { html, useState, useRef } from './vendor/preact-htm.js';
import { GOAL_HW, GOAL_H } from '../engine/consts.js';

export const DRAW_SHOT = typeof location !== 'undefined' && new URLSearchParams(location.search).get('draw') === '1';
const FAST = 14, SLOW = 6; // m/s（画面上のゴールの大きさに換算した指の速さ）
const BALL = { x: 0, y: 2.1 }, VIEW = { x: -5.6, y: -3.6, w: 11.2, h: 6.4 }; // 座標は m。y は下が正、ゴールラインが 0

export function aimOfPoint(x, y) { // 終点 → aim（枠の外は null）
  if (Math.abs(x) > GOAL_HW || y > 0 || y < -GOAL_H) return null;
  const col = x < -GOAL_HW / 3 ? 0 : x > GOAL_HW / 3 ? 2 : 1, row = -y > GOAL_H / 2 ? 1 : 0;
  return row * 3 + col;
}
export const kindOfSpeed = (v) => (v >= FAST ? 'power' : v <= SLOW ? 'place' : 'normal');

export function DrawShot({ disabled, sel, onShot }) {
  const [line, setLine] = useState([]), [msg, setMsg] = useState('ボールの近くから、狙う所まで指で引く');
  const drawing = useRef(null);
  const at = (e) => { const m = e.currentTarget.getScreenCTM().inverse(); return { x: e.clientX * m.a + e.clientY * m.c + m.e, y: e.clientX * m.b + e.clientY * m.d + m.f, t: e.timeStamp }; };
  const down = (e) => {
    if (disabled) return;
    const p = at(e);
    if (Math.abs(p.x - BALL.x) > 2.2 || Math.abs(p.y - BALL.y) > 1.3) { setMsg('ボールの近くから引いてください'); return; }
    e.currentTarget.setPointerCapture(e.pointerId); drawing.current = [p]; setLine([p]); onShot(null);
  };
  const move = (e) => { if (!drawing.current) return; drawing.current.push(at(e)); setLine([...drawing.current]); };
  const up = () => {
    const d = drawing.current; if (!d) return; drawing.current = null;
    const end = d[d.length - 1], aim = aimOfPoint(end.x, end.y);
    if (aim === null) { setLine([]); setMsg('枠の外です。もう一度引いてください'); onShot(null); return; }
    let len = 0; for (let i = 1; i < d.length; i++) len += Math.sqrt((d[i].x - d[i - 1].x) ** 2 + (d[i].y - d[i - 1].y) ** 2);
    setMsg('引き直すと狙いを変えられます');
    onShot({ aim, kind: kindOfSpeed(len / Math.max(0.03, (end.t - d[0].t) / 1000)) });
  };
  const W = GOAL_HW, H = GOAL_H, third = (2 * W) / 3;
  const cell = sel.aim === undefined ? null : { x: -W + third * (sel.aim % 3), y: sel.aim >= 3 ? -H : -H / 2 };
  return html`<div class="sx-draw" style="flex:1;min-width:0;text-align:center">
    <svg viewBox=${`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} style="width:100%;max-height:48vh;touch-action:none;user-select:none;background:#1b6b36;border-radius:8px" role="img" aria-label="線を引いてシュートを狙う"
      onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>
      <rect x=${-W} y=${-H} width=${2 * W} height=${H} fill="#0b2a18"/>
      ${cell ? html`<rect x=${cell.x} y=${cell.y} width=${third} height=${H / 2} fill="#ffd23f" fill-opacity="0.55"/>` : null}
      ${[1, 2].map((i) => html`<line x1=${-W + third * i} y1=${-H} x2=${-W + third * i} y2="0" stroke="#ffffff55" stroke-width="0.03"/>`)}
      <line x1=${-W} y1=${-H / 2} x2=${W} y2=${-H / 2} stroke="#ffffff55" stroke-width="0.03"/>
      <path d=${`M ${-W} 0 V ${-H} H ${W} V 0`} fill="none" stroke="#fff" stroke-width="0.14"/>
      <line x1=${VIEW.x} y1="0" x2=${-VIEW.x} y2="0" stroke="#ffffffaa" stroke-width="0.05"/>
      ${line.length > 1 ? html`<polyline points=${line.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#ffd23f" stroke-width="0.12" stroke-linecap="round" stroke-linejoin="round"/>` : null}
      <circle cx=${BALL.x} cy=${BALL.y} r="0.32" fill="#fff" stroke="#06100c" stroke-width="0.06"/>
    </svg>
    <p class="muted" aria-live="polite" style="margin:4px 0 0">${msg}</p></div>`;
}
