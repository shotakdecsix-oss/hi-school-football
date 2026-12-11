// 会場（ピッチの路面・観客席・まわりの設備）。学校の設備レベルに応じて変える。
// ピッチ pitch: 'dirt'=土 / 'grass'=芝 / 'pro'=プロ仕様の芝。
// 観客席 stands: 'school'=校庭（フェンスと校舎・木） / 'basic'=簡易観客席 / 'grand'=立派な観客席（屋根つき） / 'pro'=プロ仕様（2階建て・屋根・照明塔・広告板）。
// 使い方: createView3D(canvas, { venue: 'turf' }) か { venue: { pitch: 'grass', stands: 'grand' } }。試合中でも view.setVenue(...) で替えられる。
// 見た目だけ（エンジン・試合の結果には関係しない）。ゴール・コーナーフラッグ・選手は view3d.js。
import { HL, HW, PA_D, PA_HW, GA_D, GA_HW, PEN_X, CIRCLE_R } from '../engine/consts.js';
import { bake, DIM, headGeo, HR, lookOf, torsoGeo } from './looks.js';

export const MG = 4; // ピッチの外の余白（m）
const TAU = Math.PI * 2;

// 会場の既定の組み合わせ（id → ピッチ・観客席）。ゲーム側は、学校の設備レベルや大会に応じてこの id か { pitch, stands } を渡す
export const VENUES = {
  yard: { pitch: 'dirt', stands: 'school' },   // 校庭: 土のグラウンド。フェンスと校舎
  dirt: { pitch: 'dirt', stands: 'basic' },    // 土のグラウンドに簡易観客席
  turf: { pitch: 'grass', stands: 'basic' },   // 芝のグラウンドに簡易観客席（既定）
  turf2: { pitch: 'grass', stands: 'grand' },  // 芝のグラウンドに立派な観客席
  pro: { pitch: 'pro', stands: 'pro' },        // プロ仕様（決勝・全国大会）
};
export const PITCHES = ['dirt', 'grass', 'pro'];
export const STANDS = ['school', 'basic', 'grand', 'pro'];
export const VENUE_NAMES = { dirt: '土', grass: '芝', pro: 'プロ芝', school: '校庭', basic: '簡易観客席', grand: '立派な観客席' };

export function normVenue(v) {
  const d = typeof v === 'string' ? VENUES[v] : v;
  const base = VENUES.turf;
  return { pitch: PITCHES.includes(d && d.pitch) ? d.pitch : base.pitch, stands: STANDS.includes(d && d.stands) ? d.stands : base.stands };
}

// 路面の色
const PITCH = {
  dirt: { ground: '#a08a62', base: '#b39466', worn: '#9c7c52', line: '#efe8d2', stripe: null },
  grass: { ground: null, base: null, line: null, stripe: null }, // THEME の芝を使う
  pro: { ground: '#1f5a33', base: '#2d8f43', alt: '#258339', line: '#ffffff' },
};

function rng(seed) { let s = seed; return () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; }

