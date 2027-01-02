// サクセスモードの「プレーする」: シュートを、線を引いて狙う。線の終点がゴールの6分割（aim=行×3+列。撃つ側から見る）、引く速さが種類（速い=強く・ゆっくり=丁寧に）。
// 曲がりは反映しない（エンジンに指定の口がない）。結果の計算は従来の選択と同じ。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { GOAL_HW, GOAL_H } from '../engine/consts.js';

const FAST = 14, SLOW = 6; // m/s（画面上のゴールの大きさに換算した指の速さ）
export function aimOfPoint(x, y) { // ゴールの面の終点（x=撃つ側から見た右が正、y=上が負）→ aim（枠の外は null）
  if (Math.abs(x) > GOAL_HW || y > 0 || y < -GOAL_H) return null;
  const col = x < -GOAL_HW / 3 ? 0 : x > GOAL_HW / 3 ? 2 : 1, row = -y > GOAL_H / 2 ? 1 : 0;
  return row * 3 + col;
}
// 線の終点（ピッチの y・高さ h）→ aim。gs = 攻める向き。撃つ側から見た左は y×gs が正の側（engine の aimPlan の列0と同じ）。枠の外は端の升に寄せる
export const aimOfLine = (y, h, gs) => aimOfPoint(Math.max(-GOAL_HW, Math.min(GOAL_HW, -y * gs)), -Math.max(0, Math.min(GOAL_H, h)));
export const kindOfSpeed = (v) => (v >= FAST ? 'power' : v <= SLOW ? 'place' : 'normal');

// 線の速さ（画面の幅/秒）: これより速ければ「速い」、SLOW_PX 以下は「ゆっくり」
const FAST_PX = 1.1, SLOW_PX = 0.45;

