// モーションキャプチャ素材を試合の人形に重ねる（見た目だけ。エンジン・球の位置は変えない）。
// 素材: 走り = CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu)。
//   The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
// そのほか = Anderson Rohr「Free mocap pack 05: Soccer」（render/mocapfbx.js。変換後の角度だけ。素材の再配布は禁止）。
// - 走り: 素材が合う速さ（早回しが目立たない範囲）で、まっすぐ前へ一定に走るときだけ。それ以外は従来の動き（重みでなめらかに混ぜる）。
//   コマは時間ではなく進んだ距離（歩調の位相 p.ph）で送るので、足は滑らない。
// - 喜び・審判のカード・GK の一部・スローインの脚・守備の上半身: clip() で、従来の姿勢の上に（部位を選んで）重ねる。
// - シュート: 右足の地上の強い蹴りだけ。接触の瞬間に靴の先が球に触れるよう、体を少しずらし、残りは蹴り脚の向きを合わせる。
// 順番: view3d.js が runPose・足の接地（footwork）を済ませた後に apply を呼び、従来の姿勢から素材の姿勢へ重みで寄せる。
import * as T from './vendor/three.min.js';
import CLIP from './mocapclips.js';
import FBX from './mocapfbx.js';
import { DIM } from './looks.js';
import { TAU, strideLength, legAngles } from './motion.js';

