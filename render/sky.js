// 時間帯（昼・夕・夜）と天候（晴・曇・雨・雪）。会場（venue.js）・画質とは独立。
// 使い方: createView3D(canvas, { sky: 'night-rain-autumn' })（'時間帯-天候-季節' の文字列か { time, weather, season }。季節は省略可）。実行中は view.setSky(...)。
// 画質は雨・雪の粒の数（細かさ）にだけ効く。晴・昼が従来の見た目。
export const TIMES = ['day', 'dusk', 'night'];
export const WEATHERS = ['clear', 'cloudy', 'rain', 'snow'];
export const SEASONS = ['spring', 'summer', 'autumn', 'winter']; // 季節の色合い（任意。省略 = 変えない）
export const SEASON_NAMES = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
export const TIME_NAMES = { day: '昼', dusk: '夕方', night: '夜' };
export const WEATHER_NAMES = { clear: '晴れ', cloudy: '曇り', rain: '雨', snow: '雪' };

export function normSky(d) {
  let time = 'day', weather = 'clear', season = null;
  if (typeof d === 'string') for (const a of d.split('-')) { if (TIMES.includes(a)) time = a; else if (WEATHERS.includes(a)) weather = a; else if (SEASONS.includes(a)) season = a; }
  else if (d) { if (TIMES.includes(d.time)) time = d.time; if (WEATHERS.includes(d.weather)) weather = d.weather; if (SEASONS.includes(d.season)) season = d.season; }
  return { time, weather, season };
}

// 季節（軽く）: tint=観客席・フェンスなどの色づけ、pitch=芝、ground=外の地面、sky=空へ寄せる色と度合い
const SEASON = {
  spring: { tint: [1.02, 1.03, 1.0], pitch: [0.98, 1.06, 0.97], ground: [1.0, 1.03, 0.98], sky: ['#f3d5e0', 0.1] },
  summer: { tint: [1.04, 1.02, 0.96], pitch: [0.95, 1.08, 0.9], ground: [1.02, 1.02, 0.94], sky: ['#5fb4ff', 0.12] },
  autumn: { tint: [1.06, 0.96, 0.86], pitch: [1.06, 0.96, 0.8], ground: [1.05, 0.92, 0.8], sky: ['#f0b070', 0.14] },
  winter: { tint: [0.92, 0.97, 1.06], pitch: [0.98, 0.93, 0.84], ground: [0.95, 0.97, 1.0], sky: ['#a8c0d8', 0.16] },
};

