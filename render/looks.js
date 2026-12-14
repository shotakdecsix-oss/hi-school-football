// 選手の見た目（3D）。体の形・髪・顔のテクスチャ・背番号を作る部品。動きは view3d.js（runPose）。
// 顔は sim の顔の種（data/faceparts.js。選手画像 ui/portrait.js と同じ特徴）から canvas に描いて頭に貼る。
// 寸法はメートル。原点は足の付け根・肩など関節（view3d.js の mkFigure が組み立てる）。体の前は +x。
import * as T from './vendor/three.min.js';
import { EMBLEM_SHAPES, EMBLEM_MARKS } from '../data/emblem.js';
import {
  faceFeatures, hairPaths, hairColor, FACE_SKIN, FACE_HAIR, shavedSides,
  BEARD_PATHS, EXTRA_BROWS, browColor, HEAD_W, HEAD_CHIN, headPath,
} from '../data/faceparts.js';

const TAU = Math.PI * 2;
export const DIM = { hip: 0.88, thigh: 0.41, shank: 0.39, ankle: 0.08, waist: 0.10, shoulder: 0.455, neck: 0.55, headY: 0.11, hipZ: 0.095, shZ: 0.235, upArm: 0.29, foreArm: 0.26 };
export const HEAD_K = 3.0; // 頭の拡大（パワプロ風。顔が小さくて見分けにくいので。1 で等身大）。首の付け根を中心に頭の組（頭・髪・耳・鼻）全体を掛ける
export const HR = { x: 0.105, y: 0.125, z: 0.095 }; // 頭の半径（前後・上下・左右）
export const BOOTS = ['#141414', '#ececec', '#d9362b', '#2b6cff', '#e6c200', '#1db954'];

const shade = (hex, f) => '#' + new T.Color(hex).multiplyScalar(f).getHexString();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---- 形（輪切りをつないだ曲面。y の昇順で与える。色は輪ごと）----
export function loft(rings, seg = 12, capTop = false, capBottom = false) {
  const pos = [], col = [], idx = [], c = new T.Color(), n = rings.length;
  for (const r of rings) {
    c.set(r.c || '#ffffff');
    for (let j = 0; j < seg; j++) { const a = TAU * j / seg; pos.push((r.cx || 0) + r.rx * Math.cos(a), r.y, (r.cz || 0) + r.rz * Math.sin(a)); col.push(c.r, c.g, c.b); }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * seg + j, b = i * seg + (j + 1) % seg, cc = (i + 1) * seg + j, d = (i + 1) * seg + (j + 1) % seg;
    idx.push(a, cc, b, b, cc, d);
  }
  const cap = (i, up) => { // 端のふた（中心の点から扇）
    const r = rings[i], base = pos.length / 3; c.set(r.c || '#ffffff');
    pos.push(r.cx || 0, r.y, r.cz || 0); col.push(c.r, c.g, c.b);
    for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; if (up) idx.push(base, b, a); else idx.push(base, a, b); }
  };
  if (capTop) cap(n - 1, true);
  if (capBottom) cap(0, false);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 部品を1つにまとめる。[geo, hex|null, x, y, z]。geo に color があればそれを使う（hex があれば掛けずに上書き）
export function bake(parts) {
  const pos = [], nor = [], col = [], c = new T.Color();
  for (const [geo, hex, x, y, z] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, k = g.attributes.color;
    if (hex) c.set(hex);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i) + (x || 0), p.getY(i) + (y || 0), p.getZ(i) + (z || 0));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      if (hex || !k) col.push(c.r, c.g, c.b); else col.push(k.getX(i), k.getY(i), k.getZ(i));
    }
    geo.dispose(); if (g !== geo) g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return out;
}