function pitchTexture(T, style, px, renderer, THEME) {
  const L = 2 * HL, W = 2 * HW, w = px, ppm = w / (L + 2 * MG), h = Math.round(ppm * (W + 2 * MG));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), R = rng(11);
  const X = (x) => (x + HL + MG) * ppm, Y = (y) => (y + HW + MG) * ppm;
  const P = PITCH[style];
  const blob = (x, y, rx, ry, col, a) => { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.ellipse(X(x), Y(y), rx * ppm, ry * ppm, 0, 0, TAU); g.fill(); g.globalAlpha = 1; };
  let lineCol = THEME.line;
  if (style === 'dirt') {
    g.fillStyle = P.base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const k = R(); g.globalAlpha = 0.18; g.fillStyle = k < 0.5 ? '#c7aa7b' : '#8f7248'; const s = (0.1 + R() * 0.5) * ppm; g.fillRect(R() * w, R() * h, s, s * (0.5 + R())); }
    g.globalAlpha = 1;
    for (const e of [-1, 1]) { blob(e * (HL - 4), 0, 7, 9, P.worn, 0.45); blob(e * (HL - PEN_X), 0, 2.5, 2.5, '#8a6c45', 0.5); }
    blob(0, 0, 6, 6, P.worn, 0.35);
    for (let i = 0; i < 12; i++) blob((R() - 0.5) * L * 0.8, (R() - 0.5) * W * 0.8, 2 + R() * 4, 1.5 + R() * 3, P.worn, 0.18);
    for (let i = 0; i < 260; i++) blob((R() - 0.5) * (L + 6), (R() - 0.5) * (W + 6), 0.25 + R() * 0.4, 0.2 + R() * 0.3, '#6b8a3a', 0.5); // 雑草
    lineCol = P.line;
  } else if (style === 'pro') {
    g.fillStyle = P.base; g.fillRect(0, 0, w, h);
    const n = 20, bw = L / n;
    for (let i = 0; i < n; i += 2) { g.fillStyle = P.alt; g.fillRect(X(-HL + i * bw), 0, bw * ppm + 1, h); }
    g.fillStyle = P.base; g.globalAlpha = 0.06;
    for (let i = 0; i < 6; i++) g.fillRect(0, Y(-HW) + (i * 2 + 1) * (W / 12) * ppm, w, (W / 12) * ppm); // 横の刈り跡
    g.globalAlpha = 1;
    lineCol = P.line;
  } else { // grass（学校の芝）: 縞に、むらと、ゴール前のすり減り
    g.fillStyle = THEME.turf[0]; g.fillRect(0, 0, w, h);
    const bw = L / 14;
    for (let i = 0; i < 14; i += 2) { g.fillStyle = THEME.turf[1]; g.fillRect(X(-HL + i * bw), 0, bw * ppm + 1, h); }
    for (let i = 0; i < 160; i++) blob((R() - 0.5) * L, (R() - 0.5) * W, 1.5 + R() * 4, 1 + R() * 3, R() < 0.5 ? '#3a9a48' : '#1f6a2e', 0.12);
    for (const e of [-1, 1]) blob(e * (HL - 3), 0, 6, 8, '#8a7a4a', 0.28);
    blob(0, 0, 4, 4, '#8a7a4a', 0.18);
  }
  g.strokeStyle = lineCol; g.fillStyle = lineCol; g.lineWidth = Math.max((style === 'dirt' ? 0.16 : 0.13) * ppm, 2);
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
    const a = Math.acos((PA_D - PEN_X) / CIRCLE_R);
    if (e < 0) arc(sx, 0, CIRCLE_R, -a, a); else arc(sx, 0, CIRCLE_R, Math.PI - a, Math.PI + a);
    for (const sy of [-1, 1]) arc(e * HL, sy * HW, 1, e < 0 ? (sy < 0 ? 0 : -Math.PI / 2) : (sy < 0 ? Math.PI / 2 : Math.PI), e < 0 ? (sy < 0 ? Math.PI / 2 : 0) : (sy < 0 ? Math.PI : 1.5 * Math.PI));
  }
  if (style === 'dirt') { // 土のラインはかすれる
    g.globalAlpha = 0.3;
    for (let i = 0; i < 5000; i++) { g.fillStyle = R() < 0.5 ? P.base : '#a98a5c'; const s = (0.06 + R() * 0.2) * ppm; g.fillRect(R() * w, R() * h, s, s); }
    g.globalAlpha = 1;
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = Math.min(px >= 2048 ? 4 : 2, renderer.capabilities.getMaxAnisotropy());
  return t;
}

function canvasTex(T, w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

// 頂点色つきのパーツを1つにまとめる [[geometry, 色, x, y, z], ...]
function merge(T, parts) {
  const pos = [], col = [], c = new T.Color();
  for (const [geo, hex, x, y, z] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position;
    c.set(hex);
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z); col.push(c.r, c.g, c.b); }
    geo.dispose(); if (g !== geo) g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return out;
}

// 斜面（観客席の座面・屋根）。p0→p1 の線を、out の向きへ run 離した先を、高さ y0→y1 にした四角
function slope(T, p0, p1, out, off, run, y0, y1, mat, texLen = 9) {
  const A = [p0[0] + out[0] * off, y0, p0[1] + out[1] * off], B = [p1[0] + out[0] * off, y0, p1[1] + out[1] * off];
  const C = [B[0] + out[0] * run, y1, B[2] + out[1] * run], D = [A[0] + out[0] * run, y1, A[2] + out[1] * run];
  const len = Math.hypot(B[0] - A[0], B[2] - A[2]), hh = Math.hypot(run, y1 - y0);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([...A, ...B, ...C, ...D], 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, len / texLen, 0, len / texLen, hh / texLen, 0, hh / texLen], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return new T.Mesh(geo, mat);
}

// 座席の段、階段状の通路、観客を同じテクスチャに描く。
function drawCrowdRows(g, w, h, n, bg, cols, R) {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  const rows = 10, step = h / rows, aisle = w * 0.14;
  for (let row = 0; row < rows; row++) {
    const y = row * step;
    g.fillStyle = '#475155'; g.fillRect(0, y, w, 2);
    g.fillStyle = '#778082'; g.fillRect(0, y, aisle, step);
    g.fillStyle = '#596367'; g.fillRect(0, y + step - 2, aisle, 2);
  }
  for (let i = 0; i < n; i++) {
    const row = Math.floor(R() * rows), y = row * step;
    const x = aisle + 2 + R() * (w - aisle - 12);
    g.fillStyle = cols[Math.floor(R() * cols.length)]; g.fillRect(x, y + 9, 7, 10);
    g.fillStyle = R() < 0.5 ? '#ceb196' : '#a47d67'; g.fillRect(x + 2, y + 5, 4, 5);
  }
}