// 時間帯: top/hor=空の上・地平線の色、hemi*/sun*=光、tint=観客席などの色づけ、pitch/ground=ピッチ・外の地面（夜はナイター照明でピッチだけ明るい）、lum=明るさ
const TIME = {
  day: { top: '#5b9bd5', hor: '#d3e6f3', hemi: 1.0, hs: '#ffffff', hg: '#3a5a44', sun: '#ffffff', sunI: 0.75, sunPos: [-30, 60, 25], tint: [1, 1, 1], pitch: [1, 1, 1], ground: [1, 1, 1], lum: 1 },
  dusk: { top: '#34416e', hor: '#f0a468', hemi: 0.85, hs: '#ffd9b8', hg: '#4a4a44', sun: '#ff9f5a', sunI: 0.6, sunPos: [-60, 22, 15], tint: [1, 0.72, 0.55], pitch: [0.96, 0.8, 0.62], ground: [0.85, 0.68, 0.55], lum: 0.7 },
  night: { top: '#04070d', hor: '#17223a', hemi: 0.9, hs: '#d5e3ff', hg: '#78879a', sun: '#c4d2ff', sunI: 0.4, sunPos: [-20, 70, 30], tint: [0.2, 0.24, 0.36], pitch: [0.9, 0.95, 1], ground: [0.3, 0.34, 0.45], lum: 0.12 },
};
// 天候: gray=空を灰色へ寄せる度合い、li=光の倍率、tn=色づけの倍率、pn=ピッチの倍率、fog=[近, 遠]
const WEA = {
  clear: { gray: 0, li: 1, tn: 1, pn: 1, fog: null },
  cloudy: { gray: 0.6, li: 0.82, tn: 0.9, pn: 0.94, fog: [90, 460] },
  rain: { gray: 0.85, li: 0.7, tn: 0.78, pn: 0.84, fog: [50, 300] },
  snow: { gray: 0.7, li: 0.88, tn: 0.92, pn: 0.95, fog: [40, 240] },
};
const GRAY_TOP = '#8b96a0', GRAY_HOR = '#c6ccd2';
const BOX = 80, BOXH = 30; // 雨雪の粒を入れる箱（見ている所のまわり）

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ctx = { scene, hemi, sun, q, THEME }
export function buildSky(T, def, ctx) {
  const { scene, hemi, sun, stadiumLights, q } = ctx, S = TIME[def.time], W = WEA[def.weather];
  const group = new T.Group(), owned = [];
  const own = (o) => (owned.push(o), o);
  const mix = (a, b, k) => new T.Color(a).lerp(new T.Color(b), k);
  const grayK = W.gray, lum = S.lum;
  const SE = def.season ? SEASON[def.season] : null, seK = SE ? SE.sky[1] * Math.max(lum, 0.15) : 0;
  let top = mix(S.top, new T.Color(GRAY_TOP).multiplyScalar(Math.max(lum, 0.08) * 1.0), grayK);
  let hor = mix(S.hor, new T.Color(GRAY_HOR).multiplyScalar(Math.max(lum, 0.1) * 1.0), grayK);
  if (SE) { top = top.lerp(new T.Color(SE.sky[0]).multiplyScalar(Math.max(lum, 0.1)), seK * 0.6); hor = hor.lerp(new T.Color(SE.sky[0]).multiplyScalar(Math.max(lum, 0.1)), seK); }

  // 光
  hemi.color.set(S.hs); hemi.groundColor.set(S.hg); hemi.intensity = S.hemi * (def.weather === 'clear' ? 1 : 0.5 + 0.5 * W.li);
  sun.color.set(S.sun); sun.intensity = S.sunI * W.li; sun.position.set(...S.sunPos);
  // ピッチ上の立体物を両側から照らす。雨でも選手の明るさを保つ。
  stadiumLights?.forEach((light, i) => {
    light.visible = def.time === 'night';
    light.intensity = (i === 0 ? 1.15 : 0.95) * (0.85 + 0.15 * W.li);
  });

  // 背景・霧
  scene.background = hor.clone();
  scene.fog = W.fog ? new T.Fog(hor.clone(), W.fog[0], W.fog[1]) : null;

  // 空の半球（カメラについていく）
  const R = 380, geo = own(new T.SphereGeometry(R, 20, 12));
  const pos = geo.attributes.position, col = [];
  for (let i = 0; i < pos.count; i++) {
    const t = Math.pow(Math.max(0, pos.getY(i) / R), 0.6), c = hor.clone().lerp(top, Math.min(1, t));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const dome = new T.Mesh(geo, own(new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false })));
  dome.renderOrder = -10; dome.frustumCulled = false; group.add(dome);

  // 星（夜の晴れだけ）
  if (def.time === 'night' && def.weather === 'clear') {
    const r = rng(5), sp = [];
    for (let i = 0; i < 160; i++) { const a = r() * Math.PI * 2, e = 0.12 + r() * 1.3; sp.push(Math.cos(a) * Math.cos(e) * R * 0.98, Math.sin(e) * R * 0.98, Math.sin(a) * Math.cos(e) * R * 0.98); }
    const g = own(new T.BufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
    const stars = new T.Points(g, own(new T.PointsMaterial({ color: '#dfe6ff', size: 1.6, sizeAttenuation: false, fog: false, depthWrite: false })));
    stars.frustumCulled = false; dome.add(stars);
  }

  // 雪の積もり（外の地面は白く、ピッチはうっすら）
  const ovl = [];
  if (def.weather === 'snow') {
    const mk = (w, d, y, color, op) => { const m = new T.Mesh(own(new T.PlaneGeometry(w, d)), own(new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }))); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = -5; group.add(m); return m; };
    const g = new T.Color('#e8eef2').multiply(new T.Color(...S.ground.map((v) => Math.min(1, v * 1.1))));
    const p = new T.Color('#f2f6f8').multiply(new T.Color(...S.pitch));
    mk(420, 320, -0.03, g, 0.95); mk(2 * 52.5 + 6, 2 * 34 + 6, 0.012, p, 0.2);
    ovl.push(1);
  }

  // 雨・雪の粒（数は画質で変える＝細かさだけ）
  const kind = def.weather === 'rain' || def.weather === 'snow' ? def.weather : null;
  let parts = null;
  if (kind) {
    const n = Math.round((kind === 'rain' ? 650 : 800) * q.pr), r = rng(kind === 'rain' ? 11 : 17), P = new Float32Array(n * 3), V = new Float32Array(n);
    for (let i = 0; i < n; i++) { P[i * 3] = (r() - 0.5) * BOX; P[i * 3 + 1] = r() * BOXH; P[i * 3 + 2] = (r() - 0.5) * BOX; V[i] = r(); }
    const lit = def.time === 'night' ? 0.8 : 1;
    if (kind === 'rain') {
      const g = own(new T.BufferGeometry()), A = new Float32Array(n * 6);
      g.setAttribute('position', new T.BufferAttribute(A, 3));
      const mesh = new T.LineSegments(g, own(new T.LineBasicMaterial({ color: new T.Color('#d4dde6').multiplyScalar(lit), transparent: true, opacity: 0.5, depthWrite: false })));
      mesh.frustumCulled = false; group.add(mesh); parts = { mesh, g, A, P, V, n, kind };
    } else {
      const g = own(new T.BufferGeometry()), A = new Float32Array(n * 3);
      g.setAttribute('position', new T.BufferAttribute(A, 3));
      const mesh = new T.Points(g, own(new T.PointsMaterial({ color: new T.Color('#ffffff').multiplyScalar(lit), size: 0.16, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false })));
      mesh.frustumCulled = false; group.add(mesh); parts = { mesh, g, A, P, V, n, kind };
    }
  }

  let clock = 0;
  // 毎フレーム: 空をカメラへ、雨雪の箱を見ている所へ。dt 秒（実時間）
  function update(dt, cam, look, wind = null) { // wind = { x, z }（風の速度 m/s。省略 = 従来の傾き）
    dome.position.copy(cam);
    if (!parts) return;
    clock += dt;
    const { P, A, V, n, mesh } = parts;
    const cx = (cam.x + look.x) / 2, cz = (cam.z + look.z) / 2;
    mesh.position.set(cx, 0, cz);
    const fall = kind === 'rain' ? 24 : 1.7, H = BOXH;
    for (let i = 0; i < n; i++) {
      let y = P[i * 3 + 1] - fall * (kind === 'rain' ? 0.85 + 0.3 * V[i] : 0.6 + 0.8 * V[i]) * dt;
      if (y < 0) { y += H; }
      P[i * 3 + 1] = y;
      if (kind === 'rain') {
        const wx = wind ? wind.x : 0, wz = wind ? wind.z : 0; // 風下へ流れる雨: 高いほど風上側にずれる（風 0 は従来と同じ）
        const x = P[i * 3] - (3 + 0.45 * wx) * (y / H), z = P[i * 3 + 2] - 0.45 * wz * (y / H), L = 0.9 + 0.5 * V[i];
        A[i * 6] = x; A[i * 6 + 1] = y; A[i * 6 + 2] = z; A[i * 6 + 3] = x + (0.1 + 0.03 * wx) * L; A[i * 6 + 4] = y + L; A[i * 6 + 5] = z + 0.03 * wz * L;
      } else {
        A[i * 3] = P[i * 3] + Math.sin(clock * 0.9 + V[i] * 40) * 0.7; A[i * 3 + 1] = y; A[i * 3 + 2] = P[i * 3 + 2] + Math.cos(clock * 0.7 + V[i] * 30) * 0.7;
      }
    }
    parts.g.attributes.position.needsUpdate = true;
  }

  // 会場の色づけ（観客席・フェンス・校舎などは tint、ピッチ・外の地面は別。noTint は触らない）。何度呼んでも元の色から計算する
  const tn = W.tn, sm = (a, b) => (b ? a.map((v, i) => v * b[i]) : a), tintC = new T.Color(...sm(S.tint, SE?.tint).map((v) => v * tn)), pitchC = new T.Color(...sm(S.pitch, SE?.pitch).map((v) => v * W.pn)), groundC = new T.Color(...sm(S.ground, SE?.ground).map((v) => v * tn));
  function tintVenue(vg) {
    vg.traverse((o) => {
      if (!o.isMesh || o.userData.noTint) return;
      const k = o.userData.kind, c = k === 'pitch' ? pitchC : k === 'ground' ? groundC : tintC, ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { if (!m.color) continue; if (!m.userData.base) m.userData.base = m.color.clone(); m.color.copy(m.userData.base).multiply(c); }
    });
  }

  return { group, update, tintVenue, dispose() { for (const o of owned) o.dispose?.(); if (scene.fog) scene.fog = null; } };
}
