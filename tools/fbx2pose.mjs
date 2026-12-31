// FBX（UE5 の骨格）のモーション → 今の3D人形の関節角。生の FBX は repo に入れない（再配布しない。変換後の角度だけを render/mocapfbx.js に書く）。
// 素材: Anderson Rohr「Free mocap pack 05: Soccer」（商用可・表記不要・素材そのものの再配布は禁止）。
// 使い方: 本体の依存は増やさない。別の作業フォルダで `npm install three@0.180.0` して、
//   THREE_DIR=<作業フォルダ>/node_modules/three node tools/fbx2pose.mjs <FBXのフォルダ> [--all 出力.json]
//   --all: 確認用に全クリップを丸ごと出す（repo には入れない）
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DIM } from '../render/looks.js';
import { v, q } from './mocap/bvh.mjs';
import { M, build, at, flat, soles, KEYS } from './mocap/retarget.mjs';

const [dir] = process.argv.slice(2), THREE_DIR = process.env.THREE_DIR;
if (!dir || !THREE_DIR) throw new Error('usage: THREE_DIR=.../node_modules/three node tools/fbx2pose.mjs <fbxのフォルダ> [--all out.json]');
const imp = (p) => import(pathToFileURL(`${THREE_DIR}/${p}`).href);
const T = await imp('build/three.module.js'), { FBXLoader } = await imp('examples/jsm/loaders/FBXLoader.js');
globalThis.self = globalThis; globalThis.window = globalThis;

const BONES = { Hips: 'pelvis', Spine1: 'spine_04', Head: 'head', LeftUpLeg: 'thigh_l', LeftLeg: 'calf_l', LeftFoot: 'foot_l', LeftToeBase: 'ball_l', LeftArm: 'upperarm_l', LeftForeArm: 'lowerarm_l', LeftHand: 'hand_l',
  RightUpLeg: 'thigh_r', RightLeg: 'calf_r', RightFoot: 'foot_r', RightToeBase: 'ball_r', RightArm: 'upperarm_r', RightForeArm: 'lowerarm_r', RightHand: 'hand_r' };
const warn = console.warn; console.warn = () => {}; // FBXLoader の材質などの注意は要らない
export function loadFbx(file) {
  const buf = fs.readFileSync(file), o = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  const node = Object.fromEntries(Object.entries(BONES).map(([k, n]) => [k, o.getObjectByName(n)]));
  const P = () => new T.Vector3(), Q = () => new T.Quaternion();
  // 休めの姿勢（T ポーズ・Z が上）→ 動きの座標（Y が上・前 +z・左 +x）
  o.updateMatrixWorld(true);
  const C = Q().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2);
  const restInv = Object.fromEntries(Object.entries(node).map(([k, x]) => [k, C.clone().multiply(x.getWorldQuaternion(Q())).invert()]));
  const clip = o.animations[0], mix = new T.AnimationMixer(o); mix.clipAction(clip).play();
  const dt = 1 / 60, frames = [];
  for (let i = 0; i <= Math.floor(clip.duration / dt + 1e-6); i++) {
    mix.setTime(Math.min(i * dt, clip.duration - 1e-4)); o.updateMatrixWorld(true);
    const pos = {}, rot = {};
    for (const [k, x] of Object.entries(node)) { pos[k] = x.getWorldPosition(P()).toArray(); rot[k] = x.getWorldQuaternion(Q()).multiply(restInv[k]).toArray(); }
    frames.push({ pos, rot });
  }
  const len = (a, b) => v.len(v.sub(frames[0].pos[a], frames[0].pos[b]));
  return { frames, dt, scale: (DIM.thigh + DIM.shank) / (len('LeftUpLeg', 'LeftLeg') + len('LeftLeg', 'LeftFoot')), rest: true };
}

// クリップ全体を人形の姿勢にする。yaw = 前とする向き（素材の座標の水平ベクトル。省略は最初のコマの腰の向き）
export function convert(b, yaw) {
  const fwd = yaw || (() => { const f = q.rot(b.frames[0].rot.Hips, [0, 0, 1]); return v.norm([f[0], 0, f[2]]); })();
  return build(b, 0, b.frames.length - 1, fwd);
}
export const flatFrames = (c) => c.poses.map((pose, i) => flat({ pose, root: c.root[i] }));
export const files = () => fs.readdirSync(dir).filter((f) => f.endsWith('.fbx')).sort();