function addPennants(T, parts, z, count) {
  const colors = ['#176b72', '#225888'];
  for (const side of [-1, 1]) for (let i = 0; i < count; i++) {
    const x = side * (17 + i * 4.6), y = 3.2 + (i % 2) * 0.28;
    parts.push([new T.BoxGeometry(0.09, y, 0.09), '#aeb8b4', x, y / 2, z]);
    const flag = new T.BufferGeometry();
    flag.setAttribute('position', new T.Float32BufferAttribute([
      0, 0, 0, 1.66, -0.10, 0.12, 1.40, -0.87, 0.12,
      0, 0, 0, 1.40, -0.87, 0.12, 0, -0.95, 0,
    ], 3));
    parts.push([flag, colors[i % colors.length], x, y - 0.12, z]);
    // 小さく映っても旗と分かるよう、旗の根元に明るい帯を入れる。
    parts.push([new T.BoxGeometry(0.19, 0.91, 0.03), '#ece7d6', x + 0.14, y - 0.58, z + 0.011]);
  }
}

function addTree(T, parts, x, z, height, spread, broadleaf) {
  parts.push([new T.CylinderGeometry(0.16, 0.32, height * 0.52, 5), '#645444', x, height * 0.26, z]);
  if (broadleaf) {
    parts.push([new T.SphereGeometry(1, 7, 5).scale(spread, height * 0.29, spread * 0.86), '#467449', x, height * 0.68, z]);
    parts.push([new T.SphereGeometry(1, 6, 4).scale(spread * 0.63, height * 0.19, spread * 0.64), '#5f8751', x - spread * 0.27, height * 0.82, z + spread * 0.30]);
  } else {
    parts.push([new T.ConeGeometry(spread, height * 0.61, 7), '#335f40', x, height * 0.53, z]);
    parts.push([new T.ConeGeometry(spread * 0.78, height * 0.57, 7), '#46754a', x, height * 0.72, z]);
  }
}

// 全周の山と街を1枚に描く。左右の端がつながるよう、山の波形と街の座標を1周で折り返す。
function drawScenery(g, w, h, stands, ground) {
  const city = stands === 'grand' || stands === 'pro';
  const seed = { school: 2, basic: 11, grand: 19, pro: 29 }[stands];
  const R = rng(seed);
  const ridge = (level, relief, phase, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) {
      const a = x / w * TAU;
      const y = level + relief * (0.46 * Math.sin(3 * a + phase) + 0.26 * Math.sin(7 * a - phase)
        + 0.17 * Math.sin(13 * a + phase) + 0.08 * Math.sin(23 * a - phase) + 0.03 * Math.sin(47 * a));
      g.lineTo(x, y);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fill();
  };
  ridge(city ? 40 : 27, 20, seed, '#9aafb8');
  ridge(city ? 59 : 46, 15, seed + 0.8, '#829da5');
  ridge(70, 11, seed + 2.1, '#718c8c');

  // 一周の町並み。低い住宅を広く、集合住宅は街の会場に多めに置く。
  const spacing = city ? 14 : 25;
  const walls = ['#9ea5a2', '#9caaaa', '#b0aba0', '#899a9f'];
  for (let x = 0; x < w; x += spacing) {
    const left = x + R() * 8 - 8, width = 6 + R() * 11;
    const tall = R() < (city ? 0.55 : 0.03);
    const top = 94 - (tall ? 13 + R() * 29 : 4 + R() * 11);
    const wall = walls[Math.floor(R() * walls.length)];
    for (const xx of [left - w, left, left + w]) {
      if (xx >= w || xx + width <= 0) continue;
      g.fillStyle = wall; g.fillRect(xx, top, width, 101 - top);
      g.fillStyle = '#647983';
      if (tall) {
        for (let row = top + 4; row < 96; row += 5) g.fillRect(xx + 2, row, width - 4, 1);
      } else {
        g.beginPath();
        g.moveTo(xx - 1, top + 1);
        g.lineTo(xx + width * 0.48, top - 4);
        g.lineTo(xx + width + 1, top + 1);
        g.fill();
      }
    }
  }
  const foothill = g.createLinearGradient(0, 88, 0, h - 8);
  foothill.addColorStop(0, '#668378');
  foothill.addColorStop(1, ground);
  ridge(98, 5, seed + 3.5, foothill);
}