// ---- 体（kit=ユニフォーム、skin=肌、W=体格 {t 胴の太さ, l 手足の太さ}。seg=輪の分割数）----
// 縦縞・左右半分: 輪の頂点を角度で塗り分ける（base の色の頂点だけ。step 個ずつで色を切り替える）
function paintAround(g, nRings, sg, base, sub, pat, step) {
  const col = g.attributes.color, a = new T.Color(base), b = new T.Color(sub), n = nRings * sg;
  for (let i = 0; i < n; i++) {
    if (Math.abs(col.getX(i) - a.r) + Math.abs(col.getY(i) - a.g) + Math.abs(col.getZ(i) - a.b) > 0.01) continue;
    const j = i % sg, on = pat === 'v' ? Math.floor(j / step) % 2 : (j > 0 && j < sg / 2 ? 1 : 0);
    if (on) col.setXYZ(i, b.r, b.g, b.b);
  }
}
export function torsoGeo(kit, skin, W, seg) { // 原点=腰（胸の回る軸）。肩の高さ 0.5・首の上 0.58。kit.pat（'v' 縦縞・'h' 横縞・'half' 左右半分）と kit.sub（もう1色）で柄
  const s = kit.shirt, tr = shade(s, 0.78), t = W.t, pat = kit.sub ? kit.pat : null;
  let rings = [
    { y: -0.03, rx: 0.100 * t, rz: 0.150 * t, c: s }, { y: 0.10, rx: 0.108 * t, rz: 0.158 * t, c: s }, { y: 0.22, rx: 0.118 * t, rz: 0.180 * t, c: s },
    { y: 0.34, rx: 0.128 * t, rz: 0.208 * t, c: s }, { y: 0.43, rx: 0.120 * t, rz: 0.222 * t, c: s }, { y: 0.48, rx: 0.098 * t, rz: 0.200 * t, c: s },
    { y: 0.505, rx: 0.062, rz: 0.100, c: s }, { y: 0.512, rx: 0.056, rz: 0.066, c: tr }, { y: 0.522, rx: 0.052, rz: 0.058, c: skin },
    { y: 0.58, rx: 0.046, rz: 0.050, c: skin },
  ];
  if (pat === 'h') { // 横縞: 帯の境目に、ほぼ同じ高さの輪を2つ置いて色をくっきり切り替える
    const base = rings.slice(0, 6), at = (y, k) => { for (let i = 0; i < 5; i++) if (y <= base[i + 1].y) { const u = (y - base[i].y) / (base[i + 1].y - base[i].y); return base[i][k] + (base[i + 1][k] - base[i][k]) * u; } return base[5][k]; };
    const out = [], N = 6, y0 = base[0].y, y1 = base[5].y, dy = (y1 - y0) / N;
    for (let k = 0; k < N; k++) for (const [y, e] of [[y0 + k * dy + 0.002, 0], [y0 + (k + 1) * dy - 0.002, 0]]) out.push({ y, rx: at(y, 'rx'), rz: at(y, 'rz'), c: k % 2 ? kit.sub : s });
    rings = [...out, ...rings.slice(6)];
  }
  const sg = pat === 'v' || pat === 'half' ? Math.max(seg, 36) : seg, g = loft(rings, sg, true);
  if (pat === 'v' || pat === 'half') paintAround(g, rings.length, sg, s, kit.sub, pat, 3); // 縦縞・左右半分: 胴の輪の頂点を角度で塗り分ける
  return g;
}
export function pelvisGeo(kit, W, seg) { // 原点=股関節の高さ。上の帯はシャツの裾（胴は腰でねじれるので、裾は骨盤側に持たせて交差のギザギザを避ける）
  const s = kit.shorts, h = kit.shirt, t = W.t;
  return loft([{ y: -0.06, rx: 0.100 * t, rz: 0.160 * t, c: s }, { y: 0.0, rx: 0.116 * t, rz: 0.174 * t, c: s }, { y: 0.06, rx: 0.120 * t, rz: 0.178 * t, c: s },
    { y: 0.064, rx: 0.122 * t, rz: 0.180 * t, c: h }, { y: 0.10, rx: 0.112 * t, rz: 0.166 * t, c: h }, { y: 0.15, rx: 0.098 * t, rz: 0.146 * t, c: h }], seg, true);
}
export function thighGeo(kit, skin, W, seg) { // 付け根から膝まで（下へ）。上の約半分はパンツ
  const l = W.l, s = kit.shorts, k = skin;
  return bake([[loft([
    { y: -0.41, rx: 0.056 * l, rz: 0.056 * l, c: k }, { y: -0.34, rx: 0.063 * l, rz: 0.063 * l, c: k }, { y: -0.215, rx: 0.077 * l, rz: 0.077 * l, c: k },
    { y: -0.21, rx: 0.087 * l, rz: 0.087 * l, c: s }, { y: -0.08, rx: 0.088 * l, rz: 0.088 * l, c: s }, { y: -0.03, rx: 0.060 * l, rz: 0.060 * l, c: s }, { y: 0.0, rx: 0.030 * l, rz: 0.030 * l, c: s },
  ], seg, true, false), null, 0, 0, 0], [new T.SphereGeometry(0.058 * l, seg, 6), k, 0, -0.41, 0]]);
}
export function shankGeo(kit, skin, W, seg) { // 膝から足首まで（下へ）。ソックスは膝の少し下から
  const l = W.l, k = kit.socks;
  return loft([
    { y: -0.39, rx: 0.036 * l, rz: 0.036 * l, c: k }, { y: -0.33, rx: 0.040 * l, rz: 0.042 * l, c: k }, { y: -0.14, rx: 0.056 * l, rz: 0.058 * l, c: k },
    { y: -0.07, rx: 0.052 * l, rz: 0.052 * l, c: k }, { y: -0.065, rx: 0.052 * l, rz: 0.052 * l, c: skin }, { y: 0.0, rx: 0.054 * l, rz: 0.054 * l, c: skin },
  ], seg, false, true);
}
export function bootGeo(color, seg) { // 足首の下。つま先は +x
  const e = new T.SphereGeometry(1, seg, Math.max(5, seg - 3)); e.scale(0.125, 0.04, 0.05);
  const a = new T.SphereGeometry(0.044, seg, 5), sole = new T.BoxGeometry(0.255, 0.014, 0.086);
  return bake([[e, color, 0.045, -0.046, 0], [a, color, 0, -0.01, 0], [sole, '#1b1b1b', 0.04, -0.079, 0]]);
}
export function armUpGeo(kit, skin, W, seg) { // 肩から肘まで（下へ）。上の約半分は袖。柄（kit.pat・kit.sub）は袖にも
  const l = W.l, s = kit.shirt, pat = kit.sub ? kit.pat : null;
  let rings = [{ y: -0.29, rx: 0.040 * l, rz: 0.040 * l, c: skin }, { y: -0.2, rx: 0.045 * l, rz: 0.045 * l, c: skin }, { y: -0.17, rx: 0.052 * l, rz: 0.052 * l, c: s }, { y: -0.02, rx: 0.056 * l, rz: 0.056 * l, c: s }];
  if (pat === 'h') { // 横縞: 袖口から肩へ 色を4つの帯に
    const out = [], N = 4, y0 = -0.17, dy = 0.15 / N;
    for (let k = 0; k < N; k++) for (const y of [y0 + k * dy + 0.002, y0 + (k + 1) * dy - 0.002]) { const r = (0.052 + 0.004 * (y - y0) / 0.15) * l; out.push({ y, rx: r, rz: r, c: k % 2 ? kit.sub : s }); }
    rings = [...rings.slice(0, 2), ...out];
  }
  const sg = pat === 'v' || pat === 'half' ? Math.max(seg, 12) : seg, g = loft(rings, sg, true, false);
  if (pat === 'v' || pat === 'half') paintAround(g, rings.length, sg, s, kit.sub, pat, 2);
  return bake([[g, null, 0, 0, 0], [new T.SphereGeometry(0.054 * l, seg, 6), s, 0, 0.005, 0], [new T.SphereGeometry(0.041 * l, seg, 5), skin, 0, -0.29, 0]]);
}
export function armLowGeo(skin, W, seg) { // 肘から手首・手（下へ）
  const l = W.l, h = new T.SphereGeometry(1, seg, 5); h.scale(0.032, 0.05, 0.024);
  return bake([[loft([{ y: -0.26, rx: 0.029 * l, rz: 0.029 * l, c: skin }, { y: -0.12, rx: 0.037 * l, rz: 0.038 * l, c: skin }, { y: 0.0, rx: 0.041 * l, rz: 0.041 * l, c: skin }], seg, false, true), null, 0, 0, 0], [h, skin, 0.004, -0.31, 0]]);
}

