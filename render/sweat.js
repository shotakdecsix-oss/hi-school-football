// 選手の汗（3D）。体力が減るほど、選手の「後ろ側」（進行方向の反対）に 💦 が出る（表示だけ。試合の結果には影響しない）。
// 0 個（元気）・1 個（少し疲れ）・2 個（かなり疲れ）。絵は 💦 に似せて描く（絵文字フォントに頼らない）。
// 使い方: const s = makeSweat(T, scene); 毎コマ s.update(dt, sta(22人の体力 0〜1), (i) => 頭のワールド位置 {x,y,z}, (i) => 描かないか, (i) => 向き(ラジアン。前=(cos,sin) の x,z)); s.setLevel('on'|'off'); s.dispose()
export const sweatLevel = (sta) => Math.max(0, Math.min(1, (0.95 - sta) / 0.5)); // 体力 0.92 以上は汗なし・0.37 以下で最大（90分の終盤で 0.5〜0.6 ならほどよく汗）
export const sweatCount = (sta) => { const lv = sweatLevel(sta); return lv < 0.2 ? 0 : lv < 0.55 ? 1 : 2; }; // 💦 の個数（体力 0.85 未満で1個・0.675 未満で2個）
const N = 2; // 1人あたりの 💦 の上限

export function makeSweat(T, scene) {
  const pos = new Float32Array(22 * N * 3);
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 96; // 💦: 大きなしずく1つ＋小さなしずく2つ＋飛び散る線
  {
    const g = cv.getContext('2d'), drop = (cx, cy, r) => { g.beginPath(); g.moveTo(cx, cy - r * 1.7); g.bezierCurveTo(cx, cy - r * 0.8, cx + r, cy - r * 0.3, cx + r, cy + r * 0.3); g.arc(cx, cy + r * 0.3, r, 0, Math.PI, false); g.bezierCurveTo(cx - r, cy - r * 0.3, cx, cy - r * 0.8, cx, cy - r * 1.7); g.closePath(); g.fillStyle = '#4fb8ff'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#ffffff'; g.stroke(); g.beginPath(); g.ellipse(cx - r * 0.4, cy + r * 0.45, r * 0.18, r * 0.38, 0.4, 0, 6.3); g.fillStyle = '#ffffffcc'; g.fill(); };
    drop(36, 56, 17); drop(68, 34, 9); drop(66, 74, 8);
    g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(52, 14); g.lineTo(60, 8); g.moveTo(78, 52); g.lineTo(88, 50); g.stroke();
  }
  const tex = new T.CanvasTexture(cv);
  const mat = new T.PointsMaterial({ map: tex, size: 0.9, sizeAttenuation: true, transparent: true, alphaTest: 0.2, depthWrite: false });
  const pts = new T.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  let clock = 0, on = true, shown = 0;
  function update(dt, sta, head, skip, face) {
    clock += Math.min(dt, 0.1);
    pts.visible = on;
    if (!on) return;
    shown = 0;
    for (let i = 0; i < 22; i++) {
      const n = sta ? sweatCount(sta[i]) : 0, h = n && !skip(i) ? head(i) : null, f = face ? face(i) : 0;
      for (let j = 0; j < N; j++) {
        const o = 3 * (i * N + j);
        if (!h || j >= n) { pos[o + 1] = -100; continue; }
        // 後ろ（進行方向の反対）へ流れ、少し浮いて戻る。2個目は位相をずらして、すこし横へ
        const age = (clock * 0.9 + j * 0.5 + i * 0.13) % 1, back = 0.38 + 0.42 * age + 0.16 * j, side = (j ? 0.22 : -0.1);
        const bx = -Math.cos(f), bz = -Math.sin(f);
        pos[o] = h.x + bx * back - bz * side; pos[o + 2] = h.z + bz * back + bx * side;
        pos[o + 1] = h.y + 0.12 + 0.2 * age - 0.18 * j; shown++;
      }
    }
    geo.attributes.position.needsUpdate = true;
  }
  const info = () => ({ shown, p0: [pos[0], pos[1], pos[2]], vis: pts.visible }); // 確認用
  return { update, info, setLevel(v) { on = v !== 'off'; }, dispose() { scene.remove(pts); geo.dispose(); mat.dispose(); tex.dispose(); } };
}