// [種類, x, z]。最初の3棟を中に、残りの2棟を高に出す。ピッチ・既存スタンド・校舎の外に置く。
const NEAR_BUILDINGS = {
  school: [['gym', 51, -69], ['annex', -54, -69], ['house', -71, -58], ['house', 73, -50], ['annex', 41, 57]],
  basic: [['gym', -14, -66], ['annex', 13, -64], ['house', -70, -35], ['house', 64, -64], ['shed', 35, -70]],
  grand: [['annex', -68, -65], ['apartments', 63, -69], ['shed', -73, 24], ['house', 75, -30], ['apartments', 45, 65]],
  pro: [['office', -91, -68], ['office', 90, -68], ['annex', -92, 27], ['shed', 97, -54], ['apartments', 53, 79]],
};
const BUILDING = {
  // 幅・壁の高さ・奥行き・屋根の高さ・外壁・屋根・窓の段数
  gym: [23, 8, 14, 2, '#d1c8ad', '#59747b', 1],
  annex: [15, 7, 9, 0, '#d2c8b3', '#7c8987', 2],
  house: [9, 5.5, 7, 1.8, '#c0b1a4', '#785f60', 2],
  shed: [17, 5, 9, 1.3, '#a5b1ad', '#5e7278', 1],
  apartments: [18, 17, 12, 0, '#c2beb2', '#8e9695', 5],
  office: [15, 24, 13, 0, '#b3bfc0', '#798c92', 7],
};

function addBuilding(T, parts, kind, x, z) {
  const [w, h, d, rise, wall, roof, floors] = BUILDING[kind];
  const box = (w, h, d, color, x, y, z) => parts.push([new T.BoxGeometry(w, h, d), color, x, y, z]);
  box(w, h, d, wall, x, h / 2, z);
  if (rise) {
    const gable = new T.CylinderGeometry(1, 1, w + 0.6, 3, 1, false, Math.PI / 2)
      .rotateZ(Math.PI / 2).scale(1, rise * 2 / 3, (d + 0.6) / Math.sqrt(3));
    parts.push([gable, roof, x, h + rise / 3, z]);
  } else {
    box(w + 0.45, 0.3, d + 0.45, roof, x, h + 0.15, z);
  }
  const front = z - Math.sign(z) * (d / 2 + 0.035);
  const end = x - Math.sign(x) * (w / 2 + 0.035);
  const windows = Math.floor(w / 3);
  for (let floor = 0; floor < floors; floor++) {
    const y = floors === 1 ? h * 0.70 : h * (floor + 1) / (floors + 1);
    for (let i = 0; i < windows; i++) {
      const windowX = x + w * ((i + 0.5) / windows - 0.5);
      parts.push([new T.PlaneGeometry(kind === 'gym' ? 2.4 : 1.25, 0.85), '#637980', windowX, y, front]);
    }
    for (const offset of [-0.25, 0.25]) {
      parts.push([new T.PlaneGeometry(1.3, 0.85).rotateY(Math.PI / 2), '#71858a', end, y, z + d * offset]);
    }
  }
}