// ---- 頭（顔のテクスチャを前から貼る）。原点=首の上。中心は y=DIM.headY ----
export function headGeo(seg, faceSides = false) {
  const g = new T.SphereGeometry(1, seg + 4, seg), p = g.attributes.position, uv = g.attributes.uv;
  g.scale(HR.x, HR.y, HR.z);
  for (let i = 0; i < p.count; i++) { // 前から見た平面の座標。後ろ半分は、肌色で塗った端（角）の1点へ
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const u = 0.5 + z / (2 * HR.z), v = 0.5 + y / (2 * HR.y);
    if (faceSides) {
      // 頬のひげを背面へ引き延ばさないよう、左右それぞれの肌色の端につなぐ。
      const longitude = uv.getX(i), back = clamp(Math.abs(longitude - 0.5) * 4 - 1, 0, 1);
      const edge = longitude < 0.5 ? 1 : 0;
      uv.setXY(i, u + (edge - u) * back, v);
    } else if (x >= -0.01) uv.setXY(i, u, v); else uv.setXY(i, 0.01, 0.01);
  }
  g.translate(0, DIM.headY, 0);
  return g;
}
const spike = (az, el, r, h, sc = 1) => { // 頭の表面から外へ向く円錐。az=向き（0=前 +x）、el=仰角。（同梱の three には Quaternion が無いので回転は2回で）
  const cx = Math.cos(el) * Math.cos(az), cy = Math.sin(el), cz = Math.cos(el) * Math.sin(az), g = new T.ConeGeometry(r, h, 6);
  g.translate(0, h * 0.45, 0); g.rotateZ(el - Math.PI / 2); g.rotateY(-az);
  return [g, FACE_HAIR, cx * HR.x * sc, cy * HR.y * sc + DIM.headY, cz * HR.z * sc];
};
// 髪の殻 [覆う角（上の軸から。π の何倍）, 頭に対する大きさ, 後ろへの傾き]。大きさは 1.035 以上（小さいと面の粗さで頭が透ける）。試験 hair:
export const CAPS = [
  [0.48, 1.06, 0.5], [0.48, 1.06, 0.42], [0.44, 1.035, 0.5],
  [0.5, 1.06, 0.4], [0.49, 1.06, 0.45], [0.44, 1.05, 0.5],
  [0.5, 1.05, 0.45], [0.47, 1.06, 0.5], [0.5, 1.07, 0.3],
  [0.47, 1.055, 0.45], [0.47, 1.055, 0.45], [0.44, 1.04, 0.48],
  [0.48, 1.09, 0.35], [0.48, 1.06, 0.55], [0.45, 1.055, 0.50],
  null, [0.5, 1.08, 0.32], [0.47, 1.06, 0.47],
];
const capG = ([th, sc, tilt]) => { const g = new T.SphereGeometry(1, 24, 12, 0, TAU, 0, th * Math.PI); g.rotateZ(tilt); g.scale(HR.x * sc, HR.y * sc, HR.z * sc); g.translate(0, DIM.headY, 0); return g; };
const blob = (sx, sy, sz, x, y, z, rz = 0) => { const g = new T.SphereGeometry(1, 8, 6); g.scale(sx, sy, sz); g.rotateZ(rz); return [g, FACE_HAIR, x, y + DIM.headY, z]; };
export function hairParts(style, band, color = FACE_HAIR, skin = FACE_SKIN[0]) { // 帽子のような殻（前の生え際は高く・後ろは低く）に、髪型ごとの束をのせる
  const P = [], C = Math.PI, H = FACE_HAIR;
  const ring = (n, el0, h, r, a0 = 0.5) => { for (let i = 0; i < n; i++) P.push(spike(1.15 + (C * 2 - 2.3) * (i + 0.5) / n, el0 + ((i * 7) % 3) * 0.1, r, h)); }; // 前（az=0 付近）は避ける
  if (style === 0) { P.push([capG(CAPS[style]), H, 0, 0, 0]); ring(9, 0.95, 0.085, 0.03, 0.7); }
  else if (style === 1) P.push([capG(CAPS[style]), H, 0, 0, 0], blob(0.045, 0.06, 0.098, 0.078, 0.066, 0, -0.3), blob(0.04, 0.05, 0.03, 0.07, 0.04, 0.075, -0.2));
  else if (style === 2) P.push([capG(CAPS[style]), H, 0, 0, 0]);
  else if (style === 3) P.push([capG(CAPS[style]), H, 0, 0, 0], blob(0.04, 0.05, 0.05, 0.078, 0.066, 0.06, -0.3), blob(0.04, 0.05, 0.05, 0.078, 0.066, -0.06, -0.3));
  else if (style === 4) P.push([capG(CAPS[style]), H, 0, 0, 0], blob(0.05, 0.05, 0.075, 0.074, 0.07, 0.03, -0.4), blob(0.035, 0.055, 0.03, 0.06, 0.03, 0.08, -0.2));
  else if (style === 5) P.push([capG(CAPS[style]), H, 0, 0, 0], [new T.CylinderGeometry(0.07, 0.078, 0.04, 16), H, -0.016, DIM.headY + HR.y * 0.98, 0]);
  else if (style === 6) { P.push([capG(CAPS[style]), H, 0, 0, 0]); for (let i = 0; i < 11; i++) { const a = 1.0 + i * 0.5, e = 0.7 + (i % 3) * 0.28; P.push(blob(0.034, 0.034, 0.034, Math.cos(e) * Math.cos(a) * HR.x, Math.sin(e) * HR.y * 1.02, Math.cos(e) * Math.sin(a) * HR.z)); } }
  else if (style === 7) { P.push([capG(CAPS[style]), H, 0, 0, 0]); ring(8, 1.0, 0.14, 0.026, 0.6); }
  else if (style === 8) { P.push([capG(CAPS[8]), H, 0, 0, 0], blob(0.08, 0.108, 0.104, -0.038, -0.016, 0)); // ロン毛: 後頭部の髪はあごの高さ（-0.125）まで
    for (const z of [-1, 1]) P.push(blob(0.045, 0.085, 0.034, -0.05, -0.09, 0.078 * z, 0), blob(0.032, 0.07, 0.022, -0.012, -0.028, 0.097 * z)); // 左右の束。首の後ろの外側から肩へかかる・耳の前の束
    P.push(blob(0.036, 0.095, 0.078, -0.064, -0.082, 0)); // 背中の真ん中にかかる髪。胴より細く後ろなので、正面からは胴に隠れる（試験 hair:）
  }
  else if (CAPS[style]) {
    const [arc, scale, tilt] = CAPS[style];
    if (shavedSides(style)) {
      const stubble = '#' + new T.Color(skin).lerp(new T.Color(color), 0.55).getHexString();
      P.push([capG(CAPS[style]), stubble]);
      if (style === 14) {
        // ソフトモヒカンは中央の列だけ盛り上げ、両側の刈り上げを残す。
        for (const [x, y, rz] of [[-0.057, 0.109, 0.45], [-0.006, 0.127, 0.15], [0.048, 0.113, -0.35]]) {
          P.push(blob(0.044, 0.035, 0.034, x, y, 0, rz));
        }
      } else {
        P.push([capG([style === 11 ? 0.36 : 0.34, scale + 0.025, tilt - 0.08]), H]);
        if (style === 9) {
          for (const z of [-0.042, 0, 0.042]) P.push(blob(0.045, 0.026, 0.031, 0.058, 0.103, z, -0.4));
        } else if (style === 10) P.push(blob(0.055, 0.060, 0.082, 0.057, 0.086, 0.016, -0.38));
      }
    } else {
      P.push([capG([arc, scale, tilt]), H]);
      if (style === 12) P.push(blob(0.050, 0.053, 0.090, 0.065, 0.080, 0, -0.22));
      if (style === 13) {
        for (const z of [-0.04, 0, 0.04]) P.push(blob(0.093, 0.025, 0.024, -0.022, 0.116 - Math.abs(z) * 0.20, z, 0.04));
      }
      if (style === 16) {
        P.push(blob(0.082, 0.108, 0.104, -0.042, -0.016, 0));
        for (const side of [-1, 1]) {
          P.push(blob(0.055, 0.062, 0.029, -0.030, -0.015, side * 0.087, 0.3));
          P.push(blob(0.043, 0.052, 0.034, -0.043, -0.063, side * 0.077, -0.35));
          P.push(blob(0.037, 0.050, 0.027, -0.061, -0.098, side * 0.090, -0.3));
        }
      }
      if (style === 17) P.push(blob(0.041, 0.039, 0.043, -0.079, 0.118, 0, 0.18));
    }
  }
  if (band) { const t = new T.CylinderGeometry(0.1, 0.1, 0.024, 18, 1, true); t.scale(1.05, 1, 0.95); P.push([t, '#e5e8d2', 0, DIM.headY + 0.04, 0]); } // 白い鉢巻き（開いた輪。同梱の three に Torus は無い）
  const out = color === FACE_HAIR ? P : P.map((a) => (a[1] === FACE_HAIR ? [a[0], color, ...a.slice(2)] : a)); // 髪の色を差し替え（鉢巻きはそのまま）
  return out;
}
// 耳・鼻（頭に付ける小さな出っ張り。肌色）
export function headBits(skin, earBig) {
  const e = earBig ? 0.027 : 0.022, nose = new T.SphereGeometry(1, 6, 5); nose.scale(0.016, 0.02, 0.016);
  const ear = (z) => { const g = new T.SphereGeometry(1, 6, 5); g.scale(0.012, e * 1.2, e); return [g, shade(skin, 0.94), 0, DIM.headY - 0.005, z]; };
  return [ear(HR.z * 0.99), ear(-HR.z * 0.99), [nose, shade(skin, 0.93), HR.x * 0.98, DIM.headY - 0.015, 0]];
}

