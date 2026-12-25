// 髪から頭がはみ出していないかを測る（見た目だけ）。3D: render/looks.js の頭と髪の形、2D: data/faceart2d.js の髪と頭の輪郭（ui/portrait.js が使う）。
// 使い方: node tools/haircheck.js（試験 hair: も同じ関数を使う）
import { headGeo, hairParts, torsoGeo, CAPS, HR, DIM, HEAD_K } from '../render/looks.js';
import { hairPaths } from '../data/faceparts.js';
import { hairGeometry, headOutline, SHAPE_SPEC } from '../data/faceart2d.js';

// 原点（頭の中心）から向き d へ伸ばした線が三角形の集まりと交わる、いちばん遠い距離（0=交わらない）
function reach(tris, d) {
  let best = 0;
  for (const [a, e1, e2] of tris) {
    const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (Math.abs(det) < 1e-12) continue;
    const s = [-a[0], -a[1], -a[2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det; if (u < -1e-6 || u > 1 + 1e-6) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < -1e-6 || u + v > 1 + 1e-6) continue;
    best = Math.max(best, (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det);
  }
  return best;
}
const triangles = (g, off) => {
  const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, T = [];
  const v = (i) => { const k = ix ? ix.getX(i) : i; return [p.getX(k) + off[0], p.getY(k) + off[1], p.getZ(k) + off[2]]; };
  for (let i = 0; i < n; i += 3) { const a = v(i), b = v(i + 1), c = v(i + 2); T.push([a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]]); }
  return T;
};
// 髪の殻が覆うはずの範囲（縁から margin rad 内側）で、頭の表面が髪より外に出ている向きの数と、出ている最大の長さ（頭の中心からの距離・m）
export function poke3d(style, seg, margin = 0.08, centerY = 0.11) {
  if (CAPS[style] === null) return { n: 0, bad: 0, max: 0 }; // スキンヘッド
  const off = [0, -centerY, 0], head = triangles(headGeo(seg), off);
  const hair = hairParts(style, false).flatMap(([g, , x = 0, y = 0, z = 0]) => triangles(g, [x, y - centerY, z]));
  const [th, , tilt] = CAPS[style], lim = th * Math.PI - margin, ct = Math.cos(tilt), st = Math.sin(tilt);
  let n = 0, bad = 0, max = 0;
  for (let i = 0; i <= 24; i++) for (let j = 0; j < 72; j++) {
    const t = lim * i / 24, a = j / 72 * Math.PI * 2, u = [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)];
    const v = [(u[0] * ct - u[1] * st) * HR.x, (u[0] * st + u[1] * ct) * HR.y, u[2] * HR.z], l = Math.hypot(...v), d = v.map((q) => q / l);
    const h = reach(head, d), c = reach(hair, d); n++;
    if (h - c > 0.0001) { bad++; max = Math.max(max, h - c); }
  }
  return { n, bad, max };
}

// あごの下と顔の前: 正面から見て、あごより下の真ん中（横 mid m 未満）の髪は胴の後ろに隠れ、胴の輪郭からはみ出さない。あごに近い高さより下の髪は顔の前へ回り込まない。
// 返すのは違反した頂点の数。座標は頭の組（原点=首の上）。胴は胸の座標なので、頭の座標へは HEAD_K 倍して首の高さを足す
export function chin3d(style, mid = 0.043) {
  const g = torsoGeo({ shirt: '#ff0000', shorts: '#ffffff', socks: '#ff0000' }, '#e9bd99', { t: 1, l: 1 }, 14), p = g.attributes.position, rows = new Map();
  for (let i = 0; i < p.count; i++) { const y = +p.getY(i).toFixed(3); rows.set(y, Math.max(rows.get(y) || 0, Math.abs(p.getZ(i)))); }
  const R = [...rows].sort((a, b) => a[0] - b[0]);
  const half = (y) => { for (let i = 1; i < R.length; i++) if (y <= R[i][0]) { const [a, u] = R[i - 1], [b, v] = R[i]; return y < a ? 0 : u + (v - u) * (y - a) / (b - a); } return 0; };
  const chin = DIM.headY - HR.y; let under = 0, front = 0;
  for (const [geo, , x = 0, y = 0, z = 0] of hairParts(style, false)) {
    for (const [p0, e1, e2] of triangles(geo, [x, y, z])) for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6 - i; j++) { // 面の中も点で調べる
      const [vx, vy, vz] = [0, 1, 2].map((k) => p0[k] + e1[k] * i / 6 + e2[k] * j / 6);
      if (vy < chin - 0.001 && Math.abs(vz) < mid && !(vx < 0 && HEAD_K * Math.abs(vz) <= half(DIM.neck + HEAD_K * vy) + 0.004)) under++;
      if (vy < DIM.headY - 0.05 && vx > 0.03 && (vx / HR.x) ** 2 + ((vy - DIM.headY) / HR.y) ** 2 + (vz / HR.z) ** 2 > 1) front++; // 頭の中に隠れる面は数えない
    }
  }
  return { under, front };
}

