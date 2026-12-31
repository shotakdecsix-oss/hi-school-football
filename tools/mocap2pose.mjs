// 試作（本番では使わない）: モーションキャプチャ（BVH）→ 今の3D人形（render/looks.js の骨組み）の関節角。
// 使い方: node tools/mocap2pose.mjs <09_05.bvh> <10_01.bvh>  → render/mocapclips.js を書く（生の BVH は repo に入れない）
// 出典: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu)。
//       The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
import fs from 'node:fs';
import { DIM } from '../render/looks.js';
import { parseBVH, v, q } from './mocap/bvh.mjs';
import { clamp, M, soles, build, KEYS, mix, at, flat } from './mocap/retarget.mjs';

const [runFile, kickFile] = process.argv.slice(2);
if (!runFile || !kickFile) throw new Error('usage: node tools/mocap2pose.mjs run.bvh kick.bvh');
function load(file) {
  const b = parseBVH(fs.readFileSync(file, 'utf8'));
  const j = (n) => b.joints.find((x) => x.name === n).offset;
  b.scale = (DIM.thigh + DIM.shank) / (v.len(j('LeftLeg')) + v.len(j('LeftFoot'))); // 脚の長さを人形に合わせる
  return b;
}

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
  run: { land: +(runFrames.at(-4)[0]).toFixed(2), fps: N / period, cycle: +cycle.toFixed(4), speed: +(cycle / period).toFixed(3), frames: runFrames },
  kick: { fps: 60, contact: +(c * kb.dt).toFixed(4), foot: 'R', toe: [off[0], off[1], off[2]].map((x) => +x.toFixed(4)), footSpeed: +(cv / (4 * kb.dt)).toFixed(2), frames: kickFrames },
};
const text = `// 自動生成: tools/mocap2pose.mjs（手で編集しない）。変換後の関節角だけ（生の BVH は入れない）。render/mocap.js が読む。
// 出典: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu)
// The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
// コマの並び: root x,y,z / ${KEYS.join(' ')}（クォータニオン xyzw、kn・el は曲げ角 rad）
export default ${JSON.stringify(data)};
`;
fs.writeFileSync(new URL('../render/mocapclips.js', import.meta.url), text);
console.log({ run: { i0, j0, period, N, cycle, speed: cycle / period, err: best.d }, kick: { frames: kickFrames.length, contact: data.kick.contact, toe: data.kick.toe, footSpeed: data.kick.footSpeed }, bytes: text.length });
