// BVH の読み取りと順運動学（FK）・クォータニオンの小道具。tools/mocap2pose.mjs から使う。
export const v = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: (a) => Math.hypot(...a), norm: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
};
export const q = { // [x,y,z,w]
  axis: (ax, ang) => { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; },
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  inv: (a) => [-a[0], -a[1], -a[2], a[3]],
  rot: (a, p) => { const t = v.mul(v.cross(a, p), 2); return v.add(v.add(p, v.mul(t, a[3])), v.cross(a, t)); },
  norm: (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); },
  basis: (x, y, z) => { // 列ベクトル x,y,z の回転行列 → クォータニオン
    const [m00, m10, m20] = x, [m01, m11, m21] = y, [m02, m12, m22] = z, tr = m00 + m11 + m22;
    let s;
    if (tr > 0) { s = Math.sqrt(tr + 1) * 2; return q.norm([(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]); }
    if (m00 > m11 && m00 > m22) { s = Math.sqrt(1 + m00 - m11 - m22) * 2; return q.norm([s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]); }
    if (m11 > m22) { s = Math.sqrt(1 + m11 - m00 - m22) * 2; return q.norm([(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]); }
    s = Math.sqrt(1 + m22 - m00 - m11) * 2; return q.norm([(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]);
  },
};
export function parseBVH(text) {
  const tok = text.split(/\s+/).filter(Boolean), joints = [], stack = [];
  let i = 0, pending = null;
  while (tok[i] !== 'MOTION') {
    const t = tok[i++];
    if (t === 'ROOT' || t === 'JOINT') pending = { name: tok[i++], parent: stack.length ? stack[stack.length - 1] : -1, offset: [0, 0, 0], channels: [] };
    else if (t === 'End') { i++; pending = { name: joints[stack[stack.length - 1]].name + '_end', parent: stack[stack.length - 1], offset: [0, 0, 0], channels: [] }; }
    else if (t === '{') { stack.push(joints.length); joints.push(pending); }
    else if (t === '}') stack.pop();
    else if (t === 'OFFSET') { joints[stack[stack.length - 1]].offset = [+tok[i++], +tok[i++], +tok[i++]]; }
    else if (t === 'CHANNELS') { const n = +tok[i++]; joints[stack[stack.length - 1]].channels = tok.slice(i, i + n); i += n; }
  }
  i++; // MOTION
  i++; const n = +tok[i++]; i += 2; const dt = +tok[i++];
  const AX = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }, frames = [];
  for (let f = 0; f < n; f++) {
    const pos = {}, rot = {}, list = [];
    joints.forEach((j) => {
      let off = j.offset.slice(), r = [0, 0, 0, 1];
      for (const c of j.channels) {
        const val = +tok[i++];
        if (!Number.isFinite(val)) throw new Error('bad value');
        if (c.endsWith('position')) off['XYZ'.indexOf(c[0])] = val; else r = q.mul(r, q.axis(AX[c[0]], val * Math.PI / 180));
      }
      const par = j.parent < 0 ? null : list[j.parent];
      const R = par ? q.mul(par.R, r) : r, P = par ? v.add(par.P, q.rot(par.R, off)) : off;
      list.push({ R, P }); rot[j.name] = R; pos[j.name] = P;
    });
    frames.push({ pos, rot });
  }
  return { joints, frames, dt };
}
