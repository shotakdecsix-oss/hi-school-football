// 描画専用の時刻・補間・脚の幾何。エンジンや保存状態には書き込まない。
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const TAU = Math.PI * 2;

// 描画で間引かれても、先読みとリプレイには受信した途中コマを残す。
export function appendFrames(buffer, frames, limit = 120) {
  for (const f of frames) {
    const last = buffer[buffer.length - 1];
    if (!last || f.t > last.t) buffer.push(f);
    else if (f.t === last.t) buffer[buffer.length - 1] = f;
  }
  if (buffer.length > limit) buffer.splice(0, buffer.length - limit);
}

// コマの枚数ではなく、試合のtickに比例して補間する（間引いたtrailにも対応）。
export function sampleFrames(seq, progress) {
  const first = seq[0], last = seq[seq.length - 1];
  const t = first.t + (last.t - first.t) * clamp(progress, 0, 1);
  if (t >= last.t) {
    let j = seq.length - 1;
    while (j > 0 && seq[j - 1].t === last.t) j--;
    return { a: seq[Math.max(0, j - 1)], b: last, u: 1 };
  }
  let i = 0;
  while (i < seq.length - 2 && seq[i + 1].t <= t) i++;
  const a = seq[i], b = seq[i + 1] || a;
  return { a, b, u: b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 1 };
}

export function motionClock() {
  let last = null;
  return {
    reset() { last = null; },
    step(t) {
      const dt = last === null ? 0 : (t - last) / 20;
      const reset = last === null || dt < 0 || dt > 5;
      last = t;
      // 大きな前進でも歩調は進める（×180/×600や描画落ち）。姿勢・接地点だけをリセット。
      return { dt: Math.max(0, dt), reset };
    },
  };
}

export const strideLength = speed => 1.05 + 0.24 * Math.min(10, Math.max(0, speed));

// プレー動作は試合時刻で止める。得点後などの演出は従来どおり、停止中も再生する。
export function advancePose(pose, gameDt, realDt) {
  pose.t += ['celebrate', 'sad', 'sorry'].includes(pose.type) ? Math.max(0, Math.min(realDt, 0.1)) : gameDt;
  return pose.t / pose.dur;
}

// 2本の骨を、足首の目標へ向ける。膝は前へ曲がり、長さ以上には伸ばさない。
export function legAngles(x, y, z, thigh, shin) {
  const d = Math.hypot(x, y, z), reach = clamp(d, Math.abs(thigh - shin) + 0.001, thigh + shin - 0.001);
  const knee = -Math.acos(clamp((reach * reach - thigh * thigh - shin * shin) / (2 * thigh * shin), -1, 1));
  return {
    hip: Math.atan2(x, Math.hypot(y, z)) - Math.atan2(shin * Math.sin(knee), thigh + shin * Math.cos(knee)),
    side: -Math.atan2(z, -y), knee, limited: d > reach + 0.001,
  };
}

// 接触の前に振りかぶり、接触後に振り抜く。時刻は試合秒。
export function strikePose(strike, time) {
  const d = time - strike.time;
  const short = strike.short, windup = short ? 0.14 : 0.2, follow = short ? 0.16 : 0.24;
  if (d < -windup || d > follow) return null;
  const before = clamp(-d / windup, 0, 1), after = clamp(d / follow, 0, 1);
  const w = d < 0 ? 1 - before : 1 - after;
  return { weight: Math.sin(w * Math.PI / 2), along: short ? -.14 * before + .15 * after : -.28 * before + .32 * after,
    lift: (short ? .05 : .10) * before + (short ? .08 : .18) * Math.sin(after * Math.PI) };
}
