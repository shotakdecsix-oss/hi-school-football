// 地面への接地とキックの足合わせ。選手のroot・ボールの座標は動かさない。
import * as T from './vendor/three.min.js';
import { DIM } from './looks.js';
import { TAU, strideLength, legAngles, strikePose } from './motion.js';

export function createFootwork() {
  const target = new T.Vector3(), local = new T.Vector3(), actual = new T.Vector3();
  const parentQ = new T.Group().quaternion.clone(), rootQ = parentQ.clone();
  const up = new T.Vector3(0, 1, 0);
  function reset(p) { p.steps = null; p.strike = null; p.footDebug = null; p.tap = null; }
  function solve(p, right, point, yaw) {
    const leg = right ? p.legR : p.legL, knee = right ? p.kneeR : p.kneeL, foot = right ? p.footR : p.footL;
    p.root.updateWorldMatrix(true, true);
    target.copy(point);
    local.copy(target); p.pelvis.worldToLocal(local); local.sub(leg.position);
    const a = legAngles(local.x, local.y, local.z, DIM.thigh, DIM.shank);
    leg.rotation.set(a.side, 0, a.hip); knee.rotation.set(0, 0, a.knee);
    p.root.updateWorldMatrix(true, true);
    knee.getWorldQuaternion(parentQ);
    rootQ.setFromAxisAngle(up, -yaw);
    foot.quaternion.copy(parentQ).invert().multiply(rootQ);
    foot.updateWorldMatrix(false, true);
    foot.getWorldPosition(actual);
    return { x: actual.x, y: actual.y, z: actual.z, error: actual.distanceTo(target), limited: a.limited };
  }
  function update(p, { vx, vz, speed, time, reset: discontinuity = false, radius = 0.198 }) {
    if (discontinuity) reset(p);
    if (p.pose || p.touch > 0) { p.steps = null; return; }
    const moving = speed > 0.3, run = Math.min(1, speed / 6.5);
    if (p.stepMoving !== moving || (p.stepX !== undefined && Math.hypot(p.x - p.stepX, p.z - p.stepZ) > 1.5)) p.steps = null;
    p.stepMoving = moving; p.stepX = p.x; p.stepZ = p.z;
    // 膝を曲げて支持脚に体重を乗せる。rootの試合座標はそのまま。
    p.body.position.y -= (moving ? 0.08 + 0.035 * run : 0.018) + (p.crouch || 0); // crouch: GK の構えなど、さらに腰を落とす（膝は接地で曲がる）
    p.root.updateWorldMatrix(true, true);
    const sx = p.body.scale.x, sy = p.body.scale.y, c = Math.cos(p.h), s = Math.sin(p.h);
    const dx = moving ? vx / speed : c, dz = moving ? vz / speed : s;
    const shuffle = p.shuffle || 0; // GK の横のステップ: 歩幅を詰め、足を低く運び、交差させない
    const stride = p.stride || strideLength(speed), stance = Math.min(0.6, 0.60 / stride), ahead = stride * stance / 2 * (1 - 0.5 * shuffle);
    if (!p.steps) p.steps = [{ locked: false }, { locked: false }];
    const debug = [];
    const strike = p.strike, strikeNow = strike && strikePose(strike, time);
    for (let i = 0; i < 2; i++) {
      const right = i === 1, step = p.steps[i], side = (right ? 1 : -1) * (DIM.hipZ * sx + (p.wide || 0)); // wide: 足を開く（GK の構え）
      const phase = ((p.ph / TAU + i * 0.5) % 1 + 1) % 1;
      // 接触の前後だけ軸足を固定。走りながらの振りかぶり全体を固定すると脚が届かない。
      const plantStrike = strikeNow && right !== strike.right && Math.abs(time - strike.time) <= Math.min(0.055, 0.28 / Math.max(1, speed));
      const cycle = plantStrike ? `kick:${strike.time}` : Math.floor(p.ph / TAU + i * 0.5);
      const support = !moving || phase < stance || !!plantStrike;
      const cx = p.x - s * side, cz = p.z + c * side, sole = 0.086 * sy;
      if (support) {
        // 立ち位置の微修正が続くときは踏み替える。停止判定のまま足だけが取り残されないようにする。
        if (!step.locked || step.cycle !== cycle || (!moving && Math.hypot(step.x - cx, step.z - cz) > 0.14 * sy)) { step.x = cx + (moving ? dx * ahead : 0); step.z = cz + (moving ? dz * ahead : 0); step.yaw = p.h; step.cycle = cycle; }
        step.locked = true;
        target.set(step.x, sole, step.z);
      } else {
        step.locked = false;
        const u = (phase - stance) / (1 - stance), smooth = u * u * (3 - 2 * u);
        const along = -ahead + 2 * ahead * smooth;
        target.set(cx + dx * along, sole + Math.sin(u * Math.PI) * (0.07 + 0.13 * run) * (1 - 0.5 * shuffle), cz + dz * along);
      }
      const kick = strikeNow && right === strike.right ? strikeNow : null;
      // ドリブルのタッチ（render/ballview.js が歩調に合わせて出す）: 遊脚の足先を、描画の球の後ろへ寄せて戻す。立ち脚はそのまま
      const tap = p.tap && right === p.tap.right && !kick ? Math.sin(Math.PI * Math.min(1, Math.max(0, (time - p.tap.t0) / p.tap.dur))) : 0;
      if (tap > 0) {
        const b = p.tap.b, d = Math.hypot(b.x - p.x, b.y - p.z) || 1, ux = (b.x - p.x) / d, uz = (b.y - p.z) / d, back = radius + 0.12;
        target.lerp(actual.set(b.x - ux * back, sole + 0.03, b.y - uz * back), tap);
        step.locked = false;
      }
      let yaw = support && !kick ? step.yaw : p.h;
      if (kick) {
        // ボール表面に靴のつま先を合わせる。球の位置や軌道は描画側で補正しない。
        const d = Math.hypot(strike.bx - p.x, strike.bz - p.z) || 1;
        const bx = (strike.bx - p.x) / d, bz = (strike.bz - p.z) / d;
        if (strike.short) yaw += (right ? 1 : -1) * .42 * kick.weight;
        const tx = strike.bx - bx * (radius + 0.01) - Math.cos(yaw) * 0.15 * sx;
        const tz = strike.bz - bz * (radius + 0.01) - Math.sin(yaw) * 0.15 * sx;
        target.lerp(actual.set(tx + strike.dx * kick.along, strike.bh + radius + 0.045 * sy + kick.lift, tz + strike.dz * kick.along), kick.weight);
        step.locked = false;
      }
      const point = target.clone();
      const solved = solve(p, right, point, yaw);
      debug.push({ ...solved, planted: support && !kick, target: [point.x, point.y, point.z], right, kick: !!kick });
    }
    if (p.strike && time > p.strike.time + 0.24) p.strike = null;
    if (p.tap && time > p.tap.t0 + p.tap.dur) p.tap = null;
    p.footDebug = debug;
    // 最後に解いた足の位置（GK が構えから飛びつき・捕る姿勢へ移るとき、踏み切るまで足をここに残す。plant）
    const f = p.fw || (p.fw = new Float32Array(8));
    for (let i = 0; i < 2; i++) { const d = debug[i]; f[3 * i] = d.x; f[3 * i + 1] = d.z; f[3 * i + 2] = d.planted ? p.steps[i].yaw : p.h; }
    f[6] = (moving ? 0.08 + 0.035 * run : 0.018) + (p.crouch || 0); f[7] = speed;
  }
  // 姿勢（GK の飛びつきなど）の始まり: 最後に接地した足の位置 f（p.fw の写し）に足を残し、膝を曲げて体の沈みを受ける。w = 残す割合（0〜1）
  const keep = parentQ.clone();
  function plant(p, f, w) {
    if (!f || w <= 0.01) return;
    const sole = 0.086 * p.body.scale.y;
    for (let i = 0; i < 2; i++) {
      const right = i === 1, leg = right ? p.legR : p.legL, knee = right ? p.kneeR : p.kneeL, foot = right ? p.footR : p.footL;
      const lx = leg.rotation.x, ly = leg.rotation.y, lz = leg.rotation.z, kz = knee.rotation.z; keep.copy(foot.quaternion);
      solve(p, right, target.set(f[3 * i], sole, f[3 * i + 1]), f[3 * i + 2]);
      leg.rotation.set(lx + (leg.rotation.x - lx) * w, ly * (1 - w), lz + (leg.rotation.z - lz) * w); knee.rotation.z = kz + (knee.rotation.z - kz) * w;
      foot.quaternion.copy(keep.slerp(foot.quaternion, w));
    }
  }
  return { reset, update, plant };
}