// ---- 顔のテクスチャ（portrait.js の SVG と同じ特徴・座標。smile=-1〜1・open=口を開ける）----
export function drawFace(ctx, S, f, smile = 0, open = 0) {
  const skin = FACE_SKIN[f.skin], sx = S / 42.7, sy = S / 47.4, ox = S / 2 - 24 * sx, oy = S / 2 - 27 * sy;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = skin; ctx.fillRect(0, 0, S, S);
  ctx.setTransform(sx, 0, 0, sy, ox, oy);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (f.hair === 15) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fill(new Path2D(hairPaths[15]));
  }
  if (f.beard) {
    ctx.save();
    ctx.clip(new Path2D(headPath(f.shape)));
    ctx.translate(24, HEAD_CHIN[f.shape] - 48);
    ctx.scale(HEAD_W[f.shape] / 17, 1);
    ctx.translate(-24, 0);
    ctx.fillStyle = f.beard === 1 ? 'rgba(0, 0, 0, 0.28)' : hairColor(f);
    ctx.fill(new Path2D(BEARD_PATHS[f.beard]));
    ctx.restore();
  }
  const space = [7, 9, 6][f.spacing], ey = 27 + (f.shape === 2 ? 2 : 0), eh = [3.5, 1.5, 2.7, 4, 2][f.eyes];
  for (const side of [-1, 1]) {
    const x = 24 + side * space, tilt = f.eyes === 2 ? side * 1.8 : f.eyes === 4 ? -side * 1.5 : 0;
    ctx.save(); ctx.translate(x, ey); ctx.rotate(tilt * 5 * Math.PI / 180); ctx.translate(-x, -ey);
    const lens = new Path2D(`M${x - 4.2} ${ey}Q${x} ${ey - eh} ${x + 4.2} ${ey}Q${x} ${ey + eh} ${x - 4.2} ${ey}Z`);
    ctx.fillStyle = '#fff7e9'; ctx.fill(lens); ctx.strokeStyle = '#1e2b24'; ctx.lineWidth = 1.5; ctx.stroke(lens);
    ctx.fillStyle = '#17261e'; ctx.beginPath(); ctx.ellipse(x, ey, f.eyes === 3 ? 1.8 : 1.5, Math.min(eh, 2.1), 0, 0, TAU); ctx.fill();
    if (f.brow >= 4) {
      ctx.translate(x, ey - 27);
      ctx.scale(-side, 1);
      ctx.translate(-17, 0);
      ctx.fillStyle = browColor(f);
      ctx.fill(new Path2D(EXTRA_BROWS[f.brow - 4]));
    } else {
      ctx.strokeStyle = browColor(f); ctx.lineWidth = f.brow === 0 ? 3.2 : 2.2;
      ctx.stroke(new Path2D(`M${x - 4} ${ey - 5}q4 ${f.brow - 2} 8 ${f.brow === 3 ? 2 : -1}`));
    }
    ctx.restore();
  }
  ctx.strokeStyle = '#8d5a42'; ctx.lineWidth = 1.5; ctx.stroke(new Path2D(['M24 29l-3 8h5', 'M24 31v4l3 2h-6', 'M24 29q-4 7 1 8l3-1', 'm24 31-1 5h2'][f.nose]));
  if (open > 0) { ctx.fillStyle = '#7a2e2e'; ctx.beginPath(); ctx.ellipse(24, 41.5, 4.2 + f.mouth * 0.4, 1.6 + 2.4 * open, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#633f31'; ctx.lineWidth = 1.2; ctx.stroke(); }
  else { ctx.strokeStyle = '#633f31'; ctx.lineWidth = f.mouth === 3 ? 2.4 : 1.6; ctx.stroke(new Path2D(`M${18 - f.mouth} 41q${6 + f.mouth} ${smile * 3 + (f.mouth === 2 ? 1 : 0)} ${12 + f.mouth * 2} 0`)); }
  if (f.mark === 1) { ctx.fillStyle = '#a57250'; [12, 15, 34, 37].forEach((x, i) => { ctx.beginPath(); ctx.arc(x, 34 + i % 2, 1, 0, TAU); ctx.fill(); }); }
  else if (f.mark === 2) { ctx.strokeStyle = '#f4dbc0'; ctx.lineWidth = 1.8; ctx.stroke(new Path2D('m35 34 5 3 M34 36l5 3')); }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
export function faceTex(seed, S = 128, smile = 0, overrides) {
  const f = faceFeatures(seed, overrides), c = document.createElement('canvas'); c.width = c.height = S;
  drawFace(c.getContext('2d'), S, f, smile, 0);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 2;
  t.userData = { f, S };
  return t;
}
export function setExpression(tex, smile, open) { const { f, S } = tex.userData; drawFace(tex.image.getContext('2d'), S, f, smile, open); tex.needsUpdate = true; }

// ---- 背番号（背中に貼る板の絵）----
export function numberTex(no, shirt, patternColor = shirt) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), col = new T.Color(shirt), sub = new T.Color(patternColor);
  const light = (0.3 * (col.r + sub.r) + 0.59 * (col.g + sub.g) + 0.11 * (col.b + sub.b)) / 2 > 0.4;
  g.font = 'bold 46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = light ? '#ffffff' : '#151515'; g.strokeText(String(no), 32, 34);
  g.fillStyle = light ? '#151515' : '#ffffff'; g.fillText(String(no), 32, 34);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
}