export function buildVenue(T, def, q, renderer, THEME) {
  const group = new T.Group(), owned = [];
  const own = (o) => (owned.push(o), o);
  const add = (o) => { group.add(o); return o; };
  const { pitch: ps, stands: ss } = def, P = PITCH[ps];
  const detail = q.joints;

  // 地面とピッチ
  const groundColor = P.ground || THEME.ground;
  const ground = add(new T.Mesh(own(new T.PlaneGeometry(580, 560)), own(new T.MeshBasicMaterial({ color: groundColor }))));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.04; ground.userData.kind = 'ground';
  const pt = own(pitchTexture(T, ps, q.tex, renderer, THEME));
  const pitch = add(new T.Mesh(own(new T.PlaneGeometry(2 * HL + 2 * MG, 2 * HW + 2 * MG)), own(new T.MeshBasicMaterial({ map: pt }))));
  pitch.rotation.x = -Math.PI / 2;
  pitch.userData.kind = 'pitch';

  // 引いた全景カメラも囲むよう、地面の端より手前に円筒を置き、下端を地面へ埋める。
  const sceneryTexture = own(canvasTex(T, 1024, 128, (g, w, h) => drawScenery(g, w, h, ss, groundColor)));
  const scenery = add(new T.Mesh(own(new T.CylinderGeometry(255, 255, 85, 24, 1, true)), own(new T.MeshBasicMaterial({
    map: sceneryTexture, side: T.BackSide, alphaTest: 0.5,
  }))));
  scenery.position.y = 38.5;

  if (detail) {
    const parts = [];
    for (const [kind, x, z] of NEAR_BUILDINGS[ss].slice(0, detail > 1 ? 5 : 3)) addBuilding(T, parts, kind, x, z);
    add(new T.Mesh(own(merge(T, parts)), own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))));
  }

  // チームのベンチは中継の奥側。控えと監督は静止した形をまとめ、衣服の色だけ別に持つ。
  const benchParts = [], benchShirts = [];
  const benchBox = (w, h, d, color, x, y, z) => benchParts.push([new T.BoxGeometry(w, h, d), color, x, y, z]);
  const benchZ = -HW - 2.6;
  for (const [side, center] of [[0, -11], [1, 11]]) {
    const frame = '#6d868e', seats = '#47555d', pants = '#253139', jacket = '#343d46';
    benchParts.push([new T.BoxGeometry(7.9, 0.10, 1.65).rotateX(-0.11), '#afc5c6', center, 1.94, benchZ + 0.08]);
    benchBox(7.9, 0.13, 0.07, frame, center, 2.02, benchZ + 0.90);
    benchBox(7.6, 0.94, 0.07, '#78959c', center, 1.21, benchZ - 0.61);
    for (const dx of [-3.78, 3.78]) {
      benchBox(0.09, 1.89, 0.09, frame, center + dx, 0.945, benchZ - 0.61);
      benchBox(0.09, 2.01, 0.09, frame, center + dx, 1.005, benchZ + 0.73);
    }
    benchBox(7.6, 0.1, 0.65, seats, center, 0.48, benchZ);
    benchBox(7.6, 0.3, 0.09, seats, center, 0.76, benchZ - 0.34);
    for (const dx of [-3.45, 0, 3.45]) benchBox(0.13, 0.45, 0.52, frame, center + dx, 0.23, benchZ);
    const bibs = [];
    const inner = side === 0 ? 1 : -1;
    for (let seat = 0; seat < 8; seat++) {
      const coach = seat === 7, x = center + inner * (seat - 3.5) * 0.94;
      const look = lookOf(381 + side * 137 + seat * 7919), waist = 0.58, headScale = 1.65;
      const shirtColor = coach ? jacket : '#ffffff', clothing = coach ? benchParts : bibs;
      const torso = torsoGeo({ shirt: shirtColor }, coach ? look.skin : '#ffffff', look.W, 5);
      clothing.push([torso.rotateY(-Math.PI / 2), null, x, waist, benchZ]);
      const headBase = waist + DIM.neck;
      benchParts.push([headGeo(4).scale(headScale, headScale, headScale).rotateY(-Math.PI / 2), look.skin, x, headBase, benchZ]);
      const hair = new T.SphereGeometry(1, 6, 3, 0, TAU, 0, Math.PI * 0.56);
      hair.scale(HR.z * 1.13 * headScale, HR.y * 1.12 * headScale, HR.x * 1.12 * headScale).rotateX(0.2);
      benchParts.push([hair, THEME.hair[look.f.hair % THEME.hair.length], x, headBase + DIM.headY * headScale, benchZ - 0.014]);
      for (const dx of [-1, 1]) {
        benchBox(0.15, 0.15, 0.43, pants, x + dx * 0.11, 0.55, benchZ + 0.20);
        benchBox(0.12, 0.41, 0.13, coach ? pants : '#d8dfe4', x + dx * 0.11, 0.28, benchZ + 0.36);
        benchBox(0.13, 0.08, 0.25, '#252c33', x + dx * 0.11, 0.05, benchZ + 0.41);
        const sleeve = new T.BoxGeometry(0.105, 0.30, 0.12).rotateX(-0.34);
        clothing.push([sleeve, shirtColor, x + dx * 0.22, 0.88, benchZ + 0.065]);
        const forearm = new T.BoxGeometry(0.085, 0.24, 0.095).rotateX(-0.96);
        benchParts.push([forearm, coach ? jacket : look.skin, x + dx * 0.18, 0.688, benchZ + 0.21]);
        benchBox(0.079, 0.065, 0.09, look.skin, x + dx * 0.18, 0.61, benchZ + 0.32);
      }
    }
    const gearX = center - inner * 4.47;
    benchBox(0.58, 0.34, 0.40, '#3f6171', gearX, 0.17, benchZ + 0.12);
    benchBox(0.62, 0.07, 0.43, '#dce5e3', gearX, 0.37, benchZ + 0.12);
    for (const dx of [0, inner * 0.28]) {
      benchParts.push([new T.ConeGeometry(0.14, 0.24, 5), '#d99046', gearX + dx, 0.13, benchZ + 0.67]);
    }
    const shirt = own(new T.MeshLambertMaterial({ color: THEME.kit[side].shirt, vertexColors: true }));
    add(new T.Mesh(own(bake(bibs)), shirt)).userData.noTint = true;
    benchShirts.push(shirt);
  }
  add(new T.Mesh(own(bake(benchParts)), own(new T.MeshBasicMaterial({ vertexColors: true }))));
  const setBenchKits = (kits) => benchShirts.forEach((mat, i) => mat.color.set(kits?.[i]?.shirt ?? THEME.kit[i].shirt));

  const X0 = HL + MG, Z0 = HW + MG; // ピッチの外の縁（観客席・フェンスの起点）
  const BX = HL + 3.6, BZ = HW + 3.6; // 広告板・フェンスの位置（監督目線・サイド低のカメラ（z=HW+3）より外）

  // フェンス（校庭・簡易観客席のまわり）と広告板（立派・プロ）: 低いので画質に関わらず出す
  if (ss === 'school' || ss === 'basic') {
    const fenceTex = own(canvasTex(T, 64, 32, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#cfd6da'; g.lineWidth = 2; for (let i = -h; i < w; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); } }, true));
    const fm = own(new T.MeshBasicMaterial({ map: fenceTex, transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false }));
    const H = 1.6, parts = [];
    const run = (a, b, fixed, along) => { // 一辺。along='x' なら x 方向
      const len = Math.hypot(b - a), n = Math.max(1, Math.round(Math.abs(b - a) / 4));
      const g = own(new T.PlaneGeometry(Math.abs(b - a), H)), uv = g.attributes.uv.array;
      for (let i = 0; i < uv.length; i++) uv[i] *= (i % 2 ? H : Math.abs(b - a)) / 1.2;
      const m = add(new T.Mesh(g, fm)); m.position.set(along === 'x' ? (a + b) / 2 : fixed, H / 2, along === 'x' ? fixed : (a + b) / 2); if (along === 'z') m.rotation.y = Math.PI / 2;
      for (let i = 0; i <= n; i++) { const u = a + (b - a) * i / n; parts.push([new T.CylinderGeometry(0.04, 0.04, H, 5), '#9aa3a8', along === 'x' ? u : fixed, H / 2, along === 'x' ? fixed : u]); }
      return len;
    };
    run(-BX, BX, BZ, 'x'); run(-BX, BX, -BZ, 'x'); run(-BZ, BZ, BX, 'z'); run(-BZ, BZ, -BX, 'z');
    add(new T.Mesh(own(merge(T, parts)), own(new T.MeshBasicMaterial({ vertexColors: true }))));
  } else {
    const adTex = own(canvasTex(T, 256, 16, (g, w, h) => { const cols = ['#e8453c', '#ffffff', '#3b7bf0', '#f2c230', '#2a2f36', '#35b36a']; for (let i = 0; i < 16; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(i * 16, 0, 15, h); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(i * 16 + 3, 5, 9, 6); } }, true));
    const am = own(new T.MeshBasicMaterial({ map: adTex }));
    const H = ss === 'pro' ? 1.0 : 0.8, ad = (len, x, z, ry) => { const g = own(new T.PlaneGeometry(len, H)), uv = g.attributes.uv.array; for (let i = 0; i < uv.length; i += 2) uv[i] *= len / 16; const m = add(new T.Mesh(g, new T.MeshBasicMaterial({ map: am.map.clone(), side: T.DoubleSide }))); m.material.map.needsUpdate = true; m.material.map.wrapS = T.RepeatWrapping; m.position.set(x, H / 2, z); m.rotation.y = ry; own(m.material); own(m.material.map); };
    ad(2 * BX, 0, BZ, 0); ad(2 * BX, 0, -BZ, 0); ad(2 * BZ, BX, 0, Math.PI / 2); ad(2 * BZ, -BX, 0, Math.PI / 2);
  }

  // 観客席・校舎・照明は画質に関係なく会場の種類どおり出す（画質は絵の細かさ・解像度だけ。形は全部まとめた少数のメッシュで軽い）

  // 観客席の人（模様）。低は従来の模様、中・高は通路と段を同じ面に描く。
  const crowdTex = (n, bg, cols, seed) => own(canvasTex(T, detail ? 256 : 128, detail ? 256 : 64, (g, w, h) => {
    const R = rng(seed);
    if (detail) {
      drawCrowdRows(g, w, h, Math.min(n, detail > 1 ? 380 : 240), bg, cols, R);
      return;
    }
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(R() * cols.length)]; g.fillRect(R() * w, R() * h, 5, 5); }
  }, true));
  const crowdMat = (n, bg, cols, seed, tint = '#d6d6d6') => { const t = crowdTex(n, bg, cols, seed); t.userData.crowd = true; return own(new T.MeshBasicMaterial({ map: t, color: tint, side: T.DoubleSide })); };
  const roofMat = own(new T.MeshBasicMaterial({ color: '#4a545c', side: T.DoubleSide }));
  const postMat = own(new T.MeshBasicMaterial({ color: '#6c767e' }));
  const post = (x, z, h) => { const m = add(new T.Mesh(own(new T.CylinderGeometry(0.25, 0.25, h, 6)), postMat)); m.position.set(x, h / 2, z); };
  const EXL = 12; // 観客席の長さをピッチより延ばす量
  // カメラの視線を遮る物の高さ（B118）。観客席・通路の壁・屋根・校舎を、上から見た長方形と高さ（奥へ y0→y1）で持つ。屋根も下まで詰まった物として扱う（カメラを屋根の下へ入れない）
  const occ = [];
  const stand = (p0, p1, out, off, run, y0, y1, mat, texLen) => {
    const alongX = out[0] === 0, a0 = alongX ? Math.min(p0[0], p1[0]) : Math.min(p0[1], p1[1]), a1 = alongX ? Math.max(p0[0], p1[0]) : Math.max(p0[1], p1[1]);
    const dir = alongX ? out[1] : out[0], c0 = (alongX ? p0[1] : p0[0]) + dir * off;
    occ.push({ alongX, a0, a1, dir, c0, run, y0, y1 });
    return add(slope(T, p0, p1, out, off, run, y0, y1, mat, texLen));
  };

  if (ss === 'basic') { // 簡易観客席: 両側の中央に低い席（ベンチ）
    const cm = crowdMat(120, '#6d7a82', THEME.crowd, 3);
    for (const s of [-1, 1]) stand([-26, s * (Z0 + 1.2)], [26, s * (Z0 + 1.2)], [0, s], 0, 6, 0.4, 3.6, cm);
  } else if (ss === 'grand') { // 立派な観客席: 長辺は高く、屋根つき（手前＝カメラ側は屋根なし）。ゴール裏は低め
    const cm = crowdMat(420, '#2b353c', THEME.crowd, 7);
    for (const s of [-1, 1]) {
      stand([-X0 - EXL, s * Z0], [X0 + EXL, s * Z0], [0, s], 0, 14, 0, 11, cm);
      stand([s * X0, -Z0 - EXL], [s * X0, Z0 + EXL], [s, 0], 0, 12, 0, 5, cm);
    }
    // 奥の長辺（-z）の屋根と柱
    stand([-X0 - EXL, -Z0], [X0 + EXL, -Z0], [0, -1], 4, 12, 14.5, 12.5, roofMat, 20);
    for (let x = -X0 - EXL + 4; x <= X0 + EXL; x += 20) post(x, -Z0 - 12, 13.2);
  } else if (ss === 'pro') { // プロ仕様: 2階建て・四方・屋根・照明塔
    const cm = crowdMat(760, '#202a30', THEME.crowd, 5, '#e2e2e2');
    for (const s of [-1, 1]) {
      stand([-X0 - EXL, s * Z0], [X0 + EXL, s * Z0], [0, s], 0, 10, 0, 6.5, cm);            // 1階
      stand([-X0 - EXL - 6, s * Z0], [X0 + EXL + 6, s * Z0], [0, s], 13, 9, 9, 17, cm);        // 2階（通路をはさむ）
      stand([s * X0, -Z0 - EXL], [s * X0, Z0 + EXL], [s, 0], 0, 10, 0, 6, cm);
      stand([s * X0, -Z0 - EXL - 6], [s * X0, Z0 + EXL + 6], [s, 0], 17, 9, 9, 17, cm);
    }
    // 通路の壁
    const wall = own(new T.MeshBasicMaterial({ color: '#39424a', side: T.DoubleSide }));
    for (const s of [-1, 1]) {
      stand([-X0 - EXL, s * Z0], [X0 + EXL, s * Z0], [0, s], 10, 3, 6.5, 9, wall);
      stand([s * X0, -Z0 - EXL], [s * X0, Z0 + EXL], [s, 0], 10, 7, 6, 9, wall);
    }
    // 屋根（奥の長辺とゴール裏。手前の長辺はカメラの邪魔になるので付けない）
    stand([-X0 - EXL - 6, -Z0], [X0 + EXL + 6, -Z0], [0, -1], 9, 17, 21, 19.5, roofMat, 20);
    for (const e of [-1, 1]) stand([e * X0, -Z0 - EXL - 6], [e * X0, Z0 + EXL + 6], [e, 0], 13, 15, 21, 19.5, roofMat, 20);
    // 照明塔（4隅）
    const tw = [], lw = [], lamp = '#fff6c8';
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (X0 + 20), z = sz * (Z0 + 16);
      tw.push([new T.CylinderGeometry(0.35, 0.5, 28, 6), '#7b858c', x, 14, z]);
      tw.push([new T.BoxGeometry(2.2, 3.2, 5), '#3a434a', x, 29, z]);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) lw.push([new T.BoxGeometry(0.3, 0.7, 0.9), lamp, x - sx * 1.2, 27.8 + j * 0.9, z - 1.6 + i * 1.6]);
    }
    add(new T.Mesh(own(merge(T, tw)), own(new T.MeshBasicMaterial({ vertexColors: true }))));
    add(new T.Mesh(own(merge(T, lw)), own(new T.MeshBasicMaterial({ vertexColors: true })))).userData.noTint = true; // ランプは夜も光らせる（天候・時間帯の色づけから外す）
  } else if (ss === 'school') { // 校庭: 奥に校舎、まわりに木
    const winTex = own(canvasTex(T, 64, 64, (g, w, h) => { g.fillStyle = '#d9d2c0'; g.fillRect(0, 0, w, h); g.fillStyle = '#5d7f96'; for (let i = 0; i < 4; i++) g.fillRect(4 + i * 16, 10, 11, 18), g.fillRect(4 + i * 16, 38, 11, 18); }, true));
    winTex.repeat.set(1, 1);
    const bm = own(new T.MeshBasicMaterial({ map: winTex }));
    const bw = 72, bh = 11, bd = 12, bz = -(Z0 + 14);
    const bg = own(new T.BoxGeometry(bw, bh, bd)), uv = bg.attributes.uv.array;
    for (let i = 0; i < uv.length; i += 2) { uv[i] *= bw / 16; uv[i + 1] *= bh / 14; }
    const bld = add(new T.Mesh(bg, bm)); bld.position.set(-8, bh / 2, bz);
    occ.push({ alongX: true, a0: -8 - bw / 2 - 0.5, a1: -8 + bw / 2 + 0.5, dir: 1, c0: bz - bd / 2 - 0.5, run: bd + 1, y0: bh + 0.5, y1: bh + 0.5 });
    const roof = add(new T.Mesh(own(new T.BoxGeometry(bw + 1, 0.5, bd + 1)), own(new T.MeshBasicMaterial({ color: '#8a8f94' })))); roof.position.set(-8, bh + 0.25, bz);
    const R = rng(21), tr = [];
    for (let i = 0; i < 26; i++) {
      const a = R() * TAU, x = Math.cos(a) * (X0 + 14 + R() * 16), z = Math.sin(a) * (Z0 + 10 + R() * 14);
      if (Math.abs(z - bz) < 9 && Math.abs(x + 8) < 40) continue; // 校舎と重ねない
      const h = 5 + R() * 4;
      const spread = 2.1 + R() * 0.8, variant = R();
      if (detail) addTree(T, tr, x, z, h, spread, variant < 0.62);
      else {
        tr.push([new T.CylinderGeometry(0.25, 0.35, h * 0.45, 5), '#5b4630', x, h * 0.22, z]);
        tr.push([new T.ConeGeometry(spread, h * 0.9, 7), variant < 0.5 ? '#2f6b34' : '#3f7d3a', x, h * 0.45 + h * 0.45, z]);
      }
    }
    add(new T.Mesh(own(merge(T, tr)), own(new T.MeshBasicMaterial({ vertexColors: true }))));
    // 校庭の端の簡易ベンチ（ベンチと数人）
    const cm = crowdMat(40, '#7d878d', THEME.crowd, 9);
    stand([-14, Z0 + 1.6], [14, Z0 + 1.6], [0, 1], 0, 2.6, 0.4, 1.6, cm);
  }

  if (detail) {
    const flags = [];
    addPennants(T, flags, -BZ + 0.5, detail > 1 ? 3 : 2);
    add(new T.Mesh(own(merge(T, flags)), own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))));
    if (ss === 'school' || ss === 'basic') {
      const trees = [], R = rng(436);
      const count = detail > 1 ? 10 : 7;
      for (const side of [-1, 1]) for (let i = 0; i < count; i++) {
        const x = side * ((ss === 'school' ? 46 : 24) + i * 4.8 + R() * 2);
        const z = -Z0 - 11 - R() * 7;
        addTree(T, trees, x, z, 5.2 + R() * 3.7, 2.1 + R() * 0.8, i % 3 !== 1);
      }
      add(new T.Mesh(own(merge(T, trees)), own(new T.MeshBasicMaterial({ vertexColors: true }))));
    }
  }

  // 得点の歓声: 観客席の模様を揺らす（k=0〜1の強さ。0 で元に戻す）
  const crowd = owned.filter((o) => o.isMaterial && o.map && o.map.userData.crowd);
  const cheer = (k, t) => { for (const m of crowd) { m.map.offset.y = k * 0.05 * Math.abs(Math.sin(t * 9)); m.map.offset.x = k * 0.02 * Math.sin(t * 5); } };
  // (x, z) で視線を遮る物の上端の高さ（m。無ければ 0）。view3d.js のカメラがこれより上を通るように持ち上げる（B118）
  const occH = (x, z) => {
    let h = 0;
    for (const r of occ) {
      const u = r.alongX ? x : z, f = ((r.alongX ? z : x) - r.c0) * r.dir / r.run;
      if (f >= 0 && f <= 1 && u >= r.a0 && u <= r.a1) h = Math.max(h, r.y0 + (r.y1 - r.y0) * f);
    }
    return h;
  };
  return { group, cheer, setBenchKits, occH, dispose() { for (const o of owned) o.dispose?.(); } };
}