// ---- パス・ドリブル: ピッチの縮図の上で、主人公から線を引く（座標は縮図の m。右が攻める向き） ----
const dist = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
export const FAST_FIELD = 1.25; // 縮図の幅の何倍/秒より速ければ「速い」（パス=浮き球）
// 線の終点 → パス。mates: [{ to, x, y, kinds: [{ kind, p }] }]。終点の近く（4m）は足元、味方より前寄りの先はスペース、速ければ浮き球。当てはまる受け手が無ければ null
export function passFromLine(end, mates, fast) {
  let best = null, bd = 1e9;
  for (const t of mates) { // スペースへのパスは味方より前を狙うので、前側（終点が右）の距離は半分に数える
    const d = dist(end, t) * (end.x > t.x ? 0.7 : 1); if (d < bd) { bd = d; best = t; }
  }
  if (!best || bd > 12) return null;
  const want = fast ? 'lob' : dist(end, best) <= 4 ? 'foot' : 'space', has = (k) => best.kinds.some((q) => q.kind === k);
  const kind = has(want) ? want : best.kinds.reduce((a, b) => (b.p > a.p ? b : a)).kind;
  return { aim: best.to, kind };
}
// 試合画面の座標の窓口。3D は view3d、2D はピッチの SVG（真上から）。どちらも client 座標を使う
export function surface(el) {
  const v = window.view3d, cv = el.closest('.match-pitch')?.querySelector('.pitch3d canvas');
  const inside = (box, p) => { if (!p) return false; const r = box.getBoundingClientRect(); return p[0] >= r.left && p[0] <= r.right && p[1] >= r.top && p[1] <= r.bottom; };
  if (v && cv) return { is3d: true, inView: (x, y) => inside(cv, v.screenAt(x, y, 1)), ground: (x, y) => v.pickPlane(x, y), goal: (x, y, gx) => v.pickPlane(x, y, gx), screen: (x, y, h) => v.screenAt(x, y, h), cam: (c) => v.setDrawCam(c) };
  const svg = el.closest('.match-pitch')?.querySelector(':scope > svg[viewBox]');
  if (!svg) return null;
  const m = svg.getScreenCTM(), inv = m.inverse();
  return { is3d: false, inView: (x, y) => inside(svg, [x * m.a + y * m.c + m.e, x * m.b + y * m.d + m.f]), ground: (x, y) => ({ x: x * inv.a + y * inv.c + inv.e, y: x * inv.b + y * inv.d + inv.f }), goal: null, screen: (x, y) => [x * m.a + y * m.c + m.e, x * m.b + y * m.d + m.f], cam: () => {} };
}
// 主人公のまわりを回るカメラ。yaw: 見る向き（ピッチの座標の角度）、pitch: 見下ろす角度、dist: 離れる距離
export function orbitCam(hero, { yaw, pitch, dist }) {
  const ux = Math.cos(yaw), uy = Math.sin(yaw), tx = hero.x + ux * 4, ty = hero.y + uy * 4, flat = Math.cos(pitch) * dist;
  return { px: tx - ux * flat, py: Math.sin(pitch) * dist + 0.5, pz: ty - uy * flat, lx: tx, ly: 0.5, lz: ty, fov: 52 };
}
// カメラ c（orbitCam の形）で、ピッチの点 (x, y)・高さ h が画面（縦横比 aspect）の中に入るか。端の余白は名札のぶん
export function inCam(c, x, y, aspect, h = 1) {
  const f = [c.lx - c.px, c.ly - c.py, c.lz - c.pz], fl = Math.hypot(...f), rl = Math.hypot(f[0], f[2]) || 1;
  const d = [x - c.px, h - c.py, y - c.pz], n = f.map((v) => v / fl), r = [-f[2] / rl, 0, f[0] / rl];
  const u = [r[1] * n[2] - r[2] * n[1], r[2] * n[0] - r[0] * n[2], r[0] * n[1] - r[1] * n[0]];
  const dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], z = dot(n), t = Math.tan((c.fov * Math.PI) / 360) * z;
  return z > 0 && Math.abs(dot(r)) <= t * aspect * 0.9 && Math.abs(dot(u)) <= t * 0.85;
}
// パスの候補が2人以上画面の外なら、主人公を残したまま、いちばん多く入る所まで引いて見下ろす。足りていれば view をそのまま返す
export function fitPassCam(hero, view, mates, aspect) {
  const out = (v) => { const c = orbitCam(hero, v); return inCam(c, hero.x, hero.y, aspect) ? mates.filter((t) => !inCam(c, t.x, t.y, aspect)).length : Infinity; };
  let best = view, n = out(view);
  if (n < 2) return view;
  for (let i = 1; i <= 20 && n > 0; i++) {
    const k = i / 20, v = { yaw: view.yaw, pitch: view.pitch + Math.max(0, 1.2 - view.pitch) * k, dist: view.dist + Math.max(0, 100 - view.dist) * k }, m = out(v);
    if (m < n) { best = v; n = m; }
  }
  return best;
}
// 線を引いたあと、結果が出るまで同じ視点を保つ（3D のみ。2D では何もしない）
export function HoldCam({ cam }) {
  useEffect(() => {
    const set = () => window.view3d?.setDrawCam(cam);
    set(); const t = setInterval(set, 150);
    return () => { clearInterval(t); window.view3d?.setDrawCam(null); };
  }, [cam]);
  return null;
}
// 操作中のカメラ: 主人公の後ろ back m・高さ up m から、向き（ux,uy）の ahead m 先を見る
export function behindCam(hero, ux, uy, back, up, ahead, fov) {
  return { px: hero.x - ux * back, py: up, pz: hero.y - uy * back, lx: hero.x + ux * ahead, ly: 0.5, lz: hero.y + uy * ahead, fov };
}

export const RING = 30; // 主人公の丸の半径 (px)。ここから引き始め、ここへ戻して離すと取り消し

// 線を引く指の動き（DOM に触らない）。decide(点の列, 速さ, surface) が予告を返し、離した時は最後に出した予告そのものを返す（予告と結果が食い違わない）。
// 丸の中へ戻っていれば { cancel: true, back: 一度丸を出たか }
export function lineGesture(decide, { start, width }) {
  const pts = [];
  let last = null, out = false;
  const speed = () => { let len = 0; for (let i = 1; i < pts.length; i++) len += dist(pts[i], pts[i - 1]); const v = len / Math.max(0.03, (pts[pts.length - 1].t - pts[0].t) / 1000) / (width || 1); return v >= FAST_PX ? 'fast' : v <= SLOW_PX ? 'slow' : 'mid'; };
  const move = (p) => {
    if (pts.length && dist(p, pts[pts.length - 1]) < 3) return last; // 指を止めている間の震えは数えない
    pts.push(p);
    const inside = dist(p, start) <= RING; if (!inside) out = true;
    return (last = inside ? { cancel: true, back: out } : decide(pts.slice(), speed()));
  };
  return { pts, move, down: move, up: (p) => (pts.length < 2 ? move(p) : last) };
}