export const MC = {
  V0: 2.0, V1: 2.6, V2: 4.3, V3: 5.0,  // 走り: 重み 0→1（V0〜V1）・1→0（V2〜V3）m/s。素材は 3.04m/s（早回し 0.85〜1.4倍）
  OM0: 1.8, OM1: 3.2, AC0: 2.4, AC1: 4.0, // 走り: 曲がる速さ（rad/s）・加減速（m/s²）がこの間で重み 1→0
  LOCK: 1, REL: 0.5, // 走りの軸足を置いた場所に残す強さ・離すずれ（m）
  SHOT_V: 14,                           // シュート: これより速い球（m/s）
  PASS_V: 5, PASS_MAX: 22, PASS_SPD: 4.2, PASS_A: 1.2, // パス: 球の速さの範囲（m/s）・蹴る選手の速さの上限（m/s）・体の向きとの差の上限（rad）
  PT: { shot: [0.15, -0.05, 0], pass: [0.06, -0.055, -0.065], pkA: [0.15, -0.05, 0], pkB: [0.15, -0.05, 0] }, // 球に当てる点（右の足首の Group の座標。靴の先・内側）
  SHIFT_A: 0.3, SHIFT_S: 0.45,          // シュート: 体をずらす上限（打つ向き・横。m）
  OUT0: 0.25, OUT1: 0.45,               // 接触の後、素材の姿勢を抜く時間（秒）
  BACK: 0.5,                            // 接触の後、体のずれを戻し終える時間（秒）
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => a - TAU * Math.round(a / TAU);
const sm = (a, b, v) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const RUN = CLIP.run, FPS = 30;
// 蹴りの素材。どれも接触は区間の始まりから 0.5 秒。pt = 球に当てる点（右の足首の Group の座標）。out0〜out1 = 接触の後に抜く時間（秒）
const KICKS = {
  shot: { frames: FBX.kick, pt: MC.PT.shot, out0: MC.OUT0, out1: MC.OUT1 },        // 強いシュート: 靴の先
  pass: { frames: FBX.pass, pt: MC.PT.pass, out0: 0.12, out1: 0.3 },          // インサイド: 靴の内側
  pkA: { frames: FBX.pkA, pt: MC.PT.pkA, out0: MC.OUT0, out1: MC.OUT1 },
  pkB: { frames: FBX.pkB, pt: MC.PT.pkB, out0: MC.OUT0, out1: MC.OUT1 },
};
const CONTACT = 0.5;
export const CLIP_SEC = Object.fromEntries(Object.entries(FBX).map(([k, f]) => [k, (f.length - 1) / FPS]));
const other = (n) => n.replace(/[LR]$/, (c) => (c === 'L' ? 'R' : 'L'));
const BONES = [['pelvis', 3], ['chest', 7], ['legL', 15], ['legR', 19], ['footL', 25], ['footR', 29], ['armL', 33], ['armR', 37]];
const HINGE = [['kneeL', 23, -1], ['kneeR', 24, -1], ['elbL', 41, 1], ['elbR', 42, 1]];

export function createMocap({ BR, BALL_R }) {
  const qa = new T.Group().quaternion.clone(), qb = qa.clone(), qf = qa.clone(), qk = qa.clone(), ql = qa.clone(), qn = qa.clone();
  const v = new T.Vector3(), toe = new T.Vector3(), ank = new T.Vector3(), tgt = new T.Vector3(), loc = new T.Vector3();

  // 走りの軸足: 素材の足が地面に着いている間は、置いた場所に残す（曲がり・加減速でも滑らないように）。離れたら少しずつ素材の位置へ戻す
  function lockFeet(p, w, dt) {
    p.root.updateWorldMatrix(true, true);
    const L = p.lock ||= [{ on: false, pos: new T.Vector3(), off: new T.Vector3() }, { on: false, pos: new T.Vector3(), off: new T.Vector3() }];
    for (let s = 0; s < 2; s++) {
      const foot = s ? p.footR : p.footL, l = L[s];
      let low = 9; for (const x of [-0.0875, 0.165]) low = Math.min(low, loc.set(x, -0.082, 0).applyMatrix4(foot.matrixWorld).y);
      foot.getWorldPosition(ank);
      if (l.on && (low > 0.07 || Math.hypot(l.pos.x - ank.x, l.pos.z - ank.z) > MC.REL)) { l.wait = low < 0.07; l.on = false; }
      else if (!l.on && low < 0.035 && !l.wait) { l.on = true; l.pos.copy(ank).add(l.off); }
      l.wait = !l.on && low < 0.035 && l.wait; // 伸びきって外した後は、一度浮くまで置き直さない
      if (l.on) l.off.set(l.pos.x - ank.x, 0, l.pos.z - ank.z); else l.off.multiplyScalar(Math.exp(-dt / 0.05));
      if (l.off.lengthSq() > 1e-6) { tgt.copy(ank).addScaledVector(l.off, w); legTo(p, !!s, tgt, 1); p.root.updateWorldMatrix(true, true); }
    }
  }
  function reset(p) { p.lock = null; p.mcD = 0; p.mcW = 0; p.mk = null; p.stride = 0; p.mcKick = 0; restore(p); }
  function restore(p) { p.mcClip = null; if (p.mcMoved) { p.chest.position.set(0, DIM.hip + DIM.waist, 0); p.pelvis.position.set(0, DIM.hip, 0); p.mcMoved = false; } }

  // コマ f（小数）の姿勢を、いまの姿勢から重み w で重ねる。part = 'all' | 'legs'（脚と腰の高さ）| 'upper'（胸と腕）。mirror = 左右を反転
  function blend(p, frames, f, w, part = 'all', mirror = false, keep = 0) { // keep: 体の傾き（曲がり・加速の前傾）を残す割合
    const i = clamp(Math.floor(f), 0, frames.length - 2), u = clamp(f - i, 0, 1), a = frames[i], b = frames[i + 1];
    const legs = part !== 'upper', upper = part !== 'legs';
    for (const [name, k] of BONES) {
      if (/^(leg|foot)/.test(name) ? !legs : name === 'pelvis' ? part !== 'all' : !upper) continue;
      qa.set(a[k], a[k + 1], a[k + 2], a[k + 3]); qb.set(b[k], b[k + 1], b[k + 2], b[k + 3]);
      qa.slerp(qb, u); if (mirror) qa.set(-qa.x, -qa.y, qa.z, qa.w);
      p[mirror ? other(name) : name].quaternion.slerp(qa, w);
    }
    for (const [name, k, s] of HINGE) {
      if (name.startsWith('knee') ? !legs : !upper) continue;
      const r = p[mirror ? other(name) : name].rotation; r.z += (s * (a[k] + (b[k] - a[k]) * u) - r.z) * w;
    }
    if (!legs) return;
    const bp = p.body.position, y = (a[1] + (b[1] - a[1]) * u) * p.body.scale.y;
    bp.y += (y - bp.y) * w; p.root.position.y *= 1 - w;
    if (part !== 'all') return;
    bp.x *= 1 - w; bp.z *= 1 - w;
    qn.set(0, 0, 0, 1); p.body.quaternion.slerp(qn, w * (1 - keep));
    v.set(0, DIM.waist, 0).applyQuaternion(p.pelvis.quaternion); v.y += DIM.hip;
    p.chest.position.set(0, DIM.hip + DIM.waist, 0).lerp(v, w);
    p.mcMoved = true;
  }
  // 素材の区間 name の t 秒の姿勢を重ねる
  function clip(p, name, t, w, part, mirror) {
    if (!(w > 0.001)) return false;
    blend(p, FBX[name], clamp(t * FPS, 0, FBX[name].length - 1), Math.min(1, w), part, mirror);
    p.mcClip = `${name}:${Math.min(1, w).toFixed(2)}`;
    return true;
  }

  // ---- 走り ----
  function runFrame(d) { // 進んだ距離（素材の m）→ コマ
    const F = RUN.frames, N = F.length - 1, x = ((d % RUN.cycle) + RUN.cycle) % RUN.cycle;
    let i = 0; while (i < N - 1 && F[i + 1][0] <= x) i++;
    return i + clamp((x - F[i][0]) / (F[i + 1][0] - F[i][0]), 0, 1);
  }
  // blocked: ほかの動き（姿勢・蹴り・倒れ・ドリブル・構え）が出ているとき
  function runWeight(p, spd, vf, dt, blocked) {
    let t = 0;
    if (!blocked && spd > MC.V0) {
      t = sm(MC.V0, MC.V1, spd) * (1 - sm(MC.V2, MC.V3, spd))
        * sm(0.85, 0.96, vf / spd)             // 体の向きへ走っている（後ろ・横は従来）
        * (1 - sm(MC.OM0, MC.OM1, Math.abs(p.om)))   // 急な曲がりは従来
        * (1 - sm(MC.AC0, MC.AC1, Math.abs(p.ac)));  // 急な加減速は従来
    }
    const w = p.mcW || 0, tau = blocked ? 0.06 : 0.18;
    p.mcW = w + (t - w) * (1 - Math.exp(-dt / tau));
    if (p.mcW < 0.005) p.mcW = 0;
    // 次のコマの歩調: 素材の歩幅へ（足の位置合わせ footwork も同じ値を使う）
    p.stride = p.mcW ? strideLength(spd) * (1 - p.mcW) + RUN.cycle * p.body.scale.x * p.mcW : 0;
    return p.mcW;
  }

  // ---- シュート ----
  // o = { kind: 'shot'|'pass'|'pkA'|'pkB', time: 接触の時刻, now, x, z: 接触の時の選手の位置, bx, bz, bh: 球（bh は下端の高さ）, dir: 打つ向き（ラジアン） }
  function startKick(p, o) {
    if (p.mk && Math.abs(p.mk.time - o.time) < 0.06) return;
    p.mk = { ...o, t0: Math.min(o.now, o.time - 0.05), res: null, plant: null };
  }
  const toeWorld = (p, out) => { p.root.updateWorldMatrix(true, true); const c = KICKS[p.mk.kind].pt, L = p.mk.left; return out.set(c[0], c[1], L ? -c[2] : c[2]).applyMatrix4((L ? p.footL : p.footR).matrixWorld); }; // left = 左右反転（左足で蹴る）
  const ballPoint = (k, out) => out.set(k.bx - Math.cos(k.dir) * (BR + 0.01), k.bh + BR, k.bz - Math.sin(k.dir) * (BR + 0.01));
  // 脚の付け根と膝を、足首が goal へ向くように（重み w）。足の向き（世界）は foot のまま保つ
  function legTo(p, right, goal, w) {
    const leg = right ? p.legR : p.legL, knee = right ? p.kneeR : p.kneeL, foot = right ? p.footR : p.footL;
    p.root.updateWorldMatrix(true, true);
    foot.getWorldQuaternion(qf);
    ql.copy(leg.quaternion); qk.copy(knee.quaternion);
    loc.copy(goal); p.pelvis.worldToLocal(loc); loc.sub(leg.position);
    const a = legAngles(loc.x, loc.y, loc.z, DIM.thigh, DIM.shank);
    leg.rotation.set(a.side, 0, a.hip); knee.rotation.set(0, 0, a.knee);
    qa.copy(leg.quaternion); leg.quaternion.copy(ql).slerp(qa, w);
    qa.copy(knee.quaternion); knee.quaternion.copy(qk).slerp(qa, w);
    p.root.updateWorldMatrix(true, true);
    knee.getWorldQuaternion(qa); foot.quaternion.copy(qa).invert().multiply(qf);
  }
  function kickApply(p, time, spd) {
    const k = p.mk, d = time - k.time, C = KICKS[k.kind];
    if (d > MC.BACK || time < k.t0 - 0.05) { p.mk = null; return 0; }
    const w = sm(0, 0.1, time - k.t0) * (1 - sm(C.out0, C.out1, d));
    const yaw = p.h + wrap(k.dir - p.h) * w;
    if (!k.res) { // 素材の接触の姿勢を一度だけ試して、靴の先がどこへ来るかを測る → 体のずれと、残り（脚で合わせる分）を決める
      const save = [p.body, p.pelvis, p.chest, p.legL, p.legR, p.footL, p.footR, p.armL, p.armR, p.kneeL, p.kneeR, p.elbL, p.elbR]
        .map((g) => [g, g.position.clone(), g.quaternion.clone()]);
      const rx = p.root.position.x, ry = p.root.position.y, rz = p.root.position.z, rr = p.root.rotation.y;
      p.root.position.set(k.x, 0, k.z); p.root.rotation.y = -k.dir;
      blend(p, C.frames, CONTACT * FPS, 1, 'all', k.left);
      toeWorld(p, toe); ballPoint(k, tgt).sub(toe);
      const c = Math.cos(k.dir), s = Math.sin(k.dir);
      const al = clamp(tgt.x * c + tgt.z * s, -MC.SHIFT_A, MC.SHIFT_A), sd = clamp(-tgt.x * s + tgt.z * c, -MC.SHIFT_S, MC.SHIFT_S);
      k.shift = [al * c - sd * s, al * s + sd * c];
      k.res = [tgt.x - k.shift[0], tgt.y, tgt.z - k.shift[1]];
      for (const [g, pos, rot] of save) { g.position.copy(pos); g.quaternion.copy(rot); }
      p.root.position.set(rx, ry, rz); p.root.rotation.y = rr;
    }
    const sw = d < 0 ? sm(k.t0, k.time, time) : 1 - sm(0.1, MC.BACK, d);
    p.root.position.x += k.shift[0] * sw; p.root.position.z += k.shift[1] * sw;
    p.root.rotation.y = -yaw;
    if (w <= 0) return 0;
    blend(p, C.frames, (CONTACT + d) * FPS, w, 'all', k.left);
    // 蹴り脚: 接触の前後だけ、靴の先を球へ
    const kw = d < 0 ? sm(-0.14, 0, d) : 1 - sm(0, 0.1, d);
    if (kw > 0) {
      const near = Math.max(0, 1 - Math.abs(d) / 0.05);
      for (let n = 0; n < 2; n++) { // 脚を回すと足首と靴の先のずれが少し変わるので2回
        toeWorld(p, toe);
        ballPoint(k, tgt).sub(toe).multiplyScalar(near);
        tgt.x += k.res[0] * (1 - near) * (n ? 0 : 1); tgt.y += k.res[1] * (1 - near) * (n ? 0 : 1); tgt.z += k.res[2] * (1 - near) * (n ? 0 : 1);
        tgt.multiplyScalar(kw);
        (k.left ? p.footL : p.footR).getWorldPosition(ank); tgt.add(ank);
        legTo(p, !k.left, tgt, 1);
      }
    }
    // 軸足: 接触の前後は置いた場所に残す
    const win = Math.min(0.08, 0.28 / Math.max(1, spd)), pw = clamp((win + 0.06 - Math.abs(d)) / 0.06, 0, 1) * w;
    if (pw > 0) {
      const sup = k.left ? p.footR : p.footL;
      if (!k.plant) { p.root.updateWorldMatrix(true, true); k.plant = sup.getWorldPosition(new T.Vector3()); }
      p.root.updateWorldMatrix(true, true); sup.getWorldPosition(ank);
      if (ank.distanceTo(k.plant) < 0.45) legTo(p, k.left, k.plant, pw);
    }
    return w;
  }

  // 1人分。戻り値 = 素材を使ったか（使ったら view3d.js が地面より下へ行かないように直す）
  function apply(p, { time, dt, spd, vf, blocked, dropKick }) {
    if (dropKick) p.mk = null;
    const kw = p.mk ? kickApply(p, time, spd) : 0;
    p.mcKick = kw;
    const rw = runWeight(p, spd, vf, dt, blocked || !!p.mk);
    if (rw > 0 && kw < 1) blend(p, RUN.frames, runFrame(RUN.land + (p.ph / TAU) * RUN.cycle), rw * (1 - kw), 'all', false, Math.max(sm(0.4, 1.2, Math.abs(p.om)), sm(1, 2.5, Math.abs(p.ac))));
    if (rw > 0.01 && kw <= 0) lockFeet(p, rw * MC.LOCK, dt); else p.lock = null;
    return rw > 0 || kw > 0;
  }
  return { reset, restore, apply, startKick, clip };
}