const all = process.argv.indexOf('--all');
if (all > 0) {
  const out = {};
  for (const f of files()) {
    const b = loadFbx(`${dir}/${f}`), c = convert(b), frames = flatFrames(c);
    const hand = c.poses.map((_, i) => 0);
    out[f.slice(0, 2)] = { name: f.replace(/_ue5\.fbx$/, ''), frames, clear: c.clear.map((x) => +x.toFixed(3)) };
    const r = c.root, mx = (k, fn) => fn(...r.map((p) => p[k]));
    console.log(f.padEnd(40), (frames.length / 60).toFixed(2), '秒 x', mx(0, Math.min).toFixed(2), mx(0, Math.max).toFixed(2), 'y', mx(1, Math.min).toFixed(2), mx(1, Math.max).toFixed(2), 'z', mx(2, Math.min).toFixed(2), mx(2, Math.max).toFixed(2));
  }
  fs.writeFileSync(process.argv[all + 1], JSON.stringify(out));
}

// ---- 本番で使う区間だけを render/mocapfbx.js へ ----
// [名前, 素材の番号, 開始コマ, 終了コマ, 前とする向き（'toe'=そのコマの右のつま先の速さ、'hip'=そのコマの腰の向き）, その向きを決めるコマ]
export const CLIPS = [
  ['kick', '09', 106, 196, 'toe', 136],   // 強い蹴り（接触 = コマ 136）
  ['pass', '08', 53, 128, 'toe', 83],     // インサイドキック（接触 = コマ 83）
  ['pkA', '10', 364, 440, 'toe', 394],    // PK の踏み込みと蹴り（接触 = コマ 394）
  ['pkB', '11', 264, 340, 'toe', 294],    // PK の踏み込みと蹴り（接触 = コマ 294）
  ['celebKnee', '12', 0, 200, 'hip', 100], // 膝をついて喜ぶ
  ['celebBoth', '13', 0, 200, 'hip', 100], // 両手を上げる
  ['celebJump', '14', 0, 188, 'hip', 78],  // 跳んで喜ぶ
  ['card', '20', 0, 172, 'hip', 0],        // 審判がカードを示す
  ['throwIn', '07', 340, 456, 'hip', 400], // スローイン（手を離れる = コマ 400。脚だけ使う）
  ['defend', '18', 60, 240, 'hip', 150],   // 守備の構え（上半身だけ使う）
  ['gkHigh', '15', 290, 352, 'hip', 290],  // GK: 跳んで高い球
  ['gkSide', '16', 172, 250, 'hip', 172],  // GK: 横への踏み込み（脚だけ使う）
  ['gkLow', '17', 390, 500, 'hip', 390],   // GK: かがんで低い球
];
// 腰と胸の向き（前からのねじれ）を k の割合だけ戻す。脚の向き（世界）はそのまま＝足の通り道は変わらない。
// この素材の強い蹴りは接触で腰が打つ向きから約40°開くので、そのままだと試合の人形が背中を向けて見える。
function squareUp(o, k) {
  const f = q.rot(o.pel, [1, 0, 0]), R = q.axis([0, 1, 0], Math.atan2(f[2], f[0]) * k), pel = q.mul(R, o.pel);
  const hip = (h) => q.mul(q.inv(pel), q.mul(o.pel, h));
  return { ...o, pel, ch: q.mul(R, o.ch), hipL: hip(o.hipL), hipR: hip(o.hipR) };
}
if (all < 0) {
  const out = {}, cache = {};
  for (const [name, id, from, to, how, at0] of CLIPS) {
    const b = cache[id] ||= loadFbx(`${dir}/${files().find((f) => f.startsWith(id))}`);
    const d = how === 'toe' ? v.sub(b.frames[at0 + 3].pos.RightToeBase, b.frames[at0 - 3].pos.RightToeBase) : q.rot(b.frames[at0].rot.Hips, [0, 0, 1]);
    const c = build(b, from, to, v.norm([d[0], 0, d[2]]));
    const sq = { kick: 0.65, pass: 0.5, pkA: 0.65, pkB: 0.65 }[name];
    if (sq) c.poses = c.poses.map((o) => squareUp(o, sq));
    out[name] = flatFrames(c).map((f, i) => [f[0] - c.root[0][0], f[1], f[2] - c.root[0][2], ...f.slice(3)].map((x) => +x.toFixed(3))).filter((_, i) => i % 2 === 0); // 30fps（間は読むときに補間）
    console.log(name, out[name].length);
  }
  fs.writeFileSync(new URL('../render/mocapfbx.js', import.meta.url), `// 自動生成: tools/fbx2pose.mjs（手で編集しない）。変換後の関節角だけ（30fps）。元の FBX は repo に入れない（素材の再配布は禁止）。
// 素材: Anderson Rohr「Free mocap pack 05: Soccer」。コマ 30fps。並びは mocapclips.js と同じ（root x,y,z / 13 の関節）。
export default ${JSON.stringify(out)};
`);
}
console.warn = warn;
