// 試合の3D描画（three.js）。エンジンの内部は見ず、engine/match.js の frame() が返す形（xy・ball・face・own）だけを受け取る。
// 見た目の設定は theme3d.js。エンジンの状態は読むだけで書き換えない（試合の結果に影響しない）。
// 座標: エンジンの (x, y, z高さ) → three の (x, z, y)。体の前は +x 方向（向き h は (cos h, sin h) が (x, z)）。
import * as T from './vendor/three.min.js';
import { HL, HW, GOAL_HW, GOAL_H, PA_D, PA_HW, GA_D, GA_HW, PEN_X, CIRCLE_R, DT, EV, SP } from '../engine/consts.js';
import { THEME, QUALITY, CAMERAS } from './theme3d.js';

const MG = 4; // ピッチの外の余白（m）
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => a - TAU * Math.round(a / TAU);
const lerp = (a, b, u) => a + (b - a) * u;

// ---- 芝とラインのテクスチャ ----
function pitchTexture(px, renderer) {
  const L = 2 * HL, W = 2 * HW, w = px, ppm = w / (L + 2 * MG), h = Math.round(ppm * (W + 2 * MG));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const X = (x) => (x + HL + MG) * ppm, Y = (y) => (y + HW + MG) * ppm;
  g.fillStyle = THEME.turf[0]; g.fillRect(0, 0, w, h);
  const bw = L / 14;
  for (let i = 0; i < 14; i += 2) { g.fillStyle = THEME.turf[1]; g.fillRect(X(-HL + i * bw), 0, bw * ppm + 1, h); }
  g.strokeStyle = THEME.line; g.fillStyle = THEME.line; g.lineWidth = Math.max(0.13 * ppm, 2);
  const arc = (x, y, r, a0, a1) => { g.beginPath(); g.arc(X(x), Y(y), r * ppm, a0, a1); g.stroke(); };
  const dot = (x, y, r) => { g.beginPath(); g.arc(X(x), Y(y), r * ppm, 0, TAU); g.fill(); };
  g.strokeRect(X(-HL), Y(-HW), L * ppm, W * ppm);
  g.beginPath(); g.moveTo(X(0), Y(-HW)); g.lineTo(X(0), Y(HW)); g.stroke();
  arc(0, 0, CIRCLE_R, 0, TAU); dot(0, 0, 0.25);
  for (const e of [-1, 1]) {
    const x0 = e < 0 ? -HL : HL - PA_D, x1 = e < 0 ? -HL : HL - GA_D;
    g.strokeRect(X(x0), Y(-PA_HW), PA_D * ppm, 2 * PA_HW * ppm);
    g.strokeRect(X(x1), Y(-GA_HW), GA_D * ppm, 2 * GA_HW * ppm);
    const sx = e * (HL - PEN_X); dot(sx, 0, 0.25);
    const a = Math.acos((PA_D - PEN_X) / CIRCLE_R); // ペナルティエリアの外へ出る弧
    if (e < 0) arc(sx, 0, CIRCLE_R, -a, a); else arc(sx, 0, CIRCLE_R, Math.PI - a, Math.PI + a);
    for (const sy of [-1, 1]) arc(e * HL, sy * HW, 1, e < 0 ? (sy < 0 ? 0 : -Math.PI / 2) : (sy < 0 ? Math.PI / 2 : Math.PI), e < 0 ? (sy < 0 ? Math.PI / 2 : 0) : (sy < 0 ? Math.PI : 1.5 * Math.PI));
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = Math.min(px >= 2048 ? 4 : 2, renderer.capabilities.getMaxAnisotropy());
  return t;
}

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

// ---- 頂点色つきのパーツを1つにまとめる（選手1人の描画を少なくする）----
function merge(parts) {
  const pos = [], nor = [], col = [], c = new T.Color();
  for (const [geo, hex, x, y, z] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal;
    c.set(hex);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    geo.dispose(); if (g !== geo) g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return out;
}
const cyl = (rt, rb, h) => new T.CylinderGeometry(rt, rb, h, 8);
const shade = (hex, f) => '#' + new T.Color(hex).multiplyScalar(f).getHexString();
// 顔（鼻と目）: 前（+x）を向いていることが分かるように。頭の中心を (0,y0,0) として足す
const face = (skin, y0) => [
  [new T.BoxGeometry(0.05, 0.05, 0.05), shade(skin, 0.8), 0.125, y0 - 0.01, 0],
  [new T.BoxGeometry(0.02, 0.03, 0.07), '#222222', 0.1, y0 + 0.03, -0.05],
  [new T.BoxGeometry(0.02, 0.03, 0.07), '#222222', 0.1, y0 + 0.03, 0.05],
];

// 選手の部品（足の付け根・肩を原点にして垂らす）
function bodyGeo(kit, skin, hair, noHead) { // noHead: 頭を別の部品にする（首振り用）
  const parts = [
    [cyl(0.21, 0.2, 0.28), kit.shorts, 0, 0.86, 0],
    [cyl(0.24, 0.21, 0.56), kit.shirt, 0, 1.26, 0],
  ];
  if (!noHead) parts.push([new T.SphereGeometry(0.125, 8, 6), skin, 0, 1.66, 0], [new T.SphereGeometry(0.135, 8, 5, 0, TAU, 0, Math.PI * 0.55), hair, 0, 1.68, 0], ...face(skin, 1.66));
  return merge(parts);
}
const headGeo = (skin, hair) => merge([ // 首の付け根を原点に
  [new T.SphereGeometry(0.125, 8, 6), skin, 0, 0.10, 0],
  [new T.SphereGeometry(0.135, 8, 5, 0, TAU, 0, Math.PI * 0.55), hair, 0, 0.12, 0],
  ...face(skin, 0.10),
]);
const legGeo = (kit, skin) => merge([
  [cyl(0.075, 0.07, 0.33), skin, 0, -0.165, 0],
  [cyl(0.065, 0.06, 0.41), kit.socks, 0, -0.535, 0],
  [new T.BoxGeometry(0.26, 0.07, 0.12), '#111111', 0.06, -0.765, 0],
]);
const armGeo = (kit, skin) => merge([
  [cyl(0.055, 0.05, 0.24), kit.shirt, 0, -0.12, 0],
  [cyl(0.045, 0.04, 0.3), skin, 0, -0.39, 0],
]);
// 関節あり（膝・肘で2節）の部品。画質「中」は膝、「高」は膝と肘。「低」は上の1本ものを使う
const legUp = (kit, skin) => merge([[cyl(0.075, 0.07, 0.33), skin, 0, -0.165, 0]]);
const legLow = (kit) => merge([
  [cyl(0.065, 0.06, 0.41), kit.socks, 0, -0.205, 0],
  [new T.BoxGeometry(0.26, 0.07, 0.12), '#111111', 0.06, -0.435, 0],
]);
const armUp = (kit) => merge([[cyl(0.055, 0.05, 0.24), kit.shirt, 0, -0.12, 0]]);
const armLow = (skin) => merge([[cyl(0.045, 0.04, 0.3), skin, 0, -0.15, 0]]);

// 観客席（斜面）。地面の2点 p0,p1 から out 方向へ run m 進みながら rise m 上がる
function bank(p0, p1, out, run, rise, mat) {
  const A = [p0[0], 0, p0[1]], B = [p1[0], 0, p1[1]];
  const C = [B[0] + out[0] * run, rise, B[2] + out[1] * run], D = [A[0] + out[0] * run, rise, A[2] + out[1] * run];
  const len = Math.hypot(B[0] - A[0], B[2] - A[2]), hh = Math.hypot(run, rise);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([...A, ...B, ...C, ...D], 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, len / 9, 0, len / 9, hh / 9, 0, hh / 9], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return new T.Mesh(geo, mat);
}

export function createView3D(canvas, opt = {}) {
  const q = QUALITY[clamp(opt.quality | 0, 0, QUALITY.length - 1)];
  const renderer = new T.WebGLRenderer({ canvas, antialias: q.aa, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
  const scene = new T.Scene();
  scene.background = new T.Color(THEME.bg);
  const cam = new T.PerspectiveCamera(40, 1.6, 0.15, 500);
  const L = THEME.light;
  scene.add(new T.HemisphereLight(L.sky, L.ground, L.hemi));
  const sun = new T.DirectionalLight(L.sun, L.sunI);
  sun.position.set(...L.sunPos);
  scene.add(sun);

  const owned = []; // 後で破棄するもの
  const own = (o) => (owned.push(o), o);

  // 地面・ピッチ
  const ground = new T.Mesh(own(new T.PlaneGeometry(420, 320)), own(new T.MeshBasicMaterial({ color: THEME.ground })));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.04;
  scene.add(ground);
  const pt = own(pitchTexture(q.tex, renderer));
  const pitch = new T.Mesh(own(new T.PlaneGeometry(2 * HL + 2 * MG, 2 * HW + 2 * MG)), own(new T.MeshBasicMaterial({ map: pt })));
  pitch.rotation.x = -Math.PI / 2;
  scene.add(pitch);

  // 観客席（画質 中以上）
  if (q.stands) {
    const crowd = own(canvasTex(128, 64, (g, w, h) => {
      g.fillStyle = '#2b353c'; g.fillRect(0, 0, w, h);
      let s = 7;
      const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff);
      for (let i = 0; i < 420; i++) { const x = rnd() % w, y = rnd() % h; g.fillStyle = THEME.crowd[rnd() % THEME.crowd.length]; g.fillRect(x, y, 5, 5); }
    }, true));
    const cm = own(new T.MeshBasicMaterial({ map: crowd, color: '#d6d6d6', side: T.DoubleSide }));
    const X0 = HL + MG, Z0 = HW + MG;
    for (const s of [-1, 1]) {
      scene.add(bank([-X0 - 12, s * Z0], [X0 + 12, s * Z0], [0, s], 12, 10, cm));
      scene.add(bank([s * X0, -Z0 - 12], [s * X0, Z0 + 12], [s, 0], 12, 10, cm));
    }
  }

  // ゴール・コーナーフラッグ
  const postM = own(new T.MeshLambertMaterial({ color: THEME.post }));
  const netTex = own(canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); }, true));
  const netM = own(new T.MeshBasicMaterial({ map: netTex, transparent: true, opacity: THEME.net, side: T.DoubleSide, depthWrite: false }));
  const pg = own(new T.CylinderGeometry(0.06, 0.06, 1, 6));
  const bar = (x, y, z, len, rx) => { const m = new T.Mesh(pg, postM); m.position.set(x, y, z); m.scale.set(1, len, 1); m.rotation.x = rx; scene.add(m); };
  const net = (w, h, x, y, z, rx, ry) => { // ネット（1面）。格子は 0.8m ごと
    const g = own(new T.PlaneGeometry(w, h)), m = new T.Mesh(g, netM), uv = g.attributes.uv.array;
    for (let i = 0; i < uv.length; i++) uv[i] *= (i % 2 ? h : w) / 0.8;
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); scene.add(m);
  };
  const GD = 2; // ネットの奥行
  for (const e of [-1, 1]) {
    const x = e * HL;
    bar(x, GOAL_H / 2, -GOAL_HW, GOAL_H, 0); bar(x, GOAL_H / 2, GOAL_HW, GOAL_H, 0); // ポスト
    bar(x, GOAL_H, 0, 2 * GOAL_HW, Math.PI / 2); // クロスバー
    net(2 * GOAL_HW, GOAL_H, x + e * GD, GOAL_H / 2, 0, 0, Math.PI / 2); // 背面
    net(GD, GOAL_H, x + e * GD / 2, GOAL_H / 2, -GOAL_HW, 0, 0); net(GD, GOAL_H, x + e * GD / 2, GOAL_H / 2, GOAL_HW, 0, 0); // 側面
    net(GD, 2 * GOAL_HW, x + e * GD / 2, GOAL_H, 0, -Math.PI / 2, 0); // 屋根
  }
  const flagM = own(new T.MeshBasicMaterial({ color: '#ffd23a' }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pole = new T.Mesh(own(new T.CylinderGeometry(0.03, 0.03, 1.5, 5)), postM); pole.position.set(sx * HL, 0.75, sz * HW);
    const flag = new T.Mesh(own(new T.ConeGeometry(0.2, 0.4, 3)), flagM); flag.position.set(sx * HL - sx * 0.2, 1.35, sz * HW); flag.rotation.z = sx * Math.PI / 2;
    scene.add(pole, flag);
  }

  // 選手
  const bodyM = own(new T.MeshLambertMaterial({ vertexColors: true }));
  const blobG = own(new T.CircleGeometry(0.6, 12)), blobM = own(new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
  const JT = q.joints | 0; // 0=関節なし 1=膝 2=膝と肘
  const mkFigure = (kit, skin, hair, ph) => { // 人形1体（選手・審判共通）
    const root = new T.Group(), body = new T.Group();
    root.add(body);
    body.add(new T.Mesh(own(bodyGeo(kit, skin, hair, JT >= 1)), bodyM));
    const head = new T.Group(); head.position.set(0, 1.56, 0); body.add(head); // 画質「中」以上は頭が別で、首を振れる
    if (JT >= 1) head.add(new T.Mesh(own(headGeo(skin, hair)), bodyM));
    const limb = (x, y, z, full, up, low, kneeY, joint) => { // 付け根の Group と、その先の関節の Group（関節なしのときは空）
      const g = new T.Group(), j = new T.Group();
      g.position.set(x, y, z);
      if (joint) { g.add(new T.Mesh(own(up()), bodyM)); j.position.set(0, kneeY, 0); g.add(j); j.add(new T.Mesh(own(low()), bodyM)); }
      else g.add(new T.Mesh(own(full()), bodyM));
      body.add(g);
      return [g, j];
    };
    const lf = () => legGeo(kit, skin), lu = () => legUp(kit, skin), ll = () => legLow(kit);
    const af = () => armGeo(kit, skin), au = () => armUp(kit), al = () => armLow(skin);
    const [legL, kneeL] = limb(0, 0.78, -0.11, lf, lu, ll, -0.33, JT >= 1), [legR, kneeR] = limb(0, 0.78, 0.11, lf, lu, ll, -0.33, JT >= 1);
    const [armL, elbL] = limb(0, 1.46, -0.3, af, au, al, -0.24, JT >= 2), [armR, elbR] = limb(0, 1.46, 0.3, af, au, al, -0.24, JT >= 2);
    const blob = new T.Mesh(blobG, blobM); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03;
    root.add(blob);
    scene.add(root);
    return { root, body, head, legL, legR, armL, armR, kneeL, kneeR, elbL, elbR, ph, ph0: ph * 2.1, h: 0, om: 0, hy: 0, kick: 0, kickD: 0.3, kickS: 1, kickR: 1, loft: 0, touch: 0, touchR: 1, pose: null, cool: 0, x: 0, z: 0, hSet: false };
  };
  const pl = [];
  for (let i = 0; i < 22; i++) {
    const k = i < 11 ? 0 : 1, gk = i % 11 === 0, kit = gk ? THEME.gk[k] : THEME.kit[k];
    const f = mkFigure(kit, THEME.skin[(i * 7 + 3) % THEME.skin.length], THEME.hair[(i * 5 + 1) % THEME.hair.length], i * 1.3);
    f.h = k ? Math.PI : 0;
    pl.push(f);
  }
  // 審判（エンジンにはいない。見た目だけ。ボールの少し後ろを追い、ファウル・カードの場所へ寄る）
  const ref = mkFigure(THEME.referee, THEME.skin[0], THEME.hair[2], 0);
  ref.px = 0; ref.pz = 8; ref.card = 0; ref.tx = 0; ref.tz = 8; ref.hold = 0;
  const cardM = own(new T.MeshBasicMaterial({ color: '#ffd60a', side: T.DoubleSide }));
  const cardMesh = new T.Mesh(own(new T.BoxGeometry(0.02, 0.3, 0.2)), cardM);
  cardMesh.position.set(0, -0.55, 0); cardMesh.visible = false; ref.armR.add(cardMesh);
  const ring = (c, r0, r1) => { const m = new T.Mesh(own(new T.RingGeometry(r0, r1, 24)), own(new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }))); m.rotation.x = -Math.PI / 2; m.position.y = 0.05; m.visible = false; scene.add(m); return m; };
  const markR = ring(THEME.mark, 0.72, 0.9), pickR = ring(THEME.pick, 0.95, 1.15);

  // ボール
  const BR = 0.11 * THEME.ballScale;
  const ballTex = own(canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = THEME.ball; g.fillRect(0, 0, w, h); g.fillStyle = THEME.ballSpot;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { g.beginPath(); g.arc((i + (j % 2) * 0.5) * w / 6 + 10, (j + 0.5) * h / 3, 8, 0, TAU); g.fill(); }
  }));
  const ball = new T.Mesh(own(new T.SphereGeometry(BR, 12, 8)), own(new T.MeshLambertMaterial({ map: ballTex })));
  scene.add(ball);
  const ballBlob = new T.Mesh(blobG, blobM); ballBlob.rotation.x = -Math.PI / 2; ballBlob.position.y = 0.035; ballBlob.scale.setScalar(0.35);
  scene.add(ballBlob);

  // ---- カメラ・操作 ----
  const st = {
    cam: opt.camera || 'tv', sel: -1, focus: 0, // sel=選んだ選手（-1=ボールを持つ選手に付く）・focus=いま目線の選手
    Ts: { x: 0, z: 0 }, end: 1, uYaw: 0, uPitch: 0, uZoom: 1, snap: true,
    P: new T.Vector3(), Lk: new T.Vector3(), fov: 40,
    bv: [0, 0], lastT: -1, lastBV: [0, 0], lastOwn: -1, evq: [], evN: 0, thr: null, auto: null, curT: 0, rec: [], recT: -1, buf: [], dispT: -1, lastTn: -1, stall: 0, rp: null, rpWait: 0, lastGoal: -1, w: 0, h: 0, lost: false,
  };
  const GUARD_X = 0.8, GUARD_Y = 0.72, gB = new T.Vector3(), gL = new T.Vector3(); // 画面の端から 20%・28% の内側にボールを収める
  const camCfg = () => { // 自動カメラ: 基本は中継、シュートでゴール裏、得点で得点者の追従（演出の間だけ）
    let id = st.cam;
    if (st.rp) id = st.rp.tr < st.rp.goalT - 50 ? 'diag' : 'goal'; // リプレイ: 流れを斜めから、ゴール前はゴール裏から
    else if (id === 'auto') id = st.auto && st.curT < st.auto.until ? st.auto.id : 'tv';
    return CAMERAS.find((c) => c.id === id) || CAMERAS[0];
  };
  const resetUser = () => { st.uYaw = 0; st.uPitch = 0; st.uZoom = 1; };

  const ptr = new Map();
  let pinch0 = 0, zoom0 = 1, moved = 0, t0 = 0, lastTap = 0, tapTimer = 0;
  canvas.style.touchAction = 'none';
  const pdist = () => { const a = [...ptr.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; };
  const onDown = (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 無視 */ }
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptr.size === 1) { moved = 0; t0 = e.timeStamp; }
    if (ptr.size === 2) { pinch0 = pdist(); zoom0 = st.uZoom; moved = 99; }
  };
  const onMove = (e) => {
    const p = ptr.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (ptr.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      st.uYaw -= dx * 0.006;
      st.uPitch += (camCfg().fp ? -dy : dy) * 0.005;
    } else if (ptr.size === 2) st.uZoom = clamp(zoom0 * pdist() / pinch0, 0.3, 4);
  };
  const onUp = (e) => {
    const was = ptr.size;
    ptr.delete(e.pointerId);
    if (was === 1 && moved < 8 && e.timeStamp - t0 < 600) { // タップ（時刻は入力の時刻。描画が遅れても正しく測る）
      const now = e.timeStamp, x = e.clientX, y = e.clientY;
      if (now - lastTap < 450) { clearTimeout(tapTimer); lastTap = 0; resetUser(); } // ダブルタップ: 操作を元に戻す
      else { lastTap = now; const c = nearest(x, y); tapTimer = setTimeout(() => choose(c), 260); } // 選手はタップした瞬間の位置で決める
    }
  };
  const onWheel = (e) => { e.preventDefault(); st.uZoom = clamp(st.uZoom * Math.exp(-e.deltaY * 0.001), 0.3, 4); };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  const onLost = (e) => { e.preventDefault(); st.lost = true; opt.onLost?.(); };
  canvas.addEventListener('webglcontextlost', onLost);

  const v3 = new T.Vector3();
  function nearest(cx, cy) { // 画面上でいちばん近い選手（48px以内。なければ -1）
    const r = canvas.getBoundingClientRect();
    let best = -1, bd = 48 * 48;
    for (let i = 0; i < 22; i++) {
      if (!pl[i].root.visible) continue;
      v3.set(pl[i].x, 1.0, pl[i].z).project(cam);
      if (v3.z > 1) continue;
      const sx = r.left + (v3.x + 1) / 2 * r.width, sy = r.top + (1 - v3.y) / 2 * r.height, d = (sx - cx) ** 2 + (sy - cy) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function choose(best) {
    if (best >= 0) { st.sel = best === st.sel ? -1 : best; opt.onPick?.(st.sel); }
  }

  function resize() {
    const w = canvas.clientWidth | 0, h = canvas.clientHeight | 0;
    if (!w || !h || (w === st.w && h === st.h)) return;
    st.w = w; st.h = h;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }

  // 動き（姿勢）。type: fall=倒れる・celebrate=喜ぶ・dive=GKの飛びつき・header=ヘディング・tackle=スライディング
  function pose(p, type, dur, o) {
    let s = 1;
    if (type === 'dive' && o) { const lat = -(o.bx - p.x) * Math.sin(p.h) + (o.bz - p.z) * Math.cos(p.h); s = lat < 0 ? -1 : 1; }
    else if (type === 'fall') s = p.x * 7 % 2 > 1 ? -1 : 1;
    p.pose = { type, t: 0, dur, s };
  }
  const ease = (k, a, b) => (k < a ? k / a : k < b ? 1 : Math.max(0, 1 - (k - b) / (1 - b))); // 立ち上がり a・保持 b・戻り
  // 首振り: 普段はボールのほうを向く（体の向きから ±63° まで）。ボールを持つ選手・周りを確認している選手（scn が高い）は、左右へ首を振って味方を探す。ボールが足元にあるときは少し下を向く
  function lookHead(p, bx, bz, bh, scn, holder, sdt, sp, t) {
    const dx = bx - p.x, dz = bz - p.z, dist = Math.hypot(dx, dz);
    let tgt = dist > 0.5 ? clamp(wrap(Math.atan2(dz, dx) - p.h), -1.1, 1.1) : 0;
    const scan = holder ? 1 : clamp((scn - 0.4) / 0.6, 0, 1) * 0.7;
    if (scan > 0) tgt = clamp(tgt * (1 - 0.5 * scan) + Math.sin(t * 0.16 + p.ph0) * 0.95 * scan, -1.2, 1.2);
    p.hy += (tgt - p.hy) * (1 - Math.exp(-Math.min(8, sdt * sp * 9)));
    const nod = dist < 3.5 && bh < 0.6 ? 0.32 * (1 - dist / 3.5) : 0.05;
    p.head.rotation.set(0, -p.hy, -nod);
  }
  function runPose(p, spd, sdt, sp, cardUp, vf = spd, vs = 0) {
    // vf=体の向きへの速さ（負=後ろ向きに走る）、vs=横への速さ
    const g = Math.min(sp, 4), run = Math.min(1, spd / 6), moving = spd > 0.3;
    p.ph += sdt * g * (moving ? 6.5 + spd * 1.1 : 0); // 速いほど歩調も速い
    const sA = Math.sin(p.ph), cA = Math.cos(p.ph), dir = vf >= -0.3 ? 1 : -1;
    const amp = moving ? clamp(0.28 + 0.075 * Math.abs(vf) + 0.04 * Math.abs(vs), 0, 0.95) : 0; // 脚の振り幅
    const sw = sA * amp * dir, kmax = moving ? clamp(0.35 + 0.11 * spd, 0, 1.45) : 0; // 膝は、前へ振り出す脚ほど曲げる
    const lat = clamp(vs * 0.07, -0.45, 0.45) * (0.7 + 0.3 * sA); // 横へ動くとき、脚を動く側へ開く
    p.legL.rotation.set(-lat, 0, sw); p.legR.rotation.set(-lat, 0, -sw);
    p.kneeL.rotation.set(0, 0, -(0.06 + kmax * Math.max(0, cA * dir))); p.kneeR.rotation.set(0, 0, -(0.06 + kmax * Math.max(0, -cA * dir)));
    const el = moving ? clamp(0.3 + 0.06 * spd, 0, 1.2) : 0.12; // 肘は走るほど曲げる
    p.armL.rotation.set(0, 0, -sw * 0.8); p.armR.rotation.set(0, 0, sw * 0.8);
    p.elbL.rotation.set(0, 0, el); p.elbR.rotation.set(0, 0, el);
    // 体: 前へ傾く（後ろ向きは反る）・曲がる向き／横へ動く向きへ傾く・走ると上下に弾む
    p.body.rotation.set(clamp(p.om * spd * 0.012 + vs * 0.03, -0.35, 0.35), 0, -clamp(vf * 0.034, -0.15, 0.3));
    p.root.position.y = moving ? Math.abs(sA) * 0.05 * run : 0;
    if (p.cool > 0) p.cool -= sdt;
    if (p.touch > 0) { // ドリブルのタッチ: 足先でボールを前へ小さく押し出す（ボール側の脚）
      p.touch -= sdt * g; const ts = Math.sin((1 - Math.max(0, p.touch) / 0.2) * Math.PI);
      const lg = p.touchR > 0 ? p.legR : p.legL, kn = p.touchR > 0 ? p.kneeR : p.kneeL;
      lg.rotation.z = lg.rotation.z * (1 - ts) + 0.7 * ts; kn.rotation.z = kn.rotation.z * (1 - ts) - 0.25 * ts;
    }
    if (p.kick > 0) { // 蹴る: 振りかぶる → 振り抜く。強さ kickS・蹴る脚 kickR（+1=右）・浮かせる kick は後傾して足を下から入れる
      p.kick -= sdt * g; const S = p.kickS, kq = 1 - Math.max(0, p.kick) / p.kickD, back = 0.35, sp1 = Math.sin(kq * Math.PI);
      const hw = -0.35 - 0.45 * S, hf = 0.6 + 0.9 * S + 0.3 * p.loft;
      const hip = kq < back ? hw * (kq / back) : hw + (kq - back) / (1 - back) * (hf - hw), flex = (1.0 + 0.3 * S) * (kq < back ? kq / back : 1 - (kq - back) / (1 - back));
      const R = p.kickR > 0, kl = R ? p.legR : p.legL, kk = R ? p.kneeR : p.kneeL, sl = R ? p.legL : p.legR, sk = R ? p.kneeL : p.kneeR, ka = R ? p.armR : p.armL, oa = R ? p.armL : p.armR;
      kl.rotation.z = hip; kk.rotation.z = -flex; sl.rotation.z = 0.15 * sp1; sk.rotation.z = -0.35 * sp1;
      oa.rotation.z = 0.8 * sp1; ka.rotation.z = -0.5 * sp1;
      p.body.rotation.z += (0.1 * S + 0.22 * p.loft) * sp1; // 後ろへ反る（正=後傾）
    }
    const q = p.pose;
    if (q) {
      q.t += sdt * g;
      const k = q.t / q.dur;
      if (k >= 1) p.pose = null;
      else if (q.type === 'fall') { const a = ease(k, 0.12, 0.7); p.body.rotation.x = a * 1.45 * q.s; p.root.position.y = a * 0.22; p.legL.rotation.z = p.legR.rotation.z = 0; p.kneeL.rotation.z = p.kneeR.rotation.z = -0.9 * a; p.armL.rotation.z = a * 0.7; p.armR.rotation.z = a * 0.5; }
      else if (q.type === 'celebrate') { p.root.position.y = Math.abs(Math.sin(q.t * 6)) * 0.28 * ease(k, 0.05, 0.85); p.armL.rotation.z = p.armR.rotation.z = 2.8 * ease(k, 0.1, 0.9); p.elbL.rotation.z = p.elbR.rotation.z = 0.5 * ease(k, 0.1, 0.9); p.body.rotation.z = 0.1; p.kneeL.rotation.z = p.kneeR.rotation.z = -0.4 * Math.abs(Math.sin(q.t * 6)); }
      else if (q.type === 'dive') { const a = ease(k, 0.25, 0.75); p.body.rotation.x = a * 1.3 * q.s; p.root.position.y = a * 0.5; p.armL.rotation.z = p.armR.rotation.z = 2.8 * a; p.elbL.rotation.z = p.elbR.rotation.z = 0; p.legL.rotation.z = p.legR.rotation.z = 0.4 * a; p.kneeL.rotation.z = p.kneeR.rotation.z = -0.5 * a; }
      else if (q.type === 'header') { const a = Math.sin(k * Math.PI); p.root.position.y = a * 0.45; p.body.rotation.z = 0.4 * a; p.armL.rotation.z = p.armR.rotation.z = 0.9 * a; p.kneeL.rotation.z = p.kneeR.rotation.z = -0.9 * a; }
      else if (q.type === 'tackle') { const a = Math.sin(k * Math.PI); p.body.rotation.z = 1.0 * a; p.root.position.y = 0.12 * a; p.legR.rotation.z = 1.3 * a; p.kneeR.rotation.z = -0.1 * a; p.legL.rotation.z = -0.3 * a; p.kneeL.rotation.z = -1.5 * a; p.armL.rotation.z = 1.0 * a; p.armR.rotation.z = -0.6 * a; }
      else if (q.type === 'bump') { const a = Math.sin(k * Math.PI); p.body.rotation.x += -q.s * 0.28 * a; p.body.rotation.z += 0.08 * a; if (q.s > 0) { p.armR.rotation.x = -0.6 * a; p.armL.rotation.z += 0.4 * a; } else { p.armL.rotation.x = 0.6 * a; p.armR.rotation.z += 0.4 * a; } p.root.position.y += 0.02 * a; }
      else if (q.type === 'trapF' || q.type === 'trapT' || q.type === 'trapC') { // トラップ: 足の甲・太もも・胸でボールの勢いを殺す
        const a = Math.sin(k * Math.PI), R = q.s > 0, lg = R ? p.legR : p.legL, kn = R ? p.kneeR : p.kneeL;
        if (q.type === 'trapF') { lg.rotation.z = 0.55 * a; kn.rotation.z = -0.5 * a; p.body.rotation.z += 0.06 * a; p.armL.rotation.x = 0.35 * a; p.armR.rotation.x = -0.35 * a; }
        else if (q.type === 'trapT') { lg.rotation.z = 1.25 * a; kn.rotation.z = -1.4 * a; p.body.rotation.z += 0.12 * a; p.armL.rotation.x = 0.7 * a; p.armR.rotation.x = -0.7 * a; }
        else { p.body.rotation.z += 0.38 * a; p.root.position.y += 0.06 * a; p.armL.rotation.x = 0.9 * a; p.armR.rotation.x = -0.9 * a; p.kneeL.rotation.z -= 0.2 * a; p.kneeR.rotation.z -= 0.2 * a; }
      }
    }
    if (cardUp) { p.armR.rotation.z = 3.0; p.elbR.rotation.z = 0; } // 審判がカードを掲げる
  }


  // 先読み: 表示を遅らせた分、バッファに「これから」のコマがある。tick E の出来事を調べて、E の少し前（LD_* tick 前）から動きを始める
  const LA = 6, LD_KICK = 4, LD_TOUCH = 2, LD_TRAP = 4, LD_TACKLE = 5, LD_BUMP = 4;
  const fb = (t) => { const B = st.rp ? st.rp.fr : st.buf; for (let i = B.length - 1; i >= 0 && B[i].t >= t; i--) if (B[i].t === t) return B[i]; return null; }; // リプレイ中は記録（全コマある）から先読み
  const bfs = (E) => { // E の1つ前と E のボールの速さ。無ければ null
    const F0 = fb(E - 2), F1 = fb(E - 1), F2 = fb(E);
    if (!F0 || !F1 || !F2) return null;
    const v1x = (F1.ball[0] - F0.ball[0]) / DT, v1z = (F1.ball[1] - F0.ball[1]) / DT, v2x = (F2.ball[0] - F1.ball[0]) / DT, v2z = (F2.ball[1] - F1.ball[1]) / DT;
    return { F1, F2, v2x, v2z, v2h: (F2.ball[2] - F1.ball[2]) / DT, s1: Math.hypot(v1x, v1z), s2: Math.hypot(v2x, v2z), dv: Math.hypot(v2x - v1x, v2z - v1z) };
  };
  const side = (k, bx, bz) => ((bz - k.z) * Math.cos(k.h) - (bx - k.x) * Math.sin(k.h) >= 0 ? 1 : -1); // 選手の体の右（+1）・左（-1）のどちらにボールがあるか
  function lookKick(E) {
    const o = bfs(E); if (!o || o.dv <= 3.5) return;
    const bx = o.F1.ball[0], bz = o.F1.ball[1]; let bi = -1, bd = 1.6 * 1.6;
    for (let i = 0; i < 22; i++) { const d = (o.F1.xy[2 * i] - bx) ** 2 + (o.F1.xy[2 * i + 1] - bz) ** 2; if (d < bd) { bd = d; bi = i; } }
    if (bi < 0 || pl[bi].pose || pl[bi].kick > 0) return;
    const k = pl[bi], lat = -o.v2x * Math.sin(k.h) + o.v2z * Math.cos(k.h);
    k.kickS = clamp(o.dv / 14, 0.55, 1.35); k.kickD = k.kickS > 1 ? 0.26 : 0.3; k.kickR = lat >= 0 ? 1 : -1; k.loft = clamp((o.v2h - 3) / 5, 0, 1) * (o.s2 > 1 ? 1 : 0);
    k.kick = k.kickD; k.touch = 0;
  }
  function lookTouch(E) { // ドリブルのタッチ: 持っている選手が足元のボールを小さく押し出す
    const o = bfs(E); if (!o || o.dv <= 0.9 || o.dv > 3.5) return;
    const h = o.F1.own; if (h < 0) return;
    const k = pl[h]; if (k.pose || k.kick > 0 || k.touch > 0) return;
    if (Math.hypot(o.F1.xy[2 * h] - o.F1.ball[0], o.F1.xy[2 * h + 1] - o.F1.ball[1]) > 1.3) return;
    k.touch = 0.2; k.touchR = side(k, o.F1.ball[0], o.F1.ball[1]);
  }
  function lookTrap(E) { // 飛んできたボールを受ける: ボールの高さで足の甲・太もも・胸
    const o = bfs(E); if (!o || o.s1 <= 3) return;
    const h = o.F2.own; if (h < 0 || h === o.F1.own || h === 0 || h === 11) return;
    const k = pl[h]; if (k.pose) return;
    const hh = Math.max(o.F1.ball[2], o.F2.ball[2]);
    pose(k, hh > 0.9 ? 'trapC' : hh > 0.3 ? 'trapT' : 'trapF', 0.4); k.pose.s = side(k, o.F2.ball[0], o.F2.ball[1]); k.kick = 0; k.touch = 0;
  }
  function lookTackle(E) { // 相手チームのボールになった → 近ければタックル
    const F1 = fb(E - 1), F2 = fb(E); if (!F1 || !F2) return;
    const a = F2.own; let b = -1; for (let t = E - 1; t >= E - 3 && b < 0; t--) { const F = fb(t); if (F && F.own >= 0) b = F.own; }
    if (a < 0 || b < 0 || (a < 11) === (b < 11) || pl[a].pose) return;
    if ((F2.xy[2 * a] - F2.xy[2 * b]) ** 2 + (F2.xy[2 * a + 1] - F2.xy[2 * b + 1]) ** 2 < 1.8 * 1.8) pose(pl[a], 'tackle', 0.55);
  }
  function lookBump(E) { // 体のぶつかり: 相手チームの外野手どうしが 0.75m 以内へ速く寄る → 当たる側へ体を預け、反動で離れる（エンジンの接触の記録は無いので、位置から見た目だけ）
    const F1 = fb(E - 1), F2 = fb(E); if (!F1 || !F2) return;
    for (let i = 1; i < 11; i++) {
      const a = pl[i]; if (a.pose) continue;
      const ax = F2.xy[2 * i], az = F2.xy[2 * i + 1], px = F1.xy[2 * i], pz = F1.xy[2 * i + 1];
      for (let j = 12; j < 22; j++) {
        const b = pl[j]; if (b.pose) continue;
        const d2 = Math.hypot(ax - F2.xy[2 * j], az - F2.xy[2 * j + 1]);
        if (d2 > 0.75) continue;
        const d1 = Math.hypot(px - F1.xy[2 * j], pz - F1.xy[2 * j + 1]);
        if ((d1 - d2) / DT < 1.5) continue;
        const sa = side(a, F2.xy[2 * j], F2.xy[2 * j + 1]), sb = side(b, ax, az);
        pose(a, 'bump', 0.4); a.pose.s = sa; pose(b, 'bump', 0.4); b.pose.s = sb;
      }
    }
  }
  function lookHeader(E) { // 頭の高さのボール → 近い選手がヘディング
    const o = bfs(E); if (!o || o.F2.ball[2] <= 1.1 || o.s2 <= 2) return;
    for (let i = 1; i < 22; i++) {
      if (i === 11 || pl[i].pose || pl[i].cool > 0) continue;
      if ((o.F2.xy[2 * i] - o.F2.ball[0]) ** 2 + (o.F2.xy[2 * i + 1] - o.F2.ball[1]) ** 2 < 0.9 * 0.9) { pose(pl[i], 'header', 0.55); pl[i].cool = 1; }
    }
  }
  // 1コマ描く。prev・cur = 20Hz の試合のコマ（frame()）、u = その間の割合（0〜1）、dt = 実時間の秒、sp = 再生の速さの倍率
  function draw(prev, cur, u, dt, sp, rp) { // rp: リプレイ中（イベント・検出・記録は使わない）
    resize();
    const sdt = Math.min(dt, 0.1), span = Math.max(1, cur.t - prev.t) * DT; // 2つのコマの間の秒（ビューアは1tick・ゲーム本体は数tick〜早送りで大きく飛ぶ）
    const bx0 = lerp(prev.ball[0], cur.ball[0], u), bz0 = lerp(prev.ball[1], cur.ball[1], u), bh0 = Math.max(0, lerp(prev.ball[2], cur.ball[2], u));
    // 選手
    for (let i = 0; i < 22; i++) {
      const p = pl[i], x0 = prev.xy[2 * i], y0 = prev.xy[2 * i + 1], x1 = cur.xy[2 * i], y1 = cur.xy[2 * i + 1];
      const x = lerp(x0, x1, u), z = lerp(y0, y1, u), vx = (x1 - x0) / span, vz = (y1 - y0) / span, spd = Math.hypot(vx, vz);
      p.x = x; p.z = z;
      let ht = p.h;
      if (cur.face && prev.face) { const d = wrap(cur.face[i] - prev.face[i]); ht = prev.face[i] + d * u; } else if (spd > 0.6) ht = Math.atan2(vz, vx);
      const h0 = p.h;
      if (!p.hSet) { p.h = ht; p.hSet = true; } else p.h += wrap(ht - p.h) * (1 - Math.exp(-Math.min(8, sdt * sp * 14)));
      p.om += (clamp(wrap(p.h - h0) / Math.max(1e-3, sdt * sp), -8, 8) - p.om) * 0.3; // 向きを変える速さ（rad/s）。曲がるとき体を内側へ傾ける
      p.root.position.set(x, 0, z);
      p.root.rotation.y = -p.h;
      runPose(p, spd, sdt, sp, false, vx * Math.cos(p.h) + vz * Math.sin(p.h), -vx * Math.sin(p.h) + vz * Math.cos(p.h));
      lookHead(p, bx0, bz0, bh0, cur.scn ? cur.scn[i] : 0, i === cur.own, sdt, sp, cur.t);
    }
    // ボール
    const bx = lerp(prev.ball[0], cur.ball[0], u), bz = lerp(prev.ball[1], cur.ball[1], u), bh = Math.max(0, lerp(prev.ball[2], cur.ball[2], u));
    st.bx = bx; st.bz = bz; st.bh = bh;
    const bvx = (cur.ball[0] - prev.ball[0]) / span, bvz = (cur.ball[1] - prev.ball[1]) / span, bvh = (cur.ball[2] - prev.ball[2]) / span;
    ball.position.set(bx, bh + BR, bz);
    const bs = Math.hypot(bvx, bvz);
    if (bs > 0.05) { v3.set(bvz, 0, -bvx).normalize(); ball.rotateOnWorldAxis(v3, bs * sdt * Math.min(sp, 4) / BR); }
    if (!rp && st.thr) { // 投げ入れ: ボールが動き出すまで、両手を上げてボールを頭の上に構える
      const q = pl[st.thr.who];
      if (cur.t >= st.thr.until || bs > 2.5) st.thr = null;
      else { q.armL.rotation.z = q.armR.rotation.z = 2.9; q.elbL.rotation.z = q.elbR.rotation.z = 0.3; q.legL.rotation.z = q.legR.rotation.z = 0; q.kneeL.rotation.z = q.kneeR.rotation.z = -0.1; ball.position.set(q.x + Math.cos(q.h) * 0.12, 2.1, q.z + Math.sin(q.h) * 0.12); }
    }
    ballBlob.position.set(bx, 0.035, bz);
    ballBlob.scale.setScalar(0.35 * (1 + bh * 0.12));
    if (cur.t !== st.lastT) { // 1ティックごと（リプレイ中も）。表示は 0.3 秒遅らせてあるので、先のコマを見て、蹴る・止める少し前から動きを始める（先読み）
      if (span < 0.2 && st.lastT >= 0 && cur.t - st.lastT <= 3) {
        for (let c = st.lastT + 1; c <= cur.t; c++) { lookKick(c + LD_KICK); lookTouch(c + LD_TOUCH); lookTrap(c + LD_TRAP); lookTackle(c + LD_TACKLE); lookHeader(c + LD_TACKLE); lookBump(c + LD_BUMP); }
      }
      st.lastT = cur.t;
    }
    // エンジンのイベント（ゴール・セーブ・ファウル・カード）に合わせた動き。再生のコマの時刻に達したら出す
    while (!rp && st.evq.length && st.evq[0][0] <= cur.t + (st.evq[0][1] === EV.SAVE ? 4 : 0)) { // セーブは4tick先読み（飛びつきを前から）
      const e = st.evq.shift();
      if (cur.t - e[0] > 40) continue; // 古いイベント（途中から3Dにしたとき・早送りで過ぎたもの）は出さない
      if (e[1] === EV.RESTART) { // 再開（e[2]=種類・e[3]=蹴る人）。投げ入れは両手で頭の上、コーナー・フリーキック・PKはゴール裏のカメラ、審判は近くへ
        if (e[2] === SP.THROW) st.thr = { who: e[3], until: cur.t + 170 };
        else if (e[2] === SP.CORNER) st.auto = { id: 'goal', until: cur.t + 150, who: -1 };
        else if (e[2] === SP.PEN || e[2] === SP.DFK) st.auto = { id: 'goal', until: cur.t + 200, who: -1 };
        ref.tx = clamp(bx + 4, -HL + 2, HL - 2); ref.tz = clamp(bz + (bz > 0 ? -4 : 4), -HW - 1, HW + 1); ref.hold = 3;
      }
      if (e[1] === EV.SHOT) st.auto = { id: 'goal', until: cur.t + 50, who: -1 };
      if (e[1] === EV.GOAL) { st.lastGoal = e[0]; st.rpWait = 2.8; if (opt.onGoal) opt.onGoal(e[0]); }
      if (e[1] === EV.GOAL && e[3] >= 0) st.auto = { id: 'chase', until: cur.t + 90, who: e[3] };
      if (e[1] === EV.GOAL && !e[5] && e[3] >= 0) pose(pl[e[3]], 'celebrate', 3.6);
      else if (e[1] === EV.SAVE) { const F = fb(e[0]); pose(pl[e[3]], 'dive', 1.2, F ? { bx: F.ball[0], bz: F.ball[1] } : { bx, bz }); }
      else if (e[1] === EV.FOUL) { pose(pl[e[4]], 'fall', 2.2); ref.tx = e[5] + 1.5; ref.tz = e[6] + 3; ref.hold = 4; }
      else if (e[1] === EV.CARD) { ref.card = e[4] === 1 ? 2.4 : -2.4; cardM.color.set(e[4] === 1 ? '#ffd60a' : '#e5231b'); ref.hold = 4; const q = pl[e[3]]; ref.tx = q.x + 1.2; ref.tz = q.z + 2; }
    }
    // 審判
    if (ref.hold > 0) ref.hold -= sdt; else { ref.tx = clamp(bx * 0.95 - 6, -HL + 4, HL - 4); ref.tz = clamp(bz * 0.8 + 9, -HW + 2, HW - 2); }
    { const dx = ref.tx - ref.px, dz = ref.tz - ref.pz, d = Math.hypot(dx, dz), step = Math.min(d, 6.5 * sdt * Math.min(sp, 3));
      let rv = 0; if (d > 0.05) { ref.px += dx / d * step; ref.pz += dz / d * step; rv = step / Math.max(1e-3, sdt * Math.min(sp, 3)); }
      const ht = Math.atan2(bz - ref.pz, bx - ref.px); ref.h = ref.hSet ? ref.h + wrap(ht - ref.h) * (1 - Math.exp(-Math.min(8, sdt * 6))) : ht; ref.hSet = true;
      ref.root.position.set(ref.px, 0, ref.pz); ref.root.rotation.y = -ref.h;
      if (ref.card !== 0) { ref.card -= Math.sign(ref.card) * sdt; if (Math.abs(ref.card) < 0.05) ref.card = 0; }
      cardMesh.visible = ref.card !== 0; if (ref.card) { ref.pose = null; }
      runPose(ref, rv, sdt, sp, ref.card !== 0);
    }
    // 目線の選手
    if (!rp) st.curT = cur.t;
    st.focus = st.sel >= 0 ? st.sel : cur.own >= 0 ? cur.own : st.focus;
    if (st.cam === 'auto' && st.auto && st.auto.who >= 0 && cur.t < st.auto.until) st.focus = st.auto.who;
    markR.visible = cur.own >= 0;
    if (markR.visible) markR.position.set(pl[cur.own].x, 0.05, pl[cur.own].z);
    pickR.visible = st.sel >= 0;
    if (pickR.visible) pickR.position.set(pl[st.sel].x, 0.05, pl[st.sel].z);
    // カメラ
    const kk = st.snap ? 1 : 1 - Math.exp(-sdt / 0.35);
    st.Ts.x += (clamp(bx, -(HL - 10), HL - 10) - st.Ts.x) * kk;
    st.Ts.z += (bz - st.Ts.z) * kk;
    if (bx > 9) st.end = 1; else if (bx < -9) st.end = -1;
    const cfg = camCfg(), me = pl[st.focus];
    const r = cfg.rig(st.Ts, { end: st.end, me: { x: me.x, z: me.z, h: me.h } });
    let px = r.px, py = r.py, pz = r.pz, lx = r.lx, ly = r.ly, lz = r.lz, fov = r.fov;
    if (cfg.fp) { // 一人称: ドラッグで首を振り、ピンチで画角
      let dx = lx - px, dy = ly - py, dz = lz - pz;
      const hl = Math.hypot(dx, dz) || 1, a = st.uYaw, ca = Math.cos(a), sa = Math.sin(a);
      const e = clamp(Math.atan2(dy, hl) + st.uPitch, -0.9, 0.9), len = Math.hypot(hl, dy);
      const nx = dx * ca + dz * sa, nz = -dx * sa + dz * ca, nh = Math.hypot(nx, nz) || 1;
      dx = nx / nh * len * Math.cos(e); dz = nz / nh * len * Math.cos(e); dy = len * Math.sin(e);
      lx = px + dx; ly = py + dy; lz = pz + dz;
      fov = clamp(fov / st.uZoom, 18, 110);
    } else { // 三人称: 見る点を中心にドラッグで回り、ピンチで寄る・引く
      let dx = px - lx, dy = py - ly, dz = pz - lz;
      const hl = Math.hypot(dx, dz) || 1, a = st.uYaw, ca = Math.cos(a), sa = Math.sin(a);
      const e = clamp(Math.atan2(dy, hl) + st.uPitch, 0.04, 1.5), len = Math.hypot(hl, dy) * clamp(1.55 / cam.aspect, 1, 2.2) / st.uZoom;
      const nx = dx * ca + dz * sa, nz = -dx * sa + dz * ca, nh = Math.hypot(nx, nz) || 1;
      dx = nx / nh * len * Math.cos(e); dz = nz / nh * len * Math.cos(e); dy = len * Math.sin(e);
      px = lx + dx; py = Math.max(0.9, ly + dy); pz = lz + dz;
    }
    const kp = st.snap ? 1 : 1 - Math.exp(-sdt / (cfg.fp ? 0.07 : 0.2));
    st.P.x += (px - st.P.x) * kp; st.P.y += (py - st.P.y) * kp; st.P.z += (pz - st.P.z) * kp;
    st.Lk.x += (lx - st.Lk.x) * kp; st.Lk.y += (ly - st.Lk.y) * kp; st.Lk.z += (lz - st.Lk.z) * kp;
    st.fov += (fov - st.fov) * kp;
    st.snap = false;
    cam.position.copy(st.P);
    if (Math.abs(cam.fov - st.fov) > 0.01) { cam.fov = st.fov; cam.updateProjectionMatrix(); }
    cam.lookAt(st.Lk);
    // ボールを画面から外さない: 外れそうなら、カメラの位置は変えずに、向きだけをボールの側へ必要な分だけ振る（選手視点・追従は選手を見るので対象外）
    if (cfg.id !== 'player' && cfg.id !== 'chase') {
      const out = (L) => { cam.lookAt(L); cam.updateMatrixWorld(); gB.set(bx, bh, bz).project(cam); return Math.max(Math.abs(gB.x) / GUARD_X, Math.abs(gB.y) / GUARD_Y); };
      if (out(st.Lk) > 1 && gB.z < 1) {
        let lo = 0, hi = 1;
        for (let k = 0; k < 7; k++) { const mid = (lo + hi) / 2; gL.set(lerp(st.Lk.x, bx, mid), lerp(st.Lk.y, bh, mid), lerp(st.Lk.z, bz, mid)); if (out(gL) > 1) lo = mid; else hi = mid; }
        gL.set(lerp(st.Lk.x, bx, hi), lerp(st.Lk.y, bh, hi), lerp(st.Lk.z, bz, hi)); cam.lookAt(gL);
      } else cam.lookAt(st.Lk);
    }
    for (let i = 0; i < 22; i++) pl[i].root.visible = !(cfg.id === 'player' && i === st.focus); // 一人称では自分の体を消す
    if (!st.lost) renderer.render(scene, cam);
  }

  // リプレイ: 見たコマを直近 約30秒ぶん持っておき、得点の少しあと（2.8秒）に、直前の8秒〜直後2秒をゆっくり再生する
  const RP_BEFORE = 160, RP_AFTER = 40, RP_RATE = 0.9, RP_SLOW = 0.4;
  const clearPoses = () => { for (const p of pl) { p.pose = null; p.kick = 0; } };
  function stopReplay() { if (!st.rp) return; st.rp = null; st.lastT = -1; st.snap = true; clearPoses(); if (opt.onReplay) opt.onReplay(false); }
  function startReplay(goalT = st.lastGoal) {
    if (goalT < 0 || st.rp) return false;
    const fr = st.rec.filter((f) => f.t >= goalT - RP_BEFORE && f.t <= goalT + RP_AFTER);
    if (fr.length < 3) return false;
    st.rp = { fr, tr: fr[0].t, goalT, i: 0 }; st.rpWait = 0; st.snap = true; st.lastT = -1; clearPoses();
    if (opt.onReplay) opt.onReplay(true);
    return true;
  }
  function update(prev, cur, u, dt, sp = 1) {
    const sdt = Math.min(dt, 0.1);
    if (st.rp) {
      const r = st.rp, fr = r.fr, last = fr[fr.length - 1];
      const rate = r.tr > r.goalT - 50 && r.tr < r.goalT + 10 ? RP_SLOW : RP_RATE;
      r.tr += sdt * 20 * rate;
      if (r.tr >= last.t) { stopReplay(); } else {
        while (r.i < fr.length - 2 && fr[r.i + 1].t <= r.tr) r.i++;
        const a = fr[r.i], b = fr[r.i + 1];
        draw(a, b, clamp((r.tr - a.t) / Math.max(1, b.t - a.t), 0, 1), dt, rate, true);
        return;
      }
    }
    if (st.recT !== cur.t) { st.rec.push(cur); st.recT = cur.t; while (st.rec.length > 2 && st.rec[0].t < cur.t - 700) st.rec.shift(); }
    if (st.rpWait > 0 && (st.rpWait -= sdt) <= 0 && opt.replay !== false) startReplay();
    // 先読み用に、表示を約0.3秒（LA tick）遅らせる。細かく進めているときだけ。早送りでは遅らせない
    const B = st.buf, Tn = prev.t + u * (cur.t - prev.t), fine = (cur.t - prev.t) * DT < 0.2;
    if (!B.length || cur.t < B[B.length - 1].t) { B.length = 0; st.dispT = -1; st.lastTn = -1; }
    if (!B.length) B.push(prev);
    if (B[B.length - 1].t < cur.t) { B.push(cur); if (B.length > 60) B.shift(); }
    const dT = st.lastTn >= 0 ? Tn - st.lastTn : 0; st.lastTn = Tn;
    if (!fine || st.dispT < 0 || dT < 0) { st.dispT = Tn; st.stall = 0; }
    else if (dT > 0) { const lag = Tn - st.dispT; st.dispT += dT * (lag < LA - 0.5 ? 0.75 : lag > LA + 1 ? 1.4 : 1); st.stall = 0; } // 遅れが足りなければゆっくり、多ければ速く
    else if ((st.stall += sdt) > 0.3 && st.dispT < Tn) st.dispT = Math.min(Tn, st.dispT + sdt * 20); // 止まっているとき（一時停止・終了）は追いつく
    st.dispT = Math.min(st.dispT, Tn);
    let i = B.length - 1; while (i > 0 && B[i].t > st.dispT) i--;
    if (i >= B.length - 1) i = Math.max(0, B.length - 2);
    const a = B[i], b = B[i + 1] || a;
    draw(a, b, b === a ? 1 : clamp((st.dispT - a.t) / Math.max(1, b.t - a.t), 0, 1), dt, sp, false);
  }
  return {
    update, resize, startReplay, stopReplay,
    isReplay: () => !!st.rp, hasGoal: () => st.lastGoal >= 0,
    setEvents(log) { if (!log) return; if (log.length < st.evN) { st.evN = 0; st.evq.length = 0; } for (let i = st.evN; i < log.length; i++) st.evq.push(log[i]); st.evN = log.length; }, // エンジンのイベント記録（追記されるだけの配列）。新しい分を動きに使う
    setCamera(id) { if (CAMERAS.some((c) => c.id === id) && id !== st.cam) { st.cam = id; resetUser(); st.snap = true; } },
    getCamera: () => st.cam,
    headYaw: (i) => pl[i].hy, // 確認用
    ballNdc: () => { cam.updateMatrixWorld(); gB.set(st.bx, st.bh, st.bz).project(cam); return [gB.x, gB.y, gB.z, camCfg().id]; }, // 確認用
    getAuto: () => ({ auto: st.auto, t: st.curT, evN: st.evN, q: st.evq.length }), // 確認用
    setSelected(i) { st.sel = i; },
    getSelected: () => st.sel,
    getFocus: () => st.focus,
    getCam: () => ({ p: st.P.toArray().map((v) => +v.toFixed(1)), l: st.Lk.toArray().map((v) => +v.toFixed(1)), fov: +st.fov.toFixed(1), Ts: st.Ts }),
    screenOf(i) { const r = canvas.getBoundingClientRect(); v3.set(pl[i].x, 1.0, pl[i].z).project(cam); return [r.left + (v3.x + 1) / 2 * r.width, r.top + (1 - v3.y) / 2 * r.height]; }, // 確認用
    getUser: () => ({ yaw: st.uYaw, pitch: st.uPitch, zoom: st.uZoom }),
    resetUser,
    stats() { const i = renderer.info; return { calls: i.render.calls, tris: i.render.triangles, pr: renderer.getPixelRatio(), w: st.w, h: st.h, quality: q.name }; },
    dispose() {
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel); canvas.removeEventListener('webglcontextlost', onLost);
      clearTimeout(tapTimer);
      for (const o of owned) o.dispose?.();
      renderer.dispose();
    },
  };
}
