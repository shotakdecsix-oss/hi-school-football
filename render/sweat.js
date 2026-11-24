// 選手の汗（3D）。体力が減るほど、頭の上・横に汗の粒が増える（表示だけ。試合の結果には影響しない）。
// 使い方: const s = makeSweat(T, scene); 毎コマ s.update(dt, sta(22人の体力 0〜1) , (i) => 頭のワールド位置 {x,y,z}, (i) => 描かないか); s.setLevel('on'|'off'); s.dispose()
export const sweatLevel = (sta) => Math.max(0, Math.min(1, (0.95 - sta) / 0.5)); // 体力 0.92 以上は汗なし・0.37 以下で最大（90分の終盤で 0.5〜0.6 ならほどよく汗）
const N = 12; // 1人あたりの粒の上限

export function makeSweat(T, scene) {
  const pos = new Float32Array(22 * N * 3), seed = new Float32Array(22 * N * 3);
  for (let k = 0; k < 22 * N; k++) { // 粒ごとの固定の乱れ（位相・向き・距離）
    const a = ((k * 2654435761) >>> 0) / 4294967296, b = ((k * 40503 + 17) >>> 0) / 65536 % 1, c = ((k * 9973 + 5) >>> 0) / 4096 % 1;
    seed[3 * k] = a; seed[3 * k + 1] = b; seed[3 * k + 2] = c;
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; // しずく形（青い粒に白い縁と光）
  { const g = cv.getContext('2d'); g.beginPath(); g.moveTo(32, 4); g.bezierCurveTo(32, 18, 52, 30, 52, 42); g.arc(32, 42, 20, 0, Math.PI, false); g.bezierCurveTo(12, 30, 32, 18, 32, 4); g.closePath();
    g.fillStyle = '#4fb8ff'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#ffffff'; g.stroke(); g.beginPath(); g.ellipse(25, 44, 4, 8, 0.4, 0, 6.3); g.fillStyle = '#ffffffcc'; g.fill(); }
  const tex = new T.CanvasTexture(cv);
  const mat = new T.PointsMaterial({ map: tex, size: 0.62, sizeAttenuation: true, transparent: true, alphaTest: 0.2, depthWrite: false });
  const pts = new T.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  let clock = 0, on = true;
  function update(dt, sta, head, skip) {
    clock += Math.min(dt, 0.1);
    pts.visible = on;
    if (!on) return;
    for (let i = 0; i < 22; i++) {
      const lv = sta ? sweatLevel(sta[i]) : 0, show = !skip(i) && lv > 0 ? Math.ceil(lv * N) : 0, h = show ? head(i) : null;
      for (let j = 0; j < N; j++) {
        const k = i * N + j, o = 3 * k;
        if (!h || j >= show) { pos[o + 1] = -100; continue; }
        const life = 0.7 + 0.5 * seed[o + 1], age = ((clock / life + seed[o]) % 1), ang = (seed[o] * 6.2832 * 7 + seed[o + 2] * 6.2832) % 6.2832;
        // 追13（SHO「下に垂れてユニフォームが隠れる」）: 頭の上〜横へ飛ばす。上へ跳ね上がって山なりに戻っても頭の高さより下には落とさない（age=1 でも頭の +0.2m）。
        const r = 0.14 + 0.1 * seed[o + 2] + 0.34 * age * (0.5 + lv);
        pos[o] = h.x + Math.cos(ang) * r; pos[o + 2] = h.z + Math.sin(ang) * r;
        pos[o + 1] = h.y + 0.1 + 0.1 * seed[o + 1] + age * 0.62 - age * age * 0.44;
      }
    }
    geo.attributes.position.needsUpdate = true;
  }
  const info = () => { let n = 0; for (let k = 0; k < 22 * N; k++) if (pos[3 * k + 1] > -50) n++; return { shown: n, p0: [pos[0], pos[1], pos[2]], vis: pts.visible }; }; // 確認用
  return { update, info, setLevel(v) { on = v !== 'off'; }, dispose() { scene.remove(pts); geo.dispose(); mat.dispose(); tex.dispose(); } };
}
