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
    <svg viewBox=${`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} style="width:100%;max-height:52vh;touch-action:none;user-select:none;background:#1b6b36;border-radius:8px" role="img" aria-label="線を引いてシュートを狙う"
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
    <p aria-live="polite" style="margin:4px 0 0;color:#f2f7f4">${msg}</p></div>`;
}

// ---- パス・ドリブル: ピッチの縮図の上で、主人公から線を引く（座標は縮図の m。右が攻める向き） ----
const dist = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
export const FAST_FIELD = 1.25; // 縮図の幅の何倍/秒より速ければ「速い」（パス=浮き球）
// 線の終点 → パス。mates: [{ to, x, y, kinds: [{ kind, p }] }]。終点の近く（4m）は足元、味方より前寄りの先はスペース、速ければ浮き球。当てはまる受け手が無ければ null
export function passFromLine(end, mates, fast) {
  let best = null, bd = 1e9;
  for (const t of mates) { // スペースへのパスは味方より前を狙うので、前側（終点が右）の距離は半分に数える
    const d = dist(end, t) * (end.x > t.x ? 0.5 : 1); if (d < bd) { bd = d; best = t; }
  }
  if (!best || bd > 12) return null;
  const want = fast ? 'lob' : dist(end, best) <= 4 ? 'foot' : 'space', has = (k) => best.kinds.some((q) => q.kind === k);
  const kind = has(want) ? want : best.kinds.reduce((a, b) => (b.p > a.p ? b : a)).kind;
  return { aim: best.to, kind };
}
// 線の向き → ドリブルの向き。dirs: [{ aim, x, y }]（縮図の座標の行き先）
export function dribbleFromLine(hero, end, dirs) {
  const l = dist(hero, end); if (l < 3) return null;
  let best = null, bc = -2;
  for (const d of dirs) { const m = dist(hero, d) || 1, c = ((end.x - hero.x) * (d.x - hero.x) + (end.y - hero.y) * (d.y - hero.y)) / (l * m); if (c > bc) { bc = c; best = d; } }
  return best && bc > 0.5 ? { aim: best.aim } : null;
}
// 線を引く操作。start（主人公）の近くから引き始めたときだけ受ける。onEnd(終点, 速いか)
export function useDraw(start, width, onEnd) {
  const [line, setLine] = useState([]), drawing = useRef(null);
  if (!DRAW_SHOT) return { line, handlers: null };
  const at = (e) => { const m = e.currentTarget.getScreenCTM().inverse(); return { x: e.clientX * m.a + e.clientY * m.c + m.e, y: e.clientX * m.b + e.clientY * m.d + m.f, t: e.timeStamp }; };
  const up = () => {
    const d = drawing.current; if (!d) return; drawing.current = null;
    let len = 0; for (let i = 1; i < d.length; i++) len += dist(d[i], d[i - 1]);
    const end = d[d.length - 1];
    if (!onEnd(end, len / Math.max(0.03, (end.t - d[0].t) / 1000) >= FAST_FIELD * width)) setLine([]);
  };
  return { line, handlers: {
    onPointerDown: (e) => { const p = at(e); if (!start || dist(p, start) > 7) return; e.currentTarget.setPointerCapture(e.pointerId); drawing.current = [p]; setLine([p]); },
    onPointerMove: (e) => { if (!drawing.current) return; drawing.current.push(at(e)); setLine([...drawing.current]); },
    onPointerUp: up, onPointerCancel: up } };
}
