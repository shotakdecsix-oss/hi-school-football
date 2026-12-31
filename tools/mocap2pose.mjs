// 試作（本番では使わない）: モーションキャプチャ（BVH）→ 今の3D人形（render/looks.js の骨組み）の関節角。
// 使い方: node tools/mocap2pose.mjs <09_05.bvh> <10_01.bvh>  → tools/mocap/clips.js を書く（生の BVH は repo に入れない）
// 出典: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu)。
//       The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
import fs from 'node:fs';
import { DIM } from '../render/looks.js';
import { parseBVH, v, q } from './mocap/bvh.mjs';

const [runFile, kickFile] = process.argv.slice(2);
if (!runFile || !kickFile) throw new Error('usage: node tools/mocap2pose.mjs run.bvh kick.bvh');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const M = q.axis([0, 1, 0], Math.PI / 2); // BVH（前 +z・左 +x）→ 人形（前 +x・右 +z）
const SOLE = [[-0.0875, -0.086, 0], [0.04, -0.086, 0], [0.165, -0.075, 0]]; // 足首の Group から見た靴底（looks.js bootGeo）

// 骨の向き d・次の骨の向き s から、ちょうつがい軸が local z になる姿勢と曲げ角を作る。bend = +1（肘: 前へ）/ -1（膝: 後ろへ）
function hinge(d, s, ref, bend) {
  let beta = Math.acos(clamp(v.dot(d, s), -1, 1)), c = v.norm(v.mul(v.cross(d, s), bend));
  if (v.dot(c, ref) < 0 && beta < 0.45) { beta = 0; c = ref; } // わずかな逆曲がりは伸ばす
  const t = clamp((beta - 0.15) / 0.35, 0, 1);
  let n = v.norm(v.add(v.mul(ref, 1 - t), v.mul(c, t)));
  n = v.norm(v.sub(n, v.mul(d, v.dot(n, d))));
  const y = v.mul(d, -1);
  return { Q: q.basis(v.cross(y, n), y, n), beta };
}