// ---- 自校の校章（胸に貼る板の絵）----
export function emblemTex(e) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.scale(2, 2); g.lineJoin = 'round';
  const shape = new Path2D(EMBLEM_SHAPES[e.shape]);
  g.fillStyle = e.field; g.fill(shape); g.strokeStyle = e.edge; g.lineWidth = 2.4; g.stroke(shape);
  g.fillStyle = e.mark; g.fill(new Path2D(EMBLEM_MARKS[e.sign]));
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
}

// 種から見た目の決まりを作る（顔の特徴・肌・体格・スパイクの色）。体格は選手の身長・体重があればそれを使う
export function lookOf(seed, h = 175, w = 0, no = 0, overrides) {
  const f = faceFeatures(seed, overrides), hh = clamp(h, 150, 195), bulk = w > 0 ? clamp(w / ((hh - 100) * 0.82), 0.85, 1.2) : 1;
  const bd = ((seed >>> 3) % 21 - 10) / 10; // -1（細身）〜+1（がっしり）
  const sy = hh / 177, sx = sy * (0.97 + 0.03 * bulk) * (1 + 0.035 * bd);
  return { seed, f, skin: FACE_SKIN[f.skin], hair: hairColor(f), sx, sy, W: { t: 1 + 0.07 * bd + 0.5 * (bulk - 1), l: 1 + 0.06 * bd + 0.5 * (bulk - 1) }, boot: BOOTS[(seed >>> 7) % BOOTS.length], no, band: f.mark === 3, earBig: f.mark === 0 };
}