// 試合画面の上に重ねる、線を引く層。from: 引き始める所（ピッチの座標）。view があるときは、丸の外を触ると視点を動かす。
// decide(点の列, 速さ, surface) → 予告 { text, cancel?, ok? }。marks(screen, 予告, surface): 目印の SVG。onPreview(予告)・onCommit(予告)
export function DrawLayer({ from, camera, view, marks, decide, onPreview, onCommit }) {
  const el = useRef(null), surf = useRef(null), drawing = useRef(null), fingers = useRef(new Map()), cam = useRef(camera);
  cam.current = camera;
  const [line, setLine] = useState([]), [plan, setPlan] = useState(null), [, setBeat] = useState(0), [msg, setMsg] = useState('');
  const show = (p) => { setPlan(p); onPreview?.(p); };
  const clear = () => { drawing.current = null; setLine([]); show(null); };
  useEffect(() => {
    const tick = () => { if (!el.current) return; surf.current = surface(el.current); if (surf.current && cam.current) surf.current.cam(cam.current); setBeat((n) => n + 1); };
    tick(); const t = setInterval(tick, 150), t2 = setTimeout(tick, 120);
    return () => { clearInterval(t); clearTimeout(t2); surf.current?.cam(null); };
  }, []);
  useEffect(() => { clear(); setMsg(''); }, [!!view]);
  if (surf.current && camera) surf.current.cam(camera);
  const box = el.current?.getBoundingClientRect(), s = surf.current;
  const screen = (x, y, h = 0) => { const p = s?.screen(x, y, h); return p && box ? [p[0] - box.left, p[1] - box.top] : null; };
  screen.width = box?.width; // 目印の文字が画面の外へ出ないように使う
  const start = from ? screen(from.x, from.y) : null;
  const at = (e) => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });
  const spread = () => { const [a, b] = [...fingers.current.values()]; return b ? Math.max(20, dist(a, b)) : 0; };
  const down = (e) => {
    const p = at(e);
    if (drawing.current) return; // 引いている間の別の指は無視
    const onRing = start && !fingers.current.size && Math.hypot(p.x - box.left - start[0], p.y - box.top - start[1]) <= RING;
    if (!onRing) {
      if (view) { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, p); setMsg(''); }
      else setMsg('光っている丸から引いてください');
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const g = lineGesture((pts, speed) => decide(pts, speed, surf.current), { start: { x: start[0] + box.left, y: start[1] + box.top }, width: box.width });
    drawing.current = { id: e.pointerId, g }; setMsg(''); show(g.down(p)); setLine([p]);
  };
  const move = (e) => {
    const prev = fingers.current.get(e.pointerId);
    if (view && prev) {
      const before = spread(), p = at(e); fingers.current.set(e.pointerId, p);
      if (fingers.current.size === 1) view({ dx: p.x - prev.x, dy: p.y - prev.y, zoom: 1 });
      else if (before) view({ dx: 0, dy: 0, zoom: spread() / before });
      return;
    }
    const d = drawing.current; if (!d || d.id !== e.pointerId) return;
    show(d.g.move(at(e))); setLine(d.g.pts.slice());
  };
  const up = (e) => {
    fingers.current.delete(e.pointerId);
    const d = drawing.current; if (!d || d.id !== e.pointerId) return;
    const result = d.g.up(at(e)); clear();
    if (result?.cancel) return; // 取り消し（何も記録しない）
    if (!result?.ok) setMsg(`${result?.text || 'そこは選べません'}。もう一度引いてください`);
    else onCommit(result);
  };
  const cancel = plan?.cancel, text = cancel ? (plan.back ? '離すと取り消し' : '') : plan ? plan.text : msg;
  return html`<svg ref=${el} class="sx-drawlayer" style="position:absolute;inset:0;width:100%;height:100%;z-index:15;touch-action:none;user-select:none" onClick=${(e) => e.stopPropagation()}
    onWheel=${(e) => view?.({ dx: 0, dy: 0, zoom: e.deltaY < 0 ? 1.1 : 0.9 })} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${(e) => { fingers.current.delete(e.pointerId); clear(); }}>
    ${line.length > 1 && box && !cancel ? html`<polyline points=${line.map((p) => `${p.x - box.left},${p.y - box.top}`).join(' ')} fill="none" stroke="#ffd23f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.7"/>` : null}
    ${box && s && marks ? marks(screen, cancel ? null : plan, s) : null}
    ${start ? html`<circle cx=${start[0]} cy=${start[1]} r=${RING} fill="#ffd23f" fill-opacity=${cancel && plan.back ? '0.55' : '0.22'} stroke="#ffd23f" stroke-width="3"/>` : null}
    ${text ? html`<text x="50%" y="13%" text-anchor="middle" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke" font-size="15">${text}</text>` : null}
  </svg>`;
}
