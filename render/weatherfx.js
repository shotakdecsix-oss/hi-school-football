// 天候の見た目（E3-d。見た目だけ。エンジンの結果・再生・保存には触らない）。雨粒・霧・空・ピッチの暗さは render/sky.js。ここは、
//   ・雨の水しぶき（地面に落ちる雨・球が地面に当たる／転がるとき）と、濡れた芝の照り（水たまり）
//   ・風でなびく旗（コーナーフラッグ）・のぼり・ゴールのネット
// 風 = { 速さ m/s, 向き（吹いていく向き）度 } を setWind で与える（0 度 = +x 向き、90 度 = +z 向き）。風 0 のときは何も動かさない（従来と同じ）。
// 画質（0・1・2）: 0 は水しぶき・照りなし（旗・ネットの揺れだけ）、1 は少なめ、2 は多め。
const TAU = Math.PI * 2;
export const WFX = {
  SPLASH: [0, 36, 90],     // 水しぶきの数（画質別。球の分を含む）
  AMBIENT_R: 26,           // 雨のしぶきを散らす範囲（見ている所のまわり m）
  AMBIENT_RATE: [0, 45, 110], // 1 秒あたり、地面に落ちる雨のしぶきの数
  LIFE: 0.3, BALL_LIFE: 0.38,
  BALL_V0: 1.6,            // 球がこれより速く地面を転がると、しぶきを上げる（m/s）
  GUST: 0.28,              // 風の強弱（ゆっくり強くなったり弱くなったりする割合）
  FLAG_MIN: 0.3,           // これより弱い風では旗を動かさない（従来と同じ姿勢）
  NET_AMP: 0.012,          // ネットのふくらみ（風 1m/s あたり m）。上限 NET_MAX
  NET_MAX: 0.2,
};

