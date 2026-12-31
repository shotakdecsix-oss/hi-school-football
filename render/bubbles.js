// 選手の吹き出し（3D）。エンジンの演出キュー（engine/cue.js）を、選手の頭上に短く出す。見た目だけで、試合の結果には関わらない。
// 使い方: const b = makeBubbles(T, scene, cam); b.push(キュー配列); 毎コマ b.update(curT, dt, 選手の位置 f(i)=>{x,z}, 頭の高さ)
import { bubbleOf } from '../data/cues.js';

const STY = { play: ['#ffffff', '#3b4252'], trait: ['#fff4c2', '#d4a017'], mind: ['#efe2ff', '#8a5cd6'], result: ['#ffe3e0', '#e5231b'], instr: ['#dff3ff', '#2a8ac4'] };
const MAX_LIVE = 3, LIFE = 1.7, LATE_T = 60; // 同時に出す数・表示の長さ（秒）・これより古いキューは捨てる（tick。3秒）
const FONT = '700 34px "Hiragino Sans","Yu Gothic","Noto Sans JP","Meiryo",sans-serif';

export function makeBubbles(T, scene, cam) {
  let level = 'all'; // 'all' すべて・'few' 少なめ（重要度 2 以上＝シュート・スルーパス・クロス・特性・気質・結果）・'none' なし
  const q = [], live = [], cache = new Map(), geoCache = new Map();
  function tex(text, style) {
    const key = style + '|' + text; let e = cache.get(key); if (e) return e;
    const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = FONT;
    const w = Math.ceil(g.measureText(text).width) + 44, h = 64, tail = 16; c.width = w; c.height = h + tail; g.font = FONT;
    const [bg, line] = STY[style] || STY.play;
    g.fillStyle = bg; g.strokeStyle = line; g.lineWidth = 5; g.beginPath();
    const r = 22, x0 = 3, y0 = 3, x1 = w - 3, y1 = h - 3;
    g.moveTo(x0 + r, y0); g.lineTo(x1 - r, y0); g.quadraticCurveTo(x1, y0, x1, y0 + r); g.lineTo(x1, y1 - r); g.quadraticCurveTo(x1, y1, x1 - r, y1);
    g.lineTo(w / 2 + 12, y1); g.lineTo(w / 2, h + tail - 2); g.lineTo(w / 2 - 12, y1); g.lineTo(x0 + r, y1); g.quadraticCurveTo(x0, y1, x0, y1 - r); g.lineTo(x0, y0 + r); g.quadraticCurveTo(x0, y0, x0 + r, y0);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#222'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    e = { t, aspect: w / (h + tail) }; cache.set(key, e); return e;
  }
  function make(b) {
    const { t, aspect } = tex(b.text, b.style);
    const m = new T.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false });
    let g = geoCache.get(aspect); if (!g) { g = new T.PlaneGeometry(aspect, 1); geoCache.set(aspect, g); }
    const mesh = new T.Mesh(g, m); mesh.renderOrder = 20; scene.add(mesh); return { mesh, m };
  }
  const drop = (L) => { scene.remove(L.mesh); L.m.dispose(); };
  return {
    push(list) { if (level === 'none') return; for (const c of list) { const b = bubbleOf(c); if (b && (level === 'all' || b.pri >= 2)) q.push({ t: c[0], p: c[3], ...b }); } },
    setLevel(v) { level = v === 'few' || v === 'none' ? v : 'all'; if (level === 'none') this.clear(); else if (level === 'few') { for (let i = q.length - 1; i >= 0; i--) if (q[i].pri < 2) q.splice(i, 1); for (let k = live.length - 1; k >= 0; k--) if (live[k].pri < 2) { drop(live[k]); live.splice(k, 1); } } },
    clear() { q.length = 0; for (const L of live) drop(L); live.length = 0; },
    // curT: 表示中のコマの tick。pos(i) → {x, z}（three の座標）。headY: 頭の上の高さ（m）
    update(curT, dt, pos, headY = 2.7, size = 1) { // size: 寄りの演出中は小さくする
      while (q.length && q[0].t <= curT) {
        const b = q.shift(); if (curT - b.t > LATE_T) continue;
        const old = live.findIndex((L) => L.p === b.p); // 同じ選手の古い吹き出しは置き換える
        if (old >= 0) { if (live[old].pri > b.pri) continue; drop(live[old]); live.splice(old, 1); }
        if (live.length >= MAX_LIVE) { let lo = 0; for (let i = 1; i < live.length; i++) if (live[i].pri < live[lo].pri || (live[i].pri === live[lo].pri && live[i].age > live[lo].age)) lo = i; if (live[lo].pri > b.pri) continue; drop(live[lo]); live.splice(lo, 1); }
        const L = make(b); L.p = b.p; L.pri = b.pri; L.age = 0; live.push(L);
      }
      for (let k = live.length - 1; k >= 0; k--) {
        const L = live[k]; L.age += Math.min(dt, 0.1);
        if (L.age > LIFE) { drop(L); live.splice(k, 1); continue; }
        const P = pos(L.p), u = L.age / LIFE, pop = u < 0.12 ? u / 0.12 : 1, fade = u > 0.8 ? (1 - u) / 0.2 : 1;
        const d = Math.hypot(cam.position.x - P.x, cam.position.z - P.z), s = Math.min(2.8, Math.max(1.1, d / 18)) * (0.6 + 0.4 * pop) * size;
        L.mesh.position.set(P.x, headY + u * 0.5 + 0.3 * s, P.z); L.mesh.scale.set(s, s, 1); L.mesh.lookAt(cam.position); L.m.opacity = fade;
      }
    },
  };
}
