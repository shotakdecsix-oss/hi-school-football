// BVH・FBX で共通の変換（モーションキャプチャの骨 → 今の3D人形 render/looks.js の関節角）。tools/mocap2pose.mjs・tools/fbx2pose.mjs が使う。
import { DIM } from '../../render/looks.js';
import { v, q } from './bvh.mjs';
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const M = q.axis([0, 1, 0], Math.PI / 2); // BVH（前 +z・左 +x）→ 人形（前 +x・右 +z）
const SOLE = [[-0.0875, -0.086, 0], [0.04, -0.086, 0], [0.165, -0.075, 0]]; // 足首の Group から見た靴底（looks.js bootGeo）

// 骨の向き d・次の骨の向き s から、ちょうつがい軸が local z になる姿勢と曲げ角を作る。bend = +1（肘: 前へ）/ -1（膝: 後ろへ）
export function hinge(d, s, ref, bend) {
  let beta = Math.acos(clamp(v.dot(d, s), -1, 1)), c = v.norm(v.mul(v.cross(d, s), bend));
  if (v.dot(c, ref) < 0 && beta < 0.45) { beta = 0; c = ref; } // わずかな逆曲がりは伸ばす
  const t = clamp((beta - 0.15) / 0.35, 0, 1);
  let n = v.norm(v.add(v.mul(ref, 1 - t), v.mul(c, t)));
  n = v.norm(v.sub(n, v.mul(d, v.dot(n, d))));
  const y = v.mul(d, -1);
  return { Q: q.basis(v.cross(y, n), y, n), beta };
}

export function retarget(F, Y, rest) { // 1コマ → 人形の局所の姿勢
  const P = F.pos, R = F.rot, YM = q.mul(Y, M);
  const dir = (a, b) => v.norm(q.rot(YM, v.sub(P[b], P[a])));
  const world = (name) => q.norm(q.mul(Y, q.mul(q.mul(M, R[name]), q.inv(M))));
  const pel = world('Hips'), ch = world('Spine1'), inv = q.inv;
  let hd = q.mul(inv(ch), world('Head'));
  if (hd[3] < 0) hd = hd.map((x) => -x);
  hd = q.norm(hd.map((x, i) => x * 0.45 + (i === 3 ? 0.55 : 0))); // 頭は3倍の大きさなので首の動きは弱める
  const out = { pel, ch, hd };
  for (const [side, pre, sg] of [['L', 'Left', -1], ['R', 'Right', 1]]) {
    const leg = hinge(dir(pre + 'UpLeg', pre + 'Leg'), dir(pre + 'Leg', pre + 'Foot'), q.rot(q.mul(YM, R[pre + 'UpLeg']), [-1, 0, 0]), -1);
    out['hip' + side] = q.mul(inv(pel), leg.Q); out['kn' + side] = leg.beta;
    const shank = q.mul(leg.Q, q.axis([0, 0, 1], -leg.beta));
    out['ft' + side] = q.mul(inv(shank), world(pre + 'Foot'));
    // 腕: 大きい頭と太い胴に埋まらないよう、下ろした腕は少し外へ開く
    let d = q.rot(inv(ch), dir(pre + 'Arm', pre + 'ForeArm'));
    const s = q.rot(inv(ch), dir(pre + 'ForeArm', pre + 'Hand'));
    const min = 0.22 * clamp(-d[1] * 1.5, 0, 1), fix = v.norm([d[0], d[1], sg * Math.max(sg * d[2], min)]);
    const hingeRest = [0, side === 'L' ? -1 : 1, 0]; // T ポーズの肘の軸
    const arm = hinge(fix, s, q.rot(inv(ch), q.rot(q.mul(YM, R[pre + 'Arm']), hingeRest)), 1);
    out['sh' + side] = arm.Q; out['el' + side] = arm.beta;
  }
  return out;
}

// 人形の順運動学（root は原点・向き 0）。靴底の点（左3・右3）を返す
export function soles(o) {
  const pts = [];
  for (const [side, sg] of [['L', -1], ['R', 1]]) {
    const hip = v.add([0, DIM.hip, 0], q.rot(o.pel, [0, 0, sg * DIM.hipZ])), T = q.mul(o.pel, o['hip' + side]);
    const knee = v.add(hip, q.rot(T, [0, -DIM.thigh, 0])), S = q.mul(T, q.axis([0, 0, 1], -o['kn' + side]));
    const ankle = v.add(knee, q.rot(S, [0, -DIM.shank, 0])), Fq = q.mul(S, o['ft' + side]);
    for (const p of SOLE) pts.push(v.add(ankle, q.rot(Fq, p)));
  }
  return pts;
}

// frames[from..to] を人形の姿勢にし、足裏の高さと接地から root の動きを出す
export function build(b, from, to, yawDir) {
  const YM0 = q.rot(M, yawDir), Y = q.axis([0, 1, 0], Math.atan2(YM0[2], YM0[0]));
  const src = b.frames.slice(from, to + 1), poses = src.map((F) => retarget(F, Y, b.rest));
  const low = (n) => { const a = b.frames.slice(1).map((F) => F.pos[n][1]).sort((x, y) => x - y); return a[Math.floor(a.length * 0.02)]; };
  const g = ['LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot'].map((n) => [n, low(n)]);
  const clear = src.map((F) => Math.max(0, Math.min(...g.map(([n, gy]) => F.pos[n][1] - gy))) * b.scale);
  const pts = poses.map(soles);
  const ys = poses.map((_, i) => clear[i] - Math.min(...pts[i].map((p) => p[1])));
  const root = [[0, ys[0], 0]];
  for (let i = 1; i < poses.length; i++) {
    const r = root[i - 1];
    let k = 0; pts[i - 1].forEach((p, n) => { if (p[1] < pts[i - 1][k][1]) k = n; });
    let dx, dz;
    if (clear[i] < 0.025 && clear[i - 1] < 0.025) { dx = pts[i - 1][k][0] - pts[i][k][0]; dz = pts[i - 1][k][2] - pts[i][k][2]; } // 接地: 足を止めて体を進める
    else { const h = q.rot(q.mul(Y, M), v.sub(src[i].pos.Hips, src[i - 1].pos.Hips)); dx = h[0] * b.scale; dz = h[2] * b.scale; }
    root.push([r[0] + dx, ys[i], r[2] + dz]);
  }
  return { poses, root, pts, clear };
}

export const KEYS = ['pel', 'ch', 'hd', 'hipL', 'hipR', 'knL', 'knR', 'ftL', 'ftR', 'shL', 'shR', 'elL', 'elR'];
export const nlerp = (a, c, u) => { const s = a[0] * c[0] + a[1] * c[1] + a[2] * c[2] + a[3] * c[3] < 0 ? -1 : 1; return q.norm(a.map((x, i) => x * (1 - u) + s * c[i] * u)); };
export const mix = (a, c, u) => Object.fromEntries(KEYS.map((k) => [k, Array.isArray(a[k]) ? nlerp(a[k], c[k], u) : a[k] * (1 - u) + c[k] * u]));
export const at = (c, t) => { const i = clamp(Math.floor(t), 0, c.poses.length - 2), u = t - i; return { pose: mix(c.poses[i], c.poses[i + 1], u), root: c.root[i].map((x, n) => x * (1 - u) + c.root[i + 1][n] * u) }; };
export const flat = (s) => [...s.root, ...KEYS.flatMap((k) => (Array.isArray(s.pose[k]) ? s.pose[k] : [s.pose[k]]))].map((x) => +x.toFixed(4));

