// 選手名の表示（3D）。吹き出しではなく、頭の少し上に「背番号 名字」の小さな名札を出す。名札の色はチームカラー（シャツの色）。見た目だけで、試合の結果には関わらない。
// 使い方: const n = makeNameTags(T, scene, cam); n.setColors([22人のシャツの色]); n.setNames([{no,name}×22]); n.setMode('all'|'own'|'none'); 毎コマ n.update(i→{x,z}, i→隠すか)
import { lum } from '../data/kits.js';
const FONT = '800 38px "Hiragino Sans","Yu Gothic","Noto Sans JP","Meiryo",sans-serif';
const DEF = ['#e8453c', '#3b7bf0'];

export function makeNameTags(T, scene, cam) {
  const cache = new Map(), geoCache = new Map(), tags = [];
  let mode = 'all', names = null, colors = null;
  function tex(text, color) {
    const key = color + '|' + text; let e = cache.get(key); if (e) return e;
    const light = lum(color) > 0.6, c = document.createElement('canvas'), g = c.getContext('2d'); g.font = FONT;
    const w = Math.ceil(g.measureText(text).width) + 36, h = 58; c.width = w; c.height = h; g.font = FONT;
    const r = 18; g.beginPath(); g.moveTo(r, 3); g.lineTo(w - r, 3); g.quadraticCurveTo(w - 3, 3, w - 3, r); g.lineTo(w - 3, h - r); g.quadraticCurveTo(w - 3, h - 3, w - r, h - 3);
    g.lineTo(r, h - 3); g.quadraticCurveTo(3, h - 3, 3, h - r); g.lineTo(3, r); g.quadraticCurveTo(3, 3, r, 3); g.closePath();
    g.fillStyle = color; g.fill(); g.lineWidth = 4; g.strokeStyle = light ? '#222' : '#fff'; g.stroke();
    g.fillStyle = light ? '#111' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    e = { t, aspect: w / h }; cache.set(key, e); return e;
  }
  function build() {
    for (const s of tags) { if (s) { scene.remove(s.mesh); s.m.dispose(); } }
    tags.length = 0;
    for (let i = 0; i < 22; i++) {
      const d = names?.[i]; if (!d) { tags.push(null); continue; }
      const nm = String(d.name || '').split(/[\s　]/)[0], text = `${d.no ?? ''} ${nm}`.trim(); if (!text) { tags.push(null); continue; }
      const { t, aspect } = tex(text, colors?.[i] || DEF[i < 11 ? 0 : 1]);
      const m = new T.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false });
      let g = geoCache.get(aspect); if (!g) { g = new T.PlaneGeometry(aspect, 1); geoCache.set(aspect, g); }
      const mesh = new T.Mesh(g, m); mesh.renderOrder = 10; mesh.visible = false; scene.add(mesh); tags.push({ mesh, m });
    }
  }
  return {
    setNames(list) { names = Array.isArray(list) ? list : null; build(); }, // 交代で背番号・名前が替わったときも呼び直す
    setColors(list) { colors = Array.isArray(list) ? list : null; if (names) build(); }, // 22人のシャツの色
    setMode(v) { mode = v === 'own' || v === 'none' ? v : 'all'; },
    update(pos, hidden, headY = 2.1) {
      for (let i = 0; i < tags.length; i++) {
        const s = tags[i]; if (!s) continue;
        const show = mode === 'all' || (mode === 'own' && i < 11);
        if (!show || (hidden && hidden(i))) { s.mesh.visible = false; continue; }
        const P = pos(i), d = Math.hypot(cam.position.x - P.x, cam.position.z - P.z), h = Math.min(1.4, Math.max(0.3, d * 0.024)); // 画面での大きさがほぼ一定になるよう距離に比例
        s.mesh.visible = true; s.mesh.position.set(P.x, headY + h * 0.5, P.z); s.mesh.scale.set(h, h, 1); s.mesh.lookAt(cam.position);
      }
    },
  };
}