export function createWeatherFx(T, scene, { quality = 1, own = (o) => o, HL = 52.5, HW = 34, BALL_R = 0.11, nets = [], getSky = () => null }) {
  const q = Math.max(0, Math.min(2, quality | 0));
  const group = new T.Group(); scene.add(group);
  const wind = { speed: 0, dir: 0, x: 0, z: 0, gust: 1 }; // x・z = いま（強弱を含む）の風の速度ベクトル m/s。sky.js の雨の傾きにも渡す
  let clock = 0;

  // ── 水しぶき: 1 つ = 4 本の短い線（王冠）。数は画質で決める
  const M = WFX.SPLASH[q];
  let spl = null;
  if (M > 0) {
    const g = own(new T.BufferGeometry()), A = new Float32Array(M * 8 * 3);
    g.setAttribute('position', new T.BufferAttribute(A, 3));
    const mesh = new T.LineSegments(g, own(new T.LineBasicMaterial({ color: '#e4edf5', transparent: true, opacity: 0.7, depthWrite: false })));
    mesh.frustumCulled = false; mesh.visible = false; group.add(mesh);
    spl = { mesh, g, A, S: Array.from({ length: M }, () => ({ on: false, x: 0, z: 0, age: 0, life: 0.3, sc: 1, ph: 0 })), next: 0, acc: 0 };
  }
  let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; // 見た目だけ（試合の乱数とは無関係）
  function spawn(x, z, life, sc) { if (!spl) return; const s = spl.S[spl.next]; spl.next = (spl.next + 1) % M; s.on = true; s.x = x; s.z = z; s.age = 0; s.life = life; s.sc = sc; s.ph = rnd() * TAU; }

  // ── 濡れた芝の照り: 水たまりのまだら（うっすら明るい青灰）＋全体の湿り（わずかに濃く）。雨のときだけ出す
  let sheen = null;
  if (q >= 1) {
    const cw = 512, ch = Math.round(cw * HW / HL), cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d'); g.fillStyle = 'rgba(10,28,18,0.10)'; g.fillRect(0, 0, cw, ch); // 湿り
    const blob = (x, y, rx, ry, a) => { const r = g.createRadialGradient(x, y, 0, x, y, 1); g.save(); g.translate(x, y); g.scale(rx, ry); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(170,196,214,${a})`); gr.addColorStop(0.75, `rgba(170,196,214,${a * 0.55})`); gr.addColorStop(1, 'rgba(170,196,214,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); void r; };
    let sd = 77; const r2 = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
    for (let i = 0; i < (q === 2 ? 34 : 20); i++) blob(r2() * cw, r2() * ch, 14 + r2() * 38, 8 + r2() * 20, 0.2 + r2() * 0.22); // 水たまり
    for (const sx of [0.06, 0.94]) for (let i = 0; i < 6; i++) blob(sx * cw + (r2() - 0.5) * 40, ch * (0.3 + 0.4 * r2()), 18 + r2() * 26, 12 + r2() * 20, 0.3); // ゴール前は水がたまりやすい
    const tex = own(new T.CanvasTexture(cv)); tex.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(own(new T.PlaneGeometry(2 * HL, 2 * HW)), own(new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 1, depthWrite: false })));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.016; m.visible = false; m.renderOrder = 1; group.add(m); sheen = m;
  }

  // ── のぼり: ピッチの四隅の外に 1 本ずつ（柱と、風で流れる布）。布は 3×8 に割って、風下へ波打たせる
  const nob = [];
  {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 160; const g = cv.getContext('2d');
    g.fillStyle = '#d4392b'; g.fillRect(0, 0, 64, 160); g.fillStyle = '#f4f0e6'; g.fillRect(8, 12, 48, 5); g.fillRect(8, 143, 48, 5); g.fillRect(26, 28, 12, 104);
    const tex = own(new T.CanvasTexture(cv)); tex.colorSpace = T.SRGBColorSpace;
    const clothM = own(new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide })), poleM = own(new T.MeshBasicMaterial({ color: '#c9c9c9' })), pg = own(new T.CylinderGeometry(0.035, 0.035, 1, 5));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const root = new T.Group(); root.position.set(sx * (HL + 1.8), 0, sz * (HW + 1.8)); group.add(root);
      const pole = new T.Mesh(pg, poleM); pole.scale.set(1, 3.2, 1); pole.position.y = 1.6; root.add(pole);
      const g2 = own(new T.PlaneGeometry(0.7, 2.2, 3, 8)), cloth = new T.Mesh(g2, clothM); cloth.position.set(0.35, 2.95 - 1.1, 0); // 左の縁が柱
      const holder = new T.Group(); holder.position.set(0, 0, 0); holder.add(cloth); root.add(holder);
      nob.push({ root, holder, cloth, pos: g2.attributes.position, base: Float32Array.from(g2.attributes.position.array), ph: rnd() * TAU });
    }
  }

  const flags = []; // 旗（view3d.js の corner flag）: { m, sx, ph }
  function addFlag(m, sx) { m.rotation.order = 'YXZ'; flags.push({ m, sx, ph: rnd() * TAU }); }
  function setWind(speed, dirDeg = 0) { wind.speed = Math.max(0, +speed || 0); wind.dir = (+dirDeg || 0) * Math.PI / 180; }

  let ballPrev = null;
  // dt = 実時間（秒）。cam・look = カメラと見ている所。ball = { x, y, z }（描画の球の中心。エンジンと同じ基準の高さ y）
  function update(dt, cam, look, ball) {
    clock += dt;
    const sky = getSky(), raining = !!sky && sky.weather === 'rain', nightK = sky ? (sky.time === 'night' ? 0.4 : sky.time === 'dusk' ? 0.8 : 1) : 1;
    // 風（強弱をつける）
    wind.gust = 1 + WFX.GUST * (0.6 * Math.sin(clock * 0.7) + 0.4 * Math.sin(clock * 1.9 + 1.3));
    const sp = wind.speed * wind.gust, wx = Math.cos(wind.dir), wz = Math.sin(wind.dir);
    wind.x = wx * sp; wind.z = wz * sp;
    // 旗（コーナーフラッグ）: 風下へ向けて、風の強さで小刻みに揺らす。吹いていないときは触らない
    for (const f of flags) {
      if (sp < WFX.FLAG_MIN) { if (f.on) { f.m.rotation.y = 0; f.on = false; } continue; }
      const phi = Math.atan2(f.sx * wz, -f.sx * wx), fl = Math.min(1, sp / 8) * 0.35 * Math.sin(clock * (6 + sp * 0.5) + f.ph);
      f.m.rotation.y = phi + fl; f.on = true;
    }
    // のぼり: 布を風下へ向け、波打たせる（風が弱いと垂れる）
    const k = Math.min(1, sp / 10);
    for (const n of nob) {
      n.root.visible = wind.speed > 0.05; if (!n.root.visible) continue; // 風が設定されていなければ出さない（従来と同じ見え方）
      n.holder.rotation.y = Math.atan2(-wz, wx);
      const a = n.pos.array, B = n.base;
      for (let i = 0; i < a.length; i += 3) {
        const u = B[i] / 0.7 + 0.5, h = (1.1 - B[i + 1]) / 2.2; // u: 0 柱側 → 1 先端、h: 0 上 → 1 下
        a[i] = B[i]; a[i + 1] = B[i + 1];
        a[i + 2] = Math.sin(clock * (5 + sp * 0.4) - u * 6 + n.ph + h * 2) * 0.22 * u * k + (1 - k) * 0.05 * Math.sin(clock * 1.3 + n.ph) * h; // 風があるほど波が大きく、ないと垂れて揺れるだけ
      }
      n.pos.needsUpdate = true;
    }
    // ゴールのネット: ふくらみ・波。ゴールの波（view3d.js の stepNets）が動いている間（n.dirty）は触らない
    const amp = Math.min(WFX.NET_MAX, WFX.NET_AMP * sp);
    for (const n of nets) {
      if (n.dirty) { n.wfx = false; continue; }
      if (amp < 0.004) { if (n.wfx) { const a = n.pos.array, B = n.base; for (let i = 2; i < a.length; i += 3) a[i] = B[i]; n.pos.needsUpdate = true; n.wfx = false; } continue; }
      const a = n.pos.array, B = n.base, W = n.wp;
      for (let i = 0; i < a.length; i += 3) a[i + 2] = B[i + 2] + amp * (0.7 * Math.sin(clock * 1.8 + 0.9 * (W[i] + W[i + 2]) + 1.2 * W[i + 1]) + 0.3 * Math.sin(clock * 3.1 + 2.1 * W[i + 1]));
      n.pos.needsUpdate = true; n.wfx = true;
    }
    // 濡れた芝の照り
    if (sheen) { sheen.visible = raining; if (raining) sheen.material.opacity = 0.9 * nightK; }
    // 水しぶき
    if (spl) {
      spl.mesh.visible = raining;
      if (raining) {
        const cx = look ? look.x : 0, cz = look ? look.z : 0;
        spl.acc += dt * WFX.AMBIENT_RATE[q]; // 地面に落ちる雨
        while (spl.acc >= 1) { spl.acc -= 1; const r = WFX.AMBIENT_R * Math.sqrt(rnd()), a = rnd() * TAU; spawn(cx + r * Math.cos(a), cz + r * Math.sin(a), WFX.LIFE, 0.6 + 0.5 * rnd()); }
        if (ball && ballPrev && dt > 0) { // 球: 地面に落ちたとき・地面を転がるとき
          const onG = ball.y - BALL_R < 0.12, wasAir = ballPrev.y - BALL_R > 0.35, v = Math.hypot(ball.x - ballPrev.x, ball.z - ballPrev.z) / dt;
          if (onG && wasAir) for (let i = 0; i < 6; i++) spawn(ball.x + (rnd() - 0.5) * 0.4, ball.z + (rnd() - 0.5) * 0.4, WFX.BALL_LIFE, 1.1 + 0.8 * rnd());
          else if (onG && v > WFX.BALL_V0 && v < 60) { spl.bacc = (spl.bacc || 0) + dt * Math.min(30, 4 + v * 1.4); while (spl.bacc >= 1) { spl.bacc -= 1; spawn(ball.x + (rnd() - 0.5) * 0.25, ball.z + (rnd() - 0.5) * 0.25, WFX.BALL_LIFE, 0.9 + 0.6 * rnd()); } }
        }
        const A = spl.A; let o = 0;
        for (const s of spl.S) {
          if (s.on) { s.age += dt; if (s.age >= s.life) s.on = false; }
          if (!s.on) { for (let j = 0; j < 24; j++) A[o++] = 0; continue; }
          const t = s.age / s.life, rr = (0.04 + 0.3 * t) * s.sc, hh = (0.28 * Math.sin(Math.PI * Math.min(1, t * 1.15))) * s.sc, hl = hh * 0.6;
          for (let j = 0; j < 4; j++) { // 4 本: 中心から外へ・上へ
            const a = s.ph + j * TAU / 4, ca = Math.cos(a), sa = Math.sin(a);
            A[o++] = s.x + ca * rr * 0.6; A[o++] = 0.02 + hh * 0.2; A[o++] = s.z + sa * rr * 0.6;
            A[o++] = s.x + ca * rr; A[o++] = 0.02 + hh; A[o++] = s.z + sa * rr + hl * 0;
          }
        }
        spl.g.attributes.position.needsUpdate = true;
      } else for (const s of spl.S) s.on = false;
      if (ball) ballPrev = { x: ball.x, y: ball.y, z: ball.z };
    }
  }
  return { update, addFlag, setWind, wind, group, getWind: () => ({ speed: wind.speed, dir: wind.dir * 180 / Math.PI }) };
}
