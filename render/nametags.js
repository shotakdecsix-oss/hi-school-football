// 選手名の表示（3D）。頭上に「背番号 名字」を出す。背景の色帯は所属チームを示す。
// 使い方: setColors・setNames・setMode で見た目を決め、毎コマ選手・保持者・球の位置を渡す。
import { lum } from '../data/kits.js';
const FONT = '800 38px "Hiragino Sans","Yu Gothic","Noto Sans JP","Meiryo",sans-serif';
const DEF = ['#e8453c', '#3b7bf0'];

export function makeNameTags(T, scene, cam) {
  const cache = new Map(), geoCache = new Map(), tags = Array(22).fill(null);
  const projected = new T.Vector3(), up = new T.Vector3();
  let mode = 'all', names = null, colors = null;
  function tex(text, color) {
    const key = color + '|' + text; let e = cache.get(key); if (e) return e;
    const light = lum(color) > 0.6, c = document.createElement('canvas'), g = c.getContext('2d'); g.font = FONT;
    const w = Math.ceil(g.measureText(text).width) + 30, h = 58; c.width = w; c.height = h; g.font = FONT;
    g.fillStyle = light ? '#f4f7f4f5' : '#101b17f5'; g.fillRect(0, 0, w, h);
    g.fillStyle = color; g.fillRect(0, h - 8, w, 8);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = light ? '#101b17' : '#ffffff'; g.fillText(text, w / 2, (h - 8) / 2 + 2);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    e = { t, aspect: w / h }; cache.set(key, e); return e;
  }
  function build() {
    for (let i = 0; i < 22; i++) {
      const d = names?.[i], text = d ? `${d.no ?? ''} ${d.name || ''}`.trim() : '';
      const color = colors?.[i] || DEF[i < 11 ? 0 : 1], old = tags[i];
      if (old?.text === text && old.color === color) continue;
      if (old) { scene.remove(old.mesh); old.m.dispose(); tags[i] = null; }
      if (!text) continue;
      const { t, aspect } = tex(text, color);
      const m = new T.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false });
      let g = geoCache.get(aspect); if (!g) { g = new T.PlaneGeometry(aspect, 1); geoCache.set(aspect, g); }
      const mesh = new T.Mesh(g, m); mesh.renderOrder = 10; mesh.visible = false; scene.add(mesh);
      tags[i] = { mesh, m, text, color, aspect, x: 0, y: 0, sx: 0, sy: 0, scale: 0 };
    }
  }
  function avoid(tag, x, y, sx, sy) {
    if (Math.abs(tag.x - x) >= tag.sx + sx || Math.abs(tag.y - y) >= tag.sy + sy) return false;
    const above = y + sy + tag.sy, below = y - sy - tag.sy;
    const lower = above + tag.sy > 1 || (below - tag.sy >= -1 && tag.y < y);
    const target = lower ? below : above;
    tag.mesh.position.addScaledVector(up, (target - tag.y) / tag.scale);
    tag.y = target;
    return true;
  }
  return {
    setNames(list) { names = Array.isArray(list) ? list : null; build(); }, // 交代で背番号・名前が替わったときも呼び直す
    setColors(list) { colors = Array.isArray(list) ? list : null; if (names) build(); }, // 22人のシャツの色
    setMode(v) { mode = v === 'near' || v === 'own' || v === 'none' ? v : 'all'; },
    dispose() {
      for (const tag of tags) if (tag) { scene.remove(tag.mesh); tag.m.dispose(); }
      for (const entry of cache.values()) entry.t.dispose();
      for (const geometry of geoCache.values()) geometry.dispose();
    },
    update(players, holder, ball, height) {
      if (!names || mode === 'none') {
        for (const s of tags) if (s) s.mesh.visible = false;
        return;
      }
      cam.updateMatrixWorld();
      up.setFromMatrixColumn(cam.matrixWorld, 1);
      projected.copy(ball).project(cam);
      const bx = projected.x, by = projected.y, ballOnScreen = projected.z > -1 && projected.z < 1;
      const bySize = 20 / Math.max(1, height), bxSize = bySize / cam.aspect;
      for (let i = 0; i < tags.length; i++) {
        const s = tags[i]; if (!s) continue;
        const p = players[i];
        const show = mode === 'all' || (mode === 'own' && i < 11)
          || (mode === 'near' && (i === holder || Math.hypot(p.x - ball.x, p.z - ball.z) <= 10));
        if (!show || !p.root.visible) { s.mesh.visible = false; continue; }
        s.mesh.position.set(p.x, 2.1 * p.look.sy, p.z);
        projected.copy(s.mesh.position).applyMatrix4(cam.matrixWorldInverse);
        if (projected.z >= -cam.near) { s.mesh.visible = false; continue; }
        s.scale = cam.projectionMatrix.elements[5] / -projected.z;
        const h = (i === holder ? 40 : 34) / (Math.max(1, height) * s.scale);
        const offset = h * 0.6;
        s.mesh.position.addScaledVector(up, offset);
        projected.applyMatrix4(cam.projectionMatrix);
        s.x = projected.x; s.y = projected.y + offset * s.scale;
        s.sy = h * s.scale * 0.5; s.sx = s.sy * s.aspect / cam.aspect;
        s.mesh.visible = true; s.mesh.renderOrder = 10;
        s.mesh.scale.set(h, h, 1);
        if (ballOnScreen) avoid(s, bx, by, bxSize, bySize);
      }
      const priority = tags[holder];
      if (priority?.mesh.visible) priority.mesh.renderOrder = 11;
      const placed = priority?.mesh.visible ? [priority] : [];
      for (const s of tags) if (s?.mesh.visible) {
        if (ballOnScreen) avoid(s, bx, by, bxSize, bySize);
        if (mode === 'near' && s !== priority) {
          if (placed.some(p => Math.abs(s.x - p.x) < s.sx + p.sx && Math.abs(s.y - p.y) < s.sy + p.sy)) {
            s.mesh.visible = false;
            continue;
          }
          placed.push(s);
        } else if (s !== priority && priority?.mesh.visible) {
          avoid(s, priority.x, priority.y, priority.sx, priority.sy);
        }
        s.mesh.quaternion.copy(cam.quaternion);
      }
    },
  };
}
