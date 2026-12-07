// エクストリーム発動中の虹色の尾（見た目だけ。球の描画位置を読むだけで、試合には触らない）。
// 回転の尾（ballspin.js）は線1px・曲がる球だけなので、発動中は全ての球の動きに帯を出す。
export const XF = {
  LIFE: [0.9, 1.4, 1.8], // 尾に残る長さ（試合の秒。画質 0・1・2）
  N: [20, 40, 60],       // 点の数の上限
  STEP: 0.35,            // 点を足す間隔（m）
  JUMP: 8,               // これ以上跳んだら置き直し（つながない）
  WIDTH: 0.4,            // 球の側の幅（m）。後ろへ細くなる
  FADE: 0.3,             // 出入り（実時間の秒）
  HUE_V: 0.25,           // 色が回る速さ（周/秒。明滅しない）
};

// 色相 h（0〜1）の虹色を out[o..o+2] へ
function hue(h, out, o) {
  for (let i = 0; i < 3; i++) {
    const k = ((h + [0, 2 / 3, 1 / 3][i]) % 1) * 6;
    out[o + i] = Math.max(0, Math.min(1, Math.abs(k - 3) - 1));
  }
}

export function createExtremeTrail(T, scene, { camera, quality = 1, own = (o) => o }) {
  const q = Math.max(0, Math.min(2, quality | 0)), maxN = XF.N[q];
  const g = own(new T.BufferGeometry());
  const pos = new Float32Array(maxN * 18), col = new Float32Array(maxN * 18); // 区間ごとに三角形2枚
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.setDrawRange(0, 0);
  const mat = own(new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide }));
  const mesh = new T.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
  const pts = [];
  let on = false, level = 0, phase = 0, last = -1;
  function clear() { pts.length = 0; last = -1; mesh.visible = false; g.setDrawRange(0, 0); }
  // x, y, z = 描画の球の中心（y=高さ）。time = 試合の秒。dt = 実時間の秒
  function step(x, y, z, time, dt) {
    level = Math.max(0, Math.min(1, level + (on ? dt : -dt) / XF.FADE));
    if (!level) { if (pts.length) clear(); return; }
    phase = (phase + dt * XF.HUE_V) % 1;
    const p = pts[pts.length - 1];
    if (time < last || (p && Math.hypot(x - p[0], y - p[1], z - p[2]) > XF.JUMP)) pts.length = 0;
    last = time;
    const tip = pts[pts.length - 1];
    if (!tip || Math.hypot(x - tip[0], y - tip[1], z - tip[2]) >= XF.STEP) { pts.push([x, y, z, time]); if (pts.length > maxN) pts.shift(); }
    while (pts.length && time - pts[0][3] > XF.LIFE[q]) pts.shift();
    const line = [...pts, [x, y, z]], n = Math.min(line.length - 1, maxN), start = line.length - 1 - n;
    if (n < 1) { mesh.visible = false; return; }
    const cam = camera.position;
    const side = (i) => { // 帯の幅の向き = 進む向き × 視線
      const a = line[Math.max(start, i - 1)], b = line[Math.min(line.length - 1, i + 1)], c = line[i];
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], ex = cam.x - c[0], ey = cam.y - c[1], ez = cam.z - c[2];
      const sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex, len = Math.hypot(sx, sy, sz) || 1;
      const w = XF.WIDTH / 2 * (0.15 + 0.85 * (i - start) / n) / len;
      return [sx * w, sy * w, sz * w];
    };
    let o = 0, s0 = side(start);
    for (let i = start; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], s1 = side(i + 1);
      const h0 = (phase + (line.length - 1 - i) / 18) % 1, h1 = (phase + (line.length - 2 - i) / 18) % 1;
      for (const [v, s, k, h] of [[a, s0, 1, h0], [a, s0, -1, h0], [b, s1, 1, h1], [b, s1, 1, h1], [a, s0, -1, h0], [b, s1, -1, h1]]) {
        pos[o] = v[0] + s[0] * k; pos[o + 1] = v[1] + s[1] * k; pos[o + 2] = v[2] + s[2] * k; hue(h, col, o); o += 3;
      }
      s0 = s1;
    }
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    g.setDrawRange(0, o / 3);
    mat.opacity = 0.9 * level; mesh.visible = true;
  }
  return { set(v) { on = !!v; }, step, clear, mesh, info: () => ({ on, level, points: pts.length, visible: mesh.visible }) };
}