// SVG の道（M L Q C Z。大文字・小文字と数の続け書き）を折れ線にする
export function flatten(d) {
  const tok = d.match(/[A-Za-z]|-?\d*\.?\d+/g), paths = []; let P, i = 0, c = '', x = 0, y = 0;
  const num = () => +tok[i++];
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i])) c = tok[i++];
    const rel = c === c.toLowerCase(), C = c.toUpperCase(), X = () => num() + (rel ? x : 0), Y = () => num() + (rel ? y : 0);
    if (C === 'Z') continue;
    if (C === 'M' || C === 'L') {
      const nx = X(), ny = Y(); x = nx; y = ny;
      if (C === 'M') { P = []; paths.push(P); c = rel ? 'l' : 'L'; }
      P.push([x, y]);
    }
    else if (C === 'Q') { const ax = X(), ay = Y(), bx = X(), by = Y(); for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t; P.push([u * u * x + 2 * u * t * ax + t * t * bx, u * u * y + 2 * u * t * ay + t * t * by]); } x = bx; y = by; }
    else if (C === 'C') { const ax = X(), ay = Y(), bx = X(), by = Y(), ex = X(), ey = Y(); for (let k = 1; k <= 16; k++) { const t = k / 16, u = 1 - t; P.push([u * u * u * x + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * ex, u * u * u * y + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * ey]); } x = ex; y = ey; }
    else throw new Error('未対応の命令 ' + c);
  }
  return paths;
}
const inside = (P, x, y) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [c, d] = P[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) r = !r; } return r; };
// 2D: 頭の輪郭の上の部分（y<=yMax）で、髪（前・後ろ・刈り上げ）の外に出ている点の数。スキンヘッドと、横を刈らないモヒカン類は対象外なし
export function poke2d(style, shape, yMax = 14) {
  const g = hairGeometry(style, shape);
  if (g.bald) return { n: 0, bad: 0 };
  const contours = [g.main, g.back, g.shaved].filter(Boolean).flatMap(flatten);
  let n = 0, bad = 0;
  for (const P of flatten(headOutline(shape))) for (const [x, y] of P) {
    if (y > yMax) continue; n++; if (!contours.some(Q => inside(Q, x, y + 0.3))) bad++;
  }
  return { n, bad };
}

if (process.argv[1] && process.argv[1].endsWith('haircheck.js')) {
  for (let s = 0; s < hairPaths.length; s++) {
    if (CAPS[s] === null) { console.log(`髪型${s}  スキンヘッド（髪の殻なし）`); continue; }
    const { under, front } = chin3d(s), checks3d = [14, 10, 8].map(g => poke3d(s, g));
    const checks2d = SHAPE_SPEC.map((_, shape) => poke2d(s, shape));
    console.log(`髪型${s}  あごの下 ${under}・顔の前 ${front}`);
    console.log(`髪型${s}  3D(画質高/中/低) ${checks3d.map(r => `${r.bad}/${r.n} 最大${(r.max * 1000).toFixed(1)}mm`).join('  ')}  2D(顔の幅5種) ${checks2d.map(r => `${r.bad}/${r.n}`).join(' ')}`);
    if (under || front || [...checks3d, ...checks2d].some(r => r.bad)) process.exitCode = 1;
  }
}