function retarget(F, Y) { // 1コマ → 人形の局所の姿勢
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
function soles(o) {
  const pts = [];
  for (const [side, sg] of [['L', -1], ['R', 1]]) {
    const hip = v.add([0, DIM.hip, 0], q.rot(o.pel, [0, 0, sg * DIM.hipZ])), T = q.mul(o.pel, o['hip' + side]);
    const knee = v.add(hip, q.rot(T, [0, -DIM.thigh, 0])), S = q.mul(T, q.axis([0, 0, 1], -o['kn' + side]));
    const ankle = v.add(knee, q.rot(S, [0, -DIM.shank, 0])), Fq = q.mul(S, o['ft' + side]);
    for (const p of SOLE) pts.push(v.add(ankle, q.rot(Fq, p)));
  }
  return pts;
}

function load(file) {
  const b = parseBVH(fs.readFileSync(file, 'utf8'));
  const j = (n) => b.joints.find((x) => x.name === n).offset;
  b.scale = (DIM.thigh + DIM.shank) / (v.len(j('LeftLeg')) + v.len(j('LeftFoot'))); // 脚の長さを人形に合わせる
  return b;
}

// frames[from..to] を人形の姿勢にし、足裏の高さと接地から root の動きを出す
function build(b, from, to, yawDir) {
  const YM0 = q.rot(M, yawDir), Y = q.axis([0, 1, 0], Math.atan2(YM0[2], YM0[0]));
  const src = b.frames.slice(from, to + 1), poses = src.map((F) => retarget(F, Y));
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

const KEYS = ['pel', 'ch', 'hd', 'hipL', 'hipR', 'knL', 'knR', 'ftL', 'ftR', 'shL', 'shR', 'elL', 'elR'];
const nlerp = (a, c, u) => { const s = a[0] * c[0] + a[1] * c[1] + a[2] * c[2] + a[3] * c[3] < 0 ? -1 : 1; return q.norm(a.map((x, i) => x * (1 - u) + s * c[i] * u)); };
const mix = (a, c, u) => Object.fromEntries(KEYS.map((k) => [k, Array.isArray(a[k]) ? nlerp(a[k], c[k], u) : a[k] * (1 - u) + c[k] * u]));
const at = (c, t) => { const i = clamp(Math.floor(t), 0, c.poses.length - 2), u = t - i; return { pose: mix(c.poses[i], c.poses[i + 1], u), root: c.root[i].map((x, n) => x * (1 - u) + c.root[i + 1][n] * u) }; };
const flat = (s) => [...s.root, ...KEYS.flatMap((k) => (Array.isArray(s.pose[k]) ? s.pose[k] : [s.pose[k]]))].map((x) => +x.toFixed(4));

// ---- 走り: 1周期を切り出してループにする ----
const rb = load(runFile);
const travel = v.sub(rb.frames.at(-1).pos.Hips, rb.frames[1].pos.Hips);
const all = build(rb, 1, rb.frames.length - 1, v.norm([travel[0], 0, travel[2]]));
const dist = (a, c) => KEYS.reduce((s, k) => s + (Array.isArray(a[k]) ? 2 * (1 - Math.abs(a[k].reduce((t, x, i) => t + x * c[k][i], 0))) : (a[k] - c[k]) ** 2 * 0.25), 0);
let best = null;
for (let i = 0; i < all.poses.length; i++) for (let j = i + Math.round(0.6 / rb.dt); j <= Math.min(all.poses.length - 1, i + Math.round(0.9 / rb.dt)); j++) {
  const d = dist(all.poses[i], all.poses[j]) + dist(all.poses[Math.min(i + 3, all.poses.length - 1)], all.poses[Math.min(j + 3, all.poses.length - 1)]);
  if (!best || d < best.d) best = { d, i, j };
}
const { i: i0, j: j0 } = best, period = (j0 - i0) * rb.dt, N = Math.round(period * 60);
const drift = all.root[j0][2] - all.root[i0][2];
const zs = all.root.slice(i0, j0).map((r, n) => r[2] - drift * n / (j0 - i0)), zm = zs.reduce((a, c) => a + c, 0) / zs.length;
const loop = [];
for (let n = 0; n <= N; n++) {
  const u = n / N, t = i0 + u * (j0 - i0), s = at(all, t), k = Math.min(Math.floor(t), all.clear.length - 2);
  s.pose = mix(s.pose, all.poses[i0], clamp((u - 0.8) / 0.2, 0, 1)); // 終わりの 1/5 で始まりの姿勢へ寄せる
  s.clear = n === N ? all.clear[i0] : all.clear[k] + (all.clear[k + 1] - all.clear[k]) * (t - k);
  s.root[2] -= drift * u + zm;
  s.pts = soles(s.pose);
  s.root[1] = s.clear - Math.min(...s.pts.map((p) => p[1]));
  loop.push(s);
}
// ループにした後の姿勢で、接地の足が止まるように進む距離を決め直す（滞空中は素材の腰の速さ）
let D = 0;
const runFrames = loop.map((s, n) => {
  if (n) {
    const a = loop[n - 1];
    let k = 0; a.pts.forEach((p, m) => { if (p[1] < a.pts[k][1]) k = m; });
    const flight = (at(all, i0 + n / N * (j0 - i0)).root[0] - at(all, i0 + (n - 1) / N * (j0 - i0)).root[0]);
    D += Math.max(0.005, s.clear < 0.025 && a.clear < 0.025 ? a.pts[k][0] - s.pts[k][0] : flight);
  }
  return flat({ pose: s.pose, root: [D, s.root[1], s.root[2]] });
});
const cycle = D;

// ---- キック: 助走〜蹴り〜振り抜き ----
const kb = load(kickFile);
const F0 = Math.round(4.1 / kb.dt), F1 = Math.round(5.9 / kb.dt);
const toe = (i) => kb.frames[i].pos.RightToeBase;
let hit = F0, hv = 0;
for (let i = Math.round(4.7 / kb.dt); i < Math.round(5.15 / kb.dt); i++) { const sp = v.len(v.sub(toe(i + 2), toe(i - 2))); if (sp > hv) { hv = sp; hit = i; } }
const kd = v.sub(toe(hit + 3), toe(hit - 3));
const kk = build(kb, F0, F1, v.norm([kd[0], 0, kd[2]]));
const instep = (i) => v.add(kk.pts[i][5], kk.root[i]); // 右足のつま先（世界の座標）
let c = hit - F0, cv = -1;
for (let i = hit - F0 - 14; i <= hit - F0 + 8; i++) { const sp = instep(i + 2)[0] - instep(i - 2)[0]; if (instep(i)[1] < 0.35 && sp > cv) { cv = sp; c = i; } }
const kickFrames = [], M60 = Math.floor((F1 - F0) * kb.dt * 60);
for (let n = 0; n <= M60; n++) kickFrames.push(flat(at(kk, n / 60 / kb.dt)));
const off = instep(c);
const data = {
  source: 'CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), subject 09 trial 05 / subject 10 trial 01',
  run: { fps: N / period, cycle: +cycle.toFixed(4), speed: +(cycle / period).toFixed(3), frames: runFrames },
  kick: { fps: 60, contact: +(c * kb.dt).toFixed(4), foot: 'R', toe: [off[0], off[1], off[2]].map((x) => +x.toFixed(4)), footSpeed: +(cv / (4 * kb.dt)).toFixed(2), frames: kickFrames },
};
const text = `// 自動生成: tools/mocap2pose.mjs（手で編集しない）。試作用で本番の画面は読まない。
// The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
// コマの並び: root x,y,z / ${KEYS.join(' ')}（クォータニオン xyzw、kn・el は曲げ角 rad）
export default ${JSON.stringify(data)};
`;
fs.writeFileSync(new URL('./mocap/clips.js', import.meta.url), text);
console.log({ run: { i0, j0, period, N, cycle, speed: cycle / period, err: best.d }, kick: { frames: kickFrames.length, contact: data.kick.contact, toe: data.kick.toe, footSpeed: data.kick.footSpeed }, bytes: text.length });
