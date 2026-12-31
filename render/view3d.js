// 試合の3D描画（three.js）。エンジンの内部は見ず、engine/match.js の frame() が返す形（xy・ball・face・own）だけを受け取る。
// 見た目の設定は theme3d.js。エンジンの状態は読むだけで書き換えない（試合の結果に影響しない）。
// 座標: エンジンの (x, y, z高さ) → three の (x, z, y)。体の前は +x 方向（向き h は (cos h, sin h) が (x, z)）。
import * as T from './vendor/three.min.js';
import { pkRoles, pkHeading, lastPkKicks } from './pkview.js';
import { HL, HW, GOAL_HW, GOAL_H, PA_D, PA_HW, GA_D, GA_HW, PEN_X, CIRCLE_R, DT, EV, SP, BALL_R } from '../engine/consts.js';
import { attackSign, screenAngle } from './attackdir.js';
import { THEME, QUALITY, CAMERAS } from './theme3d.js';
import { buildVenue, normVenue } from './venue.js';
import { buildSky, normSky } from './sky.js';
import { makeNameTags } from './nametags.js';
import { createHeroMark } from './heromark.js';
import { makeBubbles } from './bubbles.js';
import { makeSweat } from './sweat.js';
import {downAt,updateDownPose} from './downPose.js';
import { createCelebration, CEL_S, CEL_DELAY } from './celebrate.js';
import { lowestY, groundFigure, bendAtHips } from './ground.js';
import { predictShot, planDive, diveVals, armDistanceSq } from './gkdive.js';
import { motionClock, strideLength, appendFrames, advancePose } from './motion.js';
import { createFootwork } from './footwork.js';
import { CLOSE, shotFrame, rearShot, sideShot, clearSide } from './closeup.js';
import { createMocap, MC, CLIP_SEC } from './mocap.js'; // モーションキャプチャ素材（出典は mocap.js。走りは CMU mocap.cs.cmu.edu）
import { createBallView, BV } from './ballview.js';
import { createWeatherFx } from './weatherfx.js'; // 雨のしぶき・濡れた芝・風でなびく旗／のぼり／ネット（見た目だけ。E3-d）
import { createExtremeTrail } from './extremefx.js'; // エクストリーム発動中の虹色の尾
import { createBallSpin } from './ballspin.js'; // 球の回転・曲がる軌道の尾（見た目だけ。E3-c）
import { AP, airTouch, planAir, airVals } from './airplay.js';
import { createRestartView } from './restartview.js';
import { HEAD_K, DIM, loft, bake, torsoGeo, pelvisGeo, thighGeo, shankGeo, bootGeo, armUpGeo, armLowGeo, headGeo, hairParts, headBits, faceTex, setExpression, numberTex, emblemTex, lookOf } from './looks.js';

const MG = 4; // ピッチの外の余白（m）
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => a - TAU * Math.round(a / TAU);
const lerp = (a, b, u) => a + (b - a) * u;

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

// 観客席（斜面）。地面の2点 p0,p1 から out 方向へ run m 進みながら rise m 上がる
export function createView3D(canvas, opt = {}) {
  const q = QUALITY[clamp(opt.quality | 0, 0, QUALITY.length - 1)];
  const renderer = new T.WebGLRenderer({ canvas, antialias: q.aa });
  const maxPixelRatio = Math.min(window.devicePixelRatio || 1, q.pr);
  renderer.setPixelRatio(maxPixelRatio);
  const scene = new T.Scene();
  scene.background = new T.Color(THEME.bg);
  const cam = new T.PerspectiveCamera(40, 1.6, 0.15, 500);
  const L = THEME.light;
  const hemi = new T.HemisphereLight(L.sky, L.ground, L.hemi);
  scene.add(hemi);
  const sun = new T.DirectionalLight(L.sun, L.sunI);
  sun.position.set(...L.sunPos);
  scene.add(sun);
  // ナイターの投光器を対角の二方向から近似する。空や観客席の色は変えない。
  const stadiumLights = [[-45, 65, -34], [45, 65, 34]].map((pos) => {
    const light = new T.DirectionalLight('#e4edff', 0);
    light.position.set(...pos); light.visible = false; scene.add(light);
    return light;
  });

  const owned = []; // 後で破棄するもの
  const own = (o) => (owned.push(o), o);

  // 会場（路面・観客席・まわりの設備。設備レベルに応じて replace 可能。render/venue.js）
  let venue = null, venueKits = opt.kits;
  const setVenue = (v) => {
    if (venue) { scene.remove(venue.group); venue.dispose(); }
    venue = buildVenue(T, normVenue(v), q, renderer, THEME);
    venue.setBenchKits(venueKits);
    scene.add(venue.group);
    if (sky) { sky.tintVenue(venue.group); venue.setSky(skyDef); }
  };
  // 時間帯・天候（render/sky.js。会場・画質とは独立）
  let sky = null, skyDef;
  const setSky = (d) => {
    const next = normSky(d);
    if (skyDef?.time === next.time && skyDef.weather === next.weather && skyDef.season === next.season) return;
    if (sky) { scene.remove(sky.group); sky.dispose(); }
    sky = buildSky(T, next, { scene, hemi, sun, stadiumLights, q, THEME });
    skyDef = next;
    scene.add(sky.group);
    if (venue) { sky.tintVenue(venue.group); venue.setSky(next); }
  };
  setVenue(opt.venue);
  setSky(opt.sky);

  // ゴール・コーナーフラッグ
  const postM = own(new T.MeshLambertMaterial({ color: THEME.post }));
  // ネット: 格子 NET_CELL（0.2m）の糸を、細かく分割した面に張る。ゴールが決まると揺れる（nets[].shake）。
  // 追10（SHO「ネットがほとんど見えない」）: 以前は 0.12m の細い糸（2/32px）で、遠くでは縮小されて芝に溶けていた。糸を太く・格子を粗く・面にうっすら白を足して、緑の芝の上でも網に見えるようにした。
  const NET_CELL = 0.2;
  const netTex = own(canvasTex(32, 32, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 2); g.lineTo(w, 2); g.moveTo(2, 0); g.lineTo(2, h); g.stroke(); }, true));
  const netM = own(new T.MeshBasicMaterial({ map: netTex, transparent: true, opacity: 0.88, side: T.DoubleSide, depthWrite: false, alphaTest: 0.02 }));
  const pg = own(new T.CylinderGeometry(0.06, 0.06, 1, 6));
  const bar = (x, y, z, len, rx) => { const m = new T.Mesh(pg, postM); m.position.set(x, y, z); m.scale.set(1, len, 1); m.rotation.x = rx; scene.add(m); };
  const nets = []; // {e: ゴールの側(-1/1), mesh, base: 元の頂点, pos}
  const net = (e, w, h, x, y, z, rx, ry) => { // ネット（1面）。格子 NET_CELL。揺らすために 0.4m ごとに頂点を持つ
    const g = own(new T.PlaneGeometry(w, h, Math.max(2, Math.round(w / 0.4)), Math.max(2, Math.round(h / 0.4)))), m = new T.Mesh(g, netM), uv = g.attributes.uv.array;
    for (let i = 0; i < uv.length; i++) uv[i] *= (i % 2 ? h : w) / NET_CELL;
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); scene.add(m);
    m.updateMatrixWorld(true);
    const wp = new Float32Array(g.attributes.position.array.length), tv = new T.Vector3(); // 各頂点のワールド座標（当たった点からの波に使う）
    for (let i = 0; i < wp.length; i += 3) { tv.set(g.attributes.position.array[i], g.attributes.position.array[i + 1], g.attributes.position.array[i + 2]).applyMatrix4(m.matrixWorld); wp[i] = tv.x; wp[i + 1] = tv.y; wp[i + 2] = tv.z; }
    nets.push({ e, mesh: m, base: Float32Array.from(g.attributes.position.array), pos: g.attributes.position, w, h, wp });
  };
  const GD = 2; // ネットの奥行
  for (const e of [-1, 1]) {
    const x = e * HL;
    bar(x, GOAL_H / 2, -GOAL_HW, GOAL_H, 0); bar(x, GOAL_H / 2, GOAL_HW, GOAL_H, 0); // ポスト
    bar(x, GOAL_H, 0, 2 * GOAL_HW, Math.PI / 2); // クロスバー
    net(e, 2 * GOAL_HW, GOAL_H, x + e * GD, GOAL_H / 2, 0, 0, Math.PI / 2); // 背面
    net(e, GD, GOAL_H, x + e * GD / 2, GOAL_H / 2, -GOAL_HW, 0, 0); net(e, GD, GOAL_H, x + e * GD / 2, GOAL_H / 2, GOAL_HW, 0, 0); // 側面
    net(e, GD, 2 * GOAL_HW, x + e * GD / 2, GOAL_H, 0, -Math.PI / 2, 0); // 屋根
  }
  // ゴールのネット（追: SHO「ボールがライン上で止まるのが違和感。ネットに当たって揺らして」。見た目だけ）。
  // ボールがネットに当たった点（ripples）から波が広がる。ネットの面は法線方向（ふくらむ向き）に動く。減衰しながら 2.5 秒ほどで収まる。
  let gnetOpt = null; const GNET_MODE = () => gnetOpt === null ? (q.joints === 0 ? 1 : 2) : gnetOpt; // 0 オフ（ネットが揺れるだけ）・1 簡易（ネットに当たって止まる）・2 全部（跳ね返って落ちる）。画質「低」は簡易
  const ripples = []; // {e: ゴールの側, t, x, y, z: 当たった点（ワールド）, A: 振れ幅(m)}
  const RIP_C = 7, RIP_W = 15, RIP_D = 1.7, RIP_L = 0.28, RIP_T = 2.6; // 波の速さ(m/s)・角速度・時間の減衰・距離の減衰・寿命
  const addRipple = (e, x, y, z, A) => { ripples.push({ e, t: 0, x, y, z, A }); if (ripples.length > 4) ripples.shift(); };
  function stepNets(dt) {
    for (const r of ripples) r.t += dt;
    while (ripples.length && ripples[0].t > RIP_T) ripples.shift();
    for (const n of nets) {
      const act = ripples.some((r) => r.e === n.e);
      if (!act && !n.dirty) continue;
      const a = n.pos.array, B = n.base, W = n.wp; n.dirty = act;
      for (let i = 0; i < a.length; i += 3) {
        let dz = 0;
        for (const r of ripples) {
          if (r.e !== n.e) continue;
          const d = Math.hypot(W[i] - r.x, W[i + 1] - r.y, W[i + 2] - r.z), tw = r.t - d / RIP_C;
          if (tw > 0) dz += r.A * Math.exp(-r.t * RIP_D) * Math.exp(-d * RIP_L) * Math.sin(tw * RIP_W);
        }
        a[i + 2] = B[i + 2] + dz;
      }
      n.pos.needsUpdate = true;
    }
  }
  // ゴールしたボール: エンジンのボールはゴールのあとラインの上で止まる（座標・再開位置は変えない）。見た目だけ、ネットの中へ入れ、
  // 奥のネットに当たって跳ね返り、落ちて転がって止まる。当たった点から波が広がる。
  const GBALL_END = 7; // 秒。それより前でも再開の置き直しで終わる
  function startGoalBall(e, x, z, h, v) {
    const m = GNET_MODE();
    const sp = Math.hypot(v[0], v[1]);
    if (m === 0) { addRipple(e, e * (HL + GD), 1, 0, 0.32); return; } // オフ: ネットが揺れるだけ（従来）
    const dir = sp > 1 ? v : [e * 6, 0, 0, 0];
    st.gb = { e, x, z, h: Math.max(0, h), vx: Math.abs(dir[0]) < 1 ? e * 3 : dir[0], vz: dir[1], vh: dir[2] || 0, age: 0, mode: m, hit: 0 };
    if (st.gb.vx * e < 1) st.gb.vx = e * Math.max(2, Math.abs(st.gb.vx));
  }
  function stepGoalBall(dt, ex) {
    const g = st.gb; if (!g) return;
    g.age += dt;
    // 再開の置き直し（球がゴールラインから 8m より離れる。キックオフ・次のPK）で終わる。描いている球はエンジンの球より遅れることがあるので、始点との差では判定しない（入れた直後に打ち消され、ライン上で止まって見えた）
    if (g.age > GBALL_END || (g.age > 0.25 && HL - ex * g.e > 8)) { st.gb = null; return; }
    const e = g.e, xb = e * (HL + GD), n = Math.max(1, Math.ceil(dt / (1 / 60)));
    for (let k = 0; k < n; k++) {
      const h = dt / n;
      g.vh -= 9.8 * h; g.x += g.vx * h; g.z += g.vz * h; g.h += g.vh * h;
      if (g.h < 0) { g.h = 0; if (g.vh < -0.9) { g.vh = -g.vh * 0.42; } else g.vh = 0; g.vx *= 0.8; g.vz *= 0.8; }
      if (g.h === 0 && g.vh === 0) { const f = Math.exp(-2.2 * h); g.vx *= f; g.vz *= f; } // 転がって止まる
      if ((g.x - xb) * e > 0) { g.x = xb; const sp = Math.abs(g.vx); if (sp > 0.8) { addRipple(e, xb, g.h + BR, g.z, clamp(0.1 + 0.03 * sp, 0.14, 0.55)); g.hit++; } g.vx = -g.vx * (g.mode === 2 ? 0.16 : 0); g.vz *= 0.6; if (g.mode === 1) { g.vh = 0; } }
      if (Math.abs(g.z) > GOAL_HW - BR) { const sg = g.z > 0 ? 1 : -1; g.z = sg * (GOAL_HW - BR); if (Math.abs(g.vz) > 0.8) addRipple(e, g.x, g.h + BR, g.z, clamp(0.08 + 0.02 * Math.abs(g.vz), 0.1, 0.3)); g.vz = -g.vz * 0.2; }
      if (g.h > GOAL_H - BR) { g.h = GOAL_H - BR; if (g.vh > 0.8) addRipple(e, g.x, GOAL_H, g.z, clamp(0.08 + 0.02 * g.vh, 0.1, 0.3)); g.vh = -g.vh * 0.2; }
      if ((g.x - e * HL) * e < 0.1) { g.x = e * HL + e * 0.1; if (g.vx * e < 0) g.vx = 0; } // ゴールの外へ戻らない
    }
  }
  const wfx = createWeatherFx(T, scene, { quality: q.joints | 0, own, HL, HW, BALL_R, nets, getSky: () => skyDef }); // 天気・風の見た目（風 0・晴れは何も変えない）
  const flagM = own(new T.MeshBasicMaterial({ color: '#ffd23a' }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pole = new T.Mesh(own(new T.CylinderGeometry(0.03, 0.03, 1.5, 5)), postM); pole.position.set(sx * HL, 0.75, sz * HW);
    const flag = new T.Mesh(own(new T.ConeGeometry(0.2, 0.4, 3)), flagM); flag.position.set(sx * HL - sx * 0.2, 1.35, sz * HW); flag.rotation.z = sx * Math.PI / 2;
    scene.add(pole, flag); wfx.addFlag(flag, sx);
  }

  // 自校の攻める向き（見た目だけ）: 攻めるゴールの上の帯と下向きの矢印・両タッチラインの外の矢印。+x 向きに作り、－側は水平に半回転する
  const atk = new T.Group(), atkM = own(new T.MeshBasicMaterial({ color: '#e8453c', side: T.DoubleSide })), atkW = own(new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide }));
  const atkState = { on: true, ex: 0 };
  {
    const chevron = (k) => { const P = [[-2.6, -1.1], [0.2, -1.1], [2.6, 0], [0.2, 1.1], [-2.6, 1.1], [-0.4, 0]], v = [];
      for (const [a, b, c] of [[0, 5, 1], [1, 5, 2], [2, 5, 3], [3, 5, 4]]) for (const [x, z] of [P[a], P[b], P[c]]) v.push(x * k, 0, z * k);
      const g = own(new T.BufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); return g; };
    const edge = chevron(1.8), face = chevron(1.5);
    for (const z of [-HW - 2.2, HW + 2.2]) for (const x of [-26, 0, 26]) { const a = new T.Mesh(edge, atkW), b = new T.Mesh(face, atkM); a.position.set(x, 0.03, z); b.position.set(x, 0.05, z); atk.add(a, b); }
    const band = new T.Mesh(own(new T.BoxGeometry(0.25, 0.45, 2 * GOAL_HW + 0.3)), atkM); band.position.set(HL, GOAL_H + 0.38, 0);
    const tipW = new T.Mesh(own(new T.ConeGeometry(0.62, 1.1, 4)), atkW), tip = new T.Mesh(own(new T.ConeGeometry(0.46, 0.88, 4)), atkM);
    tipW.material = own(new T.MeshBasicMaterial({ color: '#ffffff', side: T.BackSide })); // 白は裏面だけ描いて、色の円錐の縁取りにする
    tipW.position.set(HL, GOAL_H + 1.8, 0); tip.position.copy(tipW.position); tipW.rotation.x = tip.rotation.x = Math.PI;
    atk.add(band, tipW, tip); atk.visible = false; scene.add(atk);
  }
  const showAttack = (half) => { if (half != null) atkState.ex = attackSign(half); atk.visible = atkState.on && atkState.ex !== 0; atk.rotation.y = atkState.ex < 0 ? Math.PI : 0; };

  // 選手
  const bodyM = own(new T.MeshLambertMaterial({ vertexColors: true }));
  const blobG = own(new T.CircleGeometry(0.6, 12)), blobM = own(new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
  const JT = q.joints | 0; // 0=関節なし 1=膝 2=膝と肘
  const SEG = JT >= 2 ? 14 : JT === 1 ? 10 : 8;
  const defSeed = (i) => (Math.imul(i + 1, 0x9e3779b1) ^ 0x5bd1e995) >>> 0;
  const kitAt = (kits, i) => {
    const k = kits?.[i < 11 ? 0 : 1];
    return i % 11 === 0 ? k?.gk || k || THEME.gk[i < 11 ? 0 : 1] : k || THEME.kit[i < 11 ? 0 : 1];
  };
  let lineups = opt.lineups ?? [], activeLineup = lineupAt(opt.tick ?? 0);
  function lineupAt(tick) {
    for (let i = lineups.length - 1; i >= 0; i--) if (lineups[i].tick <= tick) return lineups[i];
    return lineups[0];
  }
  function setFigureLook(p, d) {
    if (!d) return false;
    p.cw = ((Number.isFinite(d.str) ? d.str : 10) + (Number.isFinite(d.bal) ? d.bal : 10)) / 2; // 当たりの強さ（STR・BAL の平均。無ければ 10＝従来の動き）
    const seed = d.seed >>> 0, h = d.h || 175, w = d.w || 0, no = d.no | 0;
    const old = p.appearance, sameBase = old && old.seed === seed && old.h === h && old.w === w && old.no === no;
    if (sameBase && d.faceParts == null && !old.customFace) return false;
    const look = lookOf(seed, h, w, no, d.faceParts);
    p.appearance = { seed, h, w, no, customFace: d.faceParts != null };
    if (sameBase && old.customFace === p.appearance.customFace &&
        Object.keys({ ...p.look.f, ...look.f }).every((key) => p.look.f[key] === look.f[key])) return false;
    dress(p, look);
    return true;
  }
  function setLooks(list) {
    if (Array.isArray(list)) for (let i = 0; i < 22; i++) setFigureLook(pl[i], list[i]);
  }
  const mkFigure = (kit, ph) => { // 人形1体（選手・審判共通）。関節の Group だけ作り、形（Mesh）は dress が付ける
    const root = new T.Group(), body = new T.Group(), mk = (parent, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    root.add(body);
    const pelvis = mk(body, 0, DIM.hip, 0), chest = mk(body, 0, DIM.hip + DIM.waist, 0), head = mk(chest, 0, DIM.neck, 0); // 画質「中」以上は頭が別で、首を振れる
    const legL = mk(pelvis, 0, 0, -DIM.hipZ), legR = mk(pelvis, 0, 0, DIM.hipZ);
    const kneeL = mk(legL, 0, -DIM.thigh, 0), kneeR = mk(legR, 0, -DIM.thigh, 0), footL = mk(kneeL, 0, -DIM.shank, 0), footR = mk(kneeR, 0, -DIM.shank, 0);
    const armL = mk(chest, 0, DIM.shoulder, -DIM.shZ), armR = mk(chest, 0, DIM.shoulder, DIM.shZ), elbL = mk(armL, 0, -DIM.upArm, 0), elbR = mk(armR, 0, -DIM.upArm, 0);
    const blob = new T.Mesh(blobG, blobM); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03;
    root.add(blob);
    scene.add(root);
    return { root, body, pelvis, chest, head, legL, legR, armL, armR, kneeL, kneeR, elbL, elbR, footL, footR, kit, meshes: [], faceT: null, ph, ph0: ph * 2.1, sv: 0, ac: 0, lean: 0, h: 0, om: 0, hy: 0, kick: 0, kickS: 1, kickR: 1, loft: 0, touch: 0, touchR: 1, pose: null, x: 0, z: 0, hSet: false };
  };
  // 形を付ける（顔の種・身長・体重・背番号から）。もう一度呼べば付け替える
  function dress(p, L) {
    for (const m of p.meshes) { m.parent.remove(m); m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); if (m.material !== bodyM) m.material.dispose(); }
    p.meshes.length = 0;
    p.faceT = null;
    const add = (parent, geo, mat = bodyM) => { const m = new T.Mesh(geo, mat); parent.add(m); p.meshes.push(m); return m; };
    const kit = p.kit, W = L.W, hairP = hairParts(L.f.hair, L.band, L.hair, L.skin), bits = headBits(L.skin, L.earBig);
    p.look = L; p.body.scale.set(L.sx, L.sy, L.sx);
    // 脚
    for (const [leg, knee, foot] of [[p.legL, p.kneeL, p.footL], [p.legR, p.kneeR, p.footR]]) {
      if (JT >= 1) { add(leg, thighGeo(kit, L.skin, W, SEG)); add(knee, shankGeo(kit, L.skin, W, SEG)); add(foot, bootGeo(L.boot, SEG)); }
      else add(leg, bake([[thighGeo(kit, L.skin, W, SEG), null], [shankGeo(kit, L.skin, W, SEG), null, 0, -DIM.thigh, 0], [bootGeo(L.boot, SEG), null, 0, -DIM.thigh - DIM.shank, 0]]));
    }
    // 腕
    for (const [arm, elb] of [[p.armL, p.elbL], [p.armR, p.elbR]]) {
      if (JT >= 2) { add(arm, armUpGeo(kit, L.skin, W, SEG)); add(elb, armLowGeo(L.skin, W, SEG)); }
      else add(arm, bake([[armUpGeo(kit, L.skin, W, SEG), null], [armLowGeo(L.skin, W, SEG), null, 0, -DIM.upArm, 0]]));
    }
    add(p.pelvis, pelvisGeo(kit, W, SEG));
    const needsFaceTexture = L.f.beard || L.f.brow >= 4 || L.f.tone >= 10 || L.f.hair === 15;
    if (JT >= 1 || needsFaceTexture || p.appearance?.customFace) { // 低画質でも指定顔の目・眉・口などを見せる
      add(p.chest, torsoGeo(kit, L.skin, W, SEG));
      p.faceT = faceTex(L.seed, JT >= 2 ? 128 : 96, 0, L.f); p.smile = 0;
      p.head.scale.setScalar(HEAD_K);
      add(p.head, headGeo(SEG, needsFaceTexture), new T.MeshLambertMaterial({ map: p.faceT }));
      add(p.head, bake([...hairP, ...bits]));
      if (JT >= 1 && p.emblem) { // 左胸の校章（自校だけ）
        const m = add(p.chest, new T.PlaneGeometry(0.085, 0.085), new T.MeshBasicMaterial({ map: emblemTex(p.emblem), transparent: true, alphaTest: 0.2 }));
        m.position.set(0.128 * W.t, 0.36, -0.085 * W.t); m.rotation.y = Math.PI / 2 + 0.3;
      }
      if (JT >= 1 && L.no) {
        const m = add(p.chest, new T.PlaneGeometry(0.32, 0.32), new T.MeshBasicMaterial({ map: numberTex(L.no, kit.shirt, kit.sub), transparent: true, alphaTest: 0.2 }));
        m.position.set(-0.135 * W.t, 0.31, 0); m.rotation.y = -Math.PI / 2;
      }
    } else { // 低画質: 胴と頭を1つにまとめる（頭は首を振れない）
      const ny = DIM.neck, eye = (z) => [new T.BoxGeometry(0.01, 0.014, 0.022), '#1c1c1c', 0.103, DIM.headY + 0.012, z];
      add(p.chest, bake([[torsoGeo(kit, L.skin, W, SEG), null], [bake([[headGeo(SEG), L.skin], ...[...hairP, ...bits], eye(-0.036), eye(0.036)].map((a) => { a[0].scale(HEAD_K, HEAD_K, HEAD_K); a[2] = (a[2] || 0) * HEAD_K; a[3] = (a[3] || 0) * HEAD_K; a[4] = (a[4] || 0) * HEAD_K; return a; })), null, 0, ny, 0]]));
    }
    return p;
  }
  const pl = [];
  const feet = createFootwork(), animation = motionClock();
  const bview = createBallView({ HL, HW, BALL_R }); // 球の描画位置（見た目だけ。render/ballview.js）
  const rview = createRestartView(); // 再開（スロー・CK・FK・ゴールキック）の見せ方: 球を再開位置へ置く・助走・スローインの構えと投げ（見た目だけ。render/restartview.js）
  for (let i = 0; i < 22; i++) {
    const k = i < 11 ? 0 : 1, kit = kitAt(opt.kits, i);
    const f = mkFigure(kit, i * 1.3);
    f.h = k ? Math.PI : 0;
    pl.push(f);
  }
  setLooks(pl.map((_, i) => activeLineup?.looks[i] ?? { seed: defSeed(i), h: 160 + defSeed(i) % 27, no: i % 11 + 1 }));
  // 審判（エンジンにはいない。見た目だけ。ボールの少し後ろを追い、ファウル・カードの場所へ寄る）
  const ref = mkFigure(THEME.referee, 0);
  dress(ref, lookOf(defSeed(99), 178, 0, 0));
  ref.px = 0; ref.pz = 8; ref.card = 0; ref.sig = 0; ref.tx = 0; ref.tz = 8; ref.hold = 0;
  const cardM = own(new T.MeshBasicMaterial({ color: '#ffd60a', side: T.DoubleSide }));
  const cardMesh = new T.Mesh(own(new T.BoxGeometry(0.02, 0.3, 0.2)), cardM);
  cardMesh.position.set(0, -0.55, 0); cardMesh.visible = false; ref.armR.add(cardMesh);
  const ring = (c, r0, r1) => { const m = new T.Mesh(own(new T.RingGeometry(r0, r1, 24)), own(new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }))); m.rotation.x = -Math.PI / 2; m.position.y = 0.05; m.visible = false; scene.add(m); return m; };
  const markR = ring(THEME.mark, 0.72, 0.9), pickR = ring(THEME.pick, 0.95, 1.15);
  const heroMark = createHeroMark(T, scene); // 目印を付ける1人（setHero。サクセスの主人公）

  // ボール
  const BR = 0.11 * THEME.ballScale;
  const mocap = JT >= 1 && opt.mocap !== false ? createMocap({ BR, BALL_R }) : null; // 低画質（膝が無い）は従来のまま。opt.mocap: false は比較用
  const ballTex = own(canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = THEME.ball; g.fillRect(0, 0, w, h); g.fillStyle = THEME.ballSpot;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { g.beginPath(); g.arc((i + (j % 2) * 0.5) * w / 6 + 10, (j + 0.5) * h / 3, 8, 0, TAU); g.fill(); }
  }));
  const ball = new T.Mesh(own(new T.SphereGeometry(BR, 12, 8)), own(new T.MeshLambertMaterial({ map: ballTex })));
  scene.add(ball);
  const ballBlob = new T.Mesh(blobG, blobM); ballBlob.rotation.x = -Math.PI / 2; ballBlob.position.y = 0.035; ballBlob.scale.setScalar(0.35);
  scene.add(ballBlob);
  const bsp = createBallSpin(T, scene, { ball, BR, quality: JT, own }); // 回転して見える・曲がるキックの尾（画質 低は尾なし）
  const xfx = createExtremeTrail(T, scene, { camera: cam, quality: JT, own });

  const nmt = makeNameTags(T, scene, cam); // 選手名（render/nametags.js）
  if (opt.kits) nmt.setColors(pl.map((_, i) => opt.kits[i < 11 ? 0 : 1]?.shirt));
  if (activeLineup) nmt.setNames(activeLineup.names);
  function showLineup(tick) {
    const lineup = lineupAt(tick);
    if (!lineup || lineup === activeLineup) return;
    activeLineup = lineup;
    for (let i = 0; i < 22; i++) {
      const p = pl[i];
      if (!setFigureLook(p, lineup.looks[i])) continue;
      feet.reset(p); mocap?.reset(p);
      p.pose = null; p.kick = 0; p.touch = 0; p.downMotion = null;
      p.hSet = false;
    }
    nmt.setNames(lineup.names);
  }
  const swt = makeSweat(T, scene); // 汗（体力の消耗。render/sweat.js）
  const hv = new T.Vector3();
  const bub = makeBubbles(T, scene, cam); // 選手の吹き出し（演出キュー。render/bubbles.js）
  // ---- カメラ・操作 ----
  const st = {
    cam: opt.camera || 'tv', sel: -1, focus: 0, // sel=選んだ選手（-1=ボールを持つ選手に付く）・focus=いま目線の選手
    Ts: { x: 0, z: 0 }, end: 1, uYaw: 0, uPitch: 0, uZoom: 1, snap: true,
    P: new T.Vector3(), Lk: new T.Vector3(), fov: 40,
    bv: [0, 0], lastTeam: -1, lastT: -1, lastBV: [0, 0], lastOwn: -1, evq: [], evN: 0, log: [], thr: null, auto: null, curT: 0, rec: [], recT: -1, buf: [], dispT: -1, lastTn: -1, stall: 0, rp: null, rpWait: 0, lastGoal: -1, w: 0, h: 0, lost: false,
    closeup: opt.closeup !== false, cl: null, clCool: 0, clT: -1, rate: 1, // 寄りの演出（render/closeup.js）
  };
  const GUARD_X = 0.8, GUARD_Y = 0.72, gB = new T.Vector3(), gL = new T.Vector3(); // 画面の端から 20%・28% の内側にボールを収める
  // B118: 視線が遮られるか。カメラ c から 見る点・ボール（ピッチ内に寄せる）・手前のピッチの縁までの線上を刻み、どこかで遮る物（venue.occH）+ 余白より低ければ true
  const cq = [0, 0, 0], OCC_PAD = 1.2, OCC_N = 20;
  const rayBlocked = (c, tx, ty, tz) => {
    for (let k = 0; k < OCC_N; k++) { const t = k / OCC_N, x = c[0] + (tx - c[0]) * t, z = c[2] + (tz - c[2]) * t; const h = venue.occH(x, z); if (h > 0 && c[1] + (ty - c[1]) * t < h + OCC_PAD) return true; }
    return false;
  };
  const nearEdge = (c, lx, lz) => { // 見る点からカメラの方へ進んで、ピッチの外枠に出る点（手前のタッチライン・ゴールライン）
    const dx = c[0] - lx, dz = c[2] - lz; let t = 1;
    if (dx) t = Math.min(t, ((dx > 0 ? HL : -HL) - lx) / dx);
    if (dz) t = Math.min(t, ((dz > 0 ? HW : -HW) - lz) / dz);
    t = Math.max(0, t); gE[0] = lx + dx * t; gE[1] = lz + dz * t; return gE;
  };
  const gE = [0, 0];
  const camBlocked = (c, lx, ly, lz, bx, bh, bz) => rayBlocked(c, lx, ly, lz) || rayBlocked(c, clamp(bx, -HL, HL), Math.max(0, bh), clamp(bz, -HW, HW)) || (nearEdge(c, lx, lz), rayBlocked(c, gE[0], 0, gE[1]));
  const camCfg = () => { // 自動カメラ: 基本は中継、シュートでゴール裏、得点で得点者の追従（演出の間だけ）
    let id = st.cam;
    if (st.rp) id = st.rp.tr < st.rp.goalT - 50 ? 'diag' : 'goal'; // リプレイ: 流れを斜めから、ゴール前はゴール裏から
    else if (id === 'auto') id = st.auto && st.curT < st.auto.until ? st.auto.id : 'tv';
    return CAMERAS.find((c) => c.id === id) || CAMERAS[0];
  };
  const resetUser = () => { st.uYaw = 0; st.uPitch = 0; st.uZoom = 1; };

  const ptr = new Map();
  let pinch0 = 0, zoom0 = 1, moved = 0, t0 = 0, lastTap = 0, tapTimer = 0;
  canvas.style.touchAction = 'none';
  const pdist = () => { const a = [...ptr.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; };
  // 他のアプリへ移っている間に指が離れると pointerup が届かず、ptr に古い指・古いキャプチャが残る。
  // 残ると、戻ったあとの最初のタップがこの canvas に吸われる（iOS は指のIDを使い回す）＝ボタンが1回効かない。戻ったら・新しい1本目の指のときに全部捨てる。
  const resetPointers = () => {
    for (const id of ptr.keys()) { try { if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id); } catch (_) { /* 無視 */ } }
    ptr.clear(); moved = 99; pinch0 = 0; clearTimeout(tapTimer); lastTap = 0;
  };
  const onVis = () => resetPointers();
  document.addEventListener('visibilitychange', onVis); window.addEventListener('pagehide', onVis); window.addEventListener('pageshow', onVis); window.addEventListener('blur', onVis); window.addEventListener('focus', onVis);
  const onLostCap = (e) => { ptr.delete(e.pointerId); };
  canvas.addEventListener('lostpointercapture', onLostCap);
  const onDown = (e) => {
    st.cl = null; if (st.rp) st.rp.shot = null; // 画面に触れたら寄りの演出はやめる
    if (e.isPrimary && ptr.size) resetPointers(); // 1本目の指が下りたとき、残っている古い指はない
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 無視 */ }
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptr.size === 1) { moved = 0; t0 = e.timeStamp; }
    if (ptr.size === 2) { pinch0 = pdist(); zoom0 = st.uZoom; moved = 99; }
  };
  const onMove = (e) => {
    const p = ptr.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (ptr.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      st.uYaw -= dx * 0.006;
      st.uPitch += (camCfg().fp ? -dy : dy) * 0.005;
    } else if (ptr.size === 2) st.uZoom = clamp(zoom0 * pdist() / pinch0, 0.3, 4);
  };
  const onUp = (e) => {
    const was = ptr.size;
    ptr.delete(e.pointerId);
    if (was === 1 && moved < 8 && e.timeStamp - t0 < 600) { // タップ（時刻は入力の時刻。描画が遅れても正しく測る）
      const now = e.timeStamp, x = e.clientX, y = e.clientY;
      if (now - lastTap < 450) { clearTimeout(tapTimer); lastTap = 0; resetUser(); } // ダブルタップ: 操作を元に戻す
      else { lastTap = now; const c = nearest(x, y); tapTimer = setTimeout(() => choose(c), 260); } // 選手はタップした瞬間の位置で決める
    }
  };
  const onWheel = (e) => { e.preventDefault(); st.uZoom = clamp(st.uZoom * Math.exp(-e.deltaY * 0.001), 0.3, 4); };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  const onLost = (e) => { e.preventDefault(); st.lost = true; opt.onLost?.(); };
  canvas.addEventListener('webglcontextlost', onLost);
  const onRestored = () => { st.lost = false; opt.onRestored?.(); }; // three.js が再初期化するので、描画を再開するだけ
  canvas.addEventListener('webglcontextrestored', onRestored);

  const v3 = new T.Vector3();
  function nearest(cx, cy) { // 画面上でいちばん近い選手（48px以内。なければ -1）
    const r = canvas.getBoundingClientRect();
    let best = -1, bd = 48 * 48;
    for (let i = 0; i < 22; i++) {
      if (!pl[i].root.visible) continue;
      v3.set(pl[i].x, 1.0, pl[i].z).project(cam);
      if (v3.z > 1) continue;
      const sx = r.left + (v3.x + 1) / 2 * r.width, sy = r.top + (1 - v3.y) / 2 * r.height, d = (sx - cx) ** 2 + (sy - cy) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function choose(best) {
    if (best < 0) return;
    opt.onPlayerTap?.();
    if (opt.pickCameraTargetOnly && (st.rp || (st.cam !== 'player' && st.cam !== 'chase'))) return;
    st.sel = best === st.sel ? -1 : best;
    opt.onPick?.(st.sel);
  }

  function resize() {
    const w = canvas.clientWidth | 0, h = canvas.clientHeight | 0;
    if (!w || !h || (w === st.w && h === st.h)) return;
    st.w = w; st.h = h;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }

  const gone = (p) => Math.abs(p.x) > HL + 6 && Math.abs(p.z) > HW + 9; // 退場者の待機位置（エンジンの parkGone）
  const cele = createCelebration(HL, HW);
  let celeOn = false;
  // 動き（姿勢）。type: fall=倒れる・celebrate=喜ぶ・dive=GKの飛びつき・header=ヘディング・tackle=スライディング
  function pose(p, type, dur, o) {
    let s = 1;
    if (type === 'dive' && o) { const lat = -(o.bx - p.x) * Math.sin(p.h) + (o.bz - p.z) * Math.cos(p.h); s = Math.abs(lat) < 1.2 ? 0 : lat < 0 ? -1 : 1; } // 正面のボールは横っ飛びせず、その場で腕を上げて捕る（s=0）
    else if (type === 'fall') s = p.x * 7 % 2 > 1 ? -1 : 1;
    p.pose = { type, t: 0, dur, s }; p.next = null;
  }
  const ease = (k, a, b) => (k < a ? k / a : k < b ? 1 : Math.max(0, 1 - (k - b) / (1 - b))); // 立ち上がり a・保持 b・戻り
  // 首振り: 普段はボールのほうを向く（体の向きから ±63° まで）。ボールを持つ選手・周りを確認している選手（scn が高い）は、左右へ首を振って味方を探す。ボールが足元にあるときは少し下を向く
  function face(p, smile, open) { if (!p.faceT) return; setExpression(p.faceT, smile, open); p.faceT.needsUpdate = true; p.smile = smile; } // 顔の表情（喜ぶ・口を開ける）。低画質は顔のテクスチャが無い
  function lookHead(p, bx, bz, bh, scn, holder, sdt, sp, t) {
    const dx = bx - p.x, dz = bz - p.z, dist = Math.hypot(dx, dz);
    let tgt = dist > 0.5 ? clamp(wrap(Math.atan2(dz, dx) - p.h), -1.1, 1.1) : 0;
    const scan = holder ? 1 : clamp((scn - 0.4) / 0.6, 0, 1) * 0.7;
    if (scan > 0) tgt = clamp(tgt * (1 - 0.5 * scan) + Math.sin(t * 0.16 + p.ph0) * 0.95 * scan, -1.2, 1.2);
    p.hy += (tgt - p.hy) * (1 - Math.exp(-Math.min(8, sdt * sp * 9)));
    const nod = (dist < 3.5 && bh < 0.6 ? 0.32 * (1 - dist / 3.5) : 0.05) + 0.55 * (p.sadK || 0);
    p.sadK = 0; // 落ち込む姿勢（sad）の間だけ、毎コマ pose が立て直す
    p.head.rotation.set(0, -p.hy - p.chest.rotation.y * 0.8, -nod + 0.5 * p.lean - (p.pose?.nod || 0)); // 空中の球（air）: 反って見上げる・前へ振る
  }
  const shotBall = new T.Vector3(), shoulder = new T.Vector3(), elbow = new T.Vector3(), finger = new T.Vector3();
  const handWorld = (arm, joint, length) => JT >= 2
    ? joint.localToWorld(finger.set(0.004, -length, 0))
    : arm.localToWorld(finger.set(0.004, -DIM.upArm - length, 0)); // 低・中画質の前腕は上腕と一体
  function armNearShot(arm, joint) {
    arm.getWorldPosition(shoulder);
    joint.getWorldPosition(elbow);
    handWorld(arm, joint, 0.36); // 手のメッシュの先端（looks.js）
    const clearanceSq = (BR + 0.20) ** 2; // 腕の厚みと球との隙間
    return armDistanceSq(shotBall, shoulder, elbow) < clearanceSq || armDistanceSq(shotBall, elbow, finger) < clearanceSq;
  }
  function drawDive(p, v, miss, sg) { // sg: 球の側（+1 = 体の +z 側＝右腕）
    const {x, y, z} = p.root.position, {x: tilt, z: lean} = p.body.rotation, yaw = p.chest.rotation.y;
    const arms = [p.armL, p.armR], joints = [p.elbL, p.elbR], armX = arms.map(arm => arm.rotation.x);
    const armZ = arms.map(arm => arm.rotation.z), elbowZ = joints.map(joint => joint.rotation.z);
    const apply = amount => {
      const a = v.a * amount, ia = 1 - a, shift = miss ? 0 : v.shift * amount;
      p.root.position.set(x - Math.sin(p.h) * shift, y + v.y * amount, z + Math.cos(p.h) * shift);
      p.body.rotation.x = tilt + v.tilt * amount;
      p.body.rotation.z = lean * ia - v.lean * amount;
      p.chest.rotation.y = yaw * ia + v.twist * amount;
      for (let i = 0; i < 2; i++) {
        arms[i].rotation.x = v.armX && i === (v.armX > 0 ? 1 : 0) ? -v.armX * amount * (v.arm < Math.PI / 2 ? 1 : -1) : armX[i];
        arms[i].rotation.z = armZ[i] * ia + (i === (sg > 0 ? 1 : 0) ? v.arm : v.armB ?? v.arm) * a; // はじくときは球と逆の腕を低く
        joints[i].rotation.z = elbowZ[i] * ia;
      }
    };
    let amount = 1;
    apply(amount);
    if (miss && Math.hypot(shotBall.x - p.x, shotBall.z - p.z) < 3.4) {
      // 外れた球に、体格や向きが違う人形の腕が伸びすぎるときだけ、飛びつきを短くする。
      while (amount > 0 && (armNearShot(p.armL, p.elbL) || armNearShot(p.armR, p.elbR))) {
        amount = amount > 0.125 ? amount / 2 : 0;
        apply(amount);
      }
    }
    return v.a * amount;
  }
  const rcvV = new T.Vector3(), rcvN = new T.Vector3(), rcvC = new T.Vector3(), hdA = new T.Vector3(), hdB = new T.Vector3(); // 受ける球の当たる所（rcvPoint）・頭の中心（headAt）の作業用
  const headAt = (p, v) => (JT >= 1 ? p.head.localToWorld(v.set(0, DIM.headY, 0)) : p.chest.localToWorld(v.set(0, DIM.neck + DIM.headY * HEAD_K, 0))); // 頭の中心（世界の座標。先に updateWorldMatrix）
  function runPose(p, spd, sdt, sp, cardUp, vf = spd, vs = 0, realDt = sdt, time = 0) {
    // vf=体の向きへの速さ（負=後ろ向きに走る）、vs=横への速さ。足運びは位相 ph（左脚の股関節 = sin、右脚は逆位相）
    const g = Math.min(sp, 4), run = Math.min(1, spd / 6.5), moving = spd > 0.3;
    p.ph += sdt * g * (moving ? spd / (p.stride || strideLength(spd)) * TAU : 0); // 移動距離に合わせた歩幅。停止中は進まない
    const sA = Math.sin(p.ph), cA = Math.cos(p.ph), dir = vf >= -0.3 ? 1 : -1;
    if (sdt > 0) { const a = (spd - p.sv) / Math.max(sdt * sp, 1e-3); p.ac += (clamp(a, -10, 10) - p.ac) * 0.2; p.sv = spd; } // 加速度（出だしは前のめり）
    const amp = moving ? clamp(0.30 + 0.08 * Math.abs(vf) + 0.04 * Math.abs(vs), 0, 0.95) : 0; // 脚の振り幅
    const sw = sA * amp * dir; // 左脚の股関節（前が正）。右脚は逆
    const lat = clamp(vs * 0.07, -0.45, 0.45) * (0.7 + 0.3 * sA); // 横へ動くとき、脚を動く側へ開く
    const kSw = moving ? clamp(0.45 + 0.13 * spd, 0, 1.55) : 0, kSt = moving ? 0.1 + 0.3 * run : 0; // 膝: 振り出す脚は深く・体重を受ける脚も少し曲げる
    const knee = (c) => 0.06 + kSw * Math.max(0, c * dir) + kSt * Math.max(0, -c * dir), kL = -knee(cA), kR = -knee(-cA);
    p.legL.rotation.set(-lat, 0, sw); p.legR.rotation.set(-lat, 0, -sw);
    p.kneeL.rotation.set(0, 0, kL); p.kneeR.rotation.set(0, 0, kR);
    // 足首: 立っている脚は地面に平ら（着地でつま先が上がり、蹴り出しでかかとが上がる）・遊脚は力を抜いて垂らす
    const ankle = (c, s, hz, kz) => {
      const st = clamp((-c * dir + 0.4) / 0.8, 0, 1), late = st * clamp(-s * dir, 0, 1), early = st * clamp(s * dir, 0, 1);
      return st * (run * (0.28 * early - 0.75 * late) - (hz + kz)) + (1 - st) * (0.12 - 0.3 * clamp(-s * dir, 0, 1));
    };
    p.footL.rotation.set(0, 0, moving ? ankle(cA, sA, sw, kL) : -kL); p.footR.rotation.set(0, 0, moving ? ankle(-cA, -sA, -sw, kR) : -kR);
    // 腕: 脚と逆に大きく振り、前へ振るほど肘を曲げる（走るほど曲げる）
    const aL = -sw * 0.9, aR = sw * 0.9, el = moving ? clamp(0.4 + 0.07 * spd, 0, 1.3) : 0.12;
    p.armL.rotation.set(0.08, 0, aL); p.armR.rotation.set(-0.08, 0, aR);
    p.elbL.rotation.set(0, 0, el + 0.28 * run * Math.max(0, aL)); p.elbR.rotation.set(0, 0, el + 0.28 * run * Math.max(0, aR));
    // 体: 前へ傾く（走るほど・加速するほど。後ろ向きは反る）・曲がる向き／横へ動く向きへ傾く・腰と胸が逆にひねれる・支える脚の側へ腰が寄る
    const fwd = clamp(vf * 0.032 + p.ac * 0.016, -0.15, 0.42), tw = moving ? 0.3 * run : 0;
    p.lean = fwd;
    p.body.rotation.set(clamp(p.om * spd * 0.012 + vs * 0.03, -0.35, 0.35), 0, -fwd);
    p.body.position.set(0, 0, 0.02 * run * cA);
    p.pelvis.rotation.set(0, -0.5 * tw * sA * dir, 0); p.chest.rotation.set(0, tw * sA * dir, -0.05 * run);
    p.root.position.y = moving ? run * (0.055 * (0.5 - 0.5 * Math.cos(2 * p.ph)) - 0.015) : 0; // 空中で高く・体重を受けるとき低く（一歩に1回）
    if (p.touch > 0) { // ドリブルのタッチ: 足先でボールを前へ小さく押し出す（ボール側の脚）
      p.touch -= sdt * g; const ts = Math.sin((1 - Math.max(0, p.touch) / 0.2) * Math.PI);
      const lg = p.touchR > 0 ? p.legR : p.legL, kn = p.touchR > 0 ? p.kneeR : p.kneeL;
      lg.rotation.z = lg.rotation.z * (1 - ts) + 0.7 * ts; kn.rotation.z = kn.rotation.z * (1 - ts) - 0.25 * ts; (p.touchR > 0 ? p.footR : p.footL).rotation.z = -0.35 * ts;
    }
    if (p.kick > 0 && p.strike) {
      const d = time - p.strike.time, short = p.strike.short;
      const windup = short ? .14 : .2, follow = short ? .16 : .24;
      const prepare = d < 0 ? Math.sin(Math.PI * clamp((d + windup) / windup, 0, 1) * .75) : .71 * Math.max(0, 1 - d / .05);
      const swing = d < 0 ? 0 : Math.sin(Math.PI * clamp(d / follow + .23, 0, 1));
      if (d > follow) p.kick = 0;
      const blend = Math.min(1, prepare + swing), strength = short ? .48 : p.kickS;
      const R = p.kickR > 0, kl = R ? p.legR : p.legL, kk = R ? p.kneeR : p.kneeL, sl = R ? p.legL : p.legR, sk = R ? p.kneeL : p.kneeR, ka = R ? p.armR : p.armL, oa = R ? p.armL : p.armR;
      kl.rotation.z = kl.rotation.z * (1 - blend) + strength * (swing - .5 * prepare);
      kl.rotation.y += short ? (R ? -1 : 1) * .35 * blend : 0; // 膝の無い画質でも内側の足が見える
      kk.rotation.z -= (.25 + .5 * strength) * prepare;
      (R ? p.footR : p.footL).rotation.z -= .38 * swing;
      sl.rotation.z *= 1 - .6 * blend; sk.rotation.z -= .12 * blend;
      oa.rotation.z += (short ? .24 : .56) * swing; ka.rotation.z -= (short ? .18 : .38) * swing;
      p.chest.rotation.y += (R ? -1 : 1) * (short ? .09 : .27) * (swing - .55 * prepare);
      p.body.rotation.z += (.06 * strength + .16 * p.loft) * blend;
      const hi = p.strike.hi || 0, sd = p.strike.side || 0;
      if (hi > 0) { // 浮いた球（ボレー・腰の高さ）: 蹴る脚と逆へ体を倒し（横の球ほど＝横向きのボレー）、後ろへ反り、逆の腕を横へ広げる
        p.body.rotation.x -= (R ? 1 : -1) * (0.15 + 0.6 * sd) * hi * blend;
        p.body.rotation.z += 0.22 * hi * blend;
        oa.rotation.x += (R ? 1 : -1) * 0.9 * hi * blend;
        if (JT < 1) { kl.rotation.z += 0.7 * hi * swing; kl.rotation.x += (R ? -1 : 1) * 0.6 * sd * hi * blend; } // 低画質（足の位置合わせなし）: 脚を高く・横へ
      }
    }
    if (p.next) { // 飛びつきのあとに控えた落胆: 始まる時刻になったら（飛びつきが先に終わったら待ちの状態で）移る
      p.next.t += Math.max(0, Math.min(realDt, 0.1));
      if (!p.pose || p.next.t >= 0) { p.pose = p.next; p.next = null; }
    }
    const q = p.pose;
    if (q) {
      const k = advancePose(q, sdt * g, realDt);
      if (k >= 1) { p.pose = null; if (p.smile) face(p, 0, 0); }
      else if (q.type === 'fall') { const a = ease(k, 0.12, 0.7); p.body.rotation.x = a * 1.45 * q.s; p.root.position.y = a * 0.22; p.legL.rotation.z = p.legR.rotation.z = 0; p.kneeL.rotation.z = p.kneeR.rotation.z = -0.9 * a; p.armL.rotation.z = a * 0.7; p.armR.rotation.z = a * 0.5; }
      else if (q.type === 'sad' && k <= 0) { /* 落胆の前の待ち（t<0）は走り・立ちのまま。下の ease は負の k をそのまま返すので、通すと膝つきの沈み込みが逆向きになって体が浮く */ }
      else if (q.type === 'celebrate' && k > 0) {
        const right = p.look.seed & 1, arm = right ? p.armR : p.armL, elbow = right ? p.elbR : p.elbL, kd = q.kind || (q.scorer ? 'fist' : 'hop');
        const a = ease(k, q.scorer ? .08 : .18, .65);
        if (!p.smile) face(p, 1, q.scorer ? 1 : .55);
        if (kd === 'fist' || kd === 'hop') { // 片手を突き上げる（得点者）・小さく跳ねて片手を上げる（味方）
          arm.rotation.z += (q.scorer ? 2.55 : 1.16) * a;
          elbow.rotation.z = (q.scorer ? .70 : .48) * a;
          if (!q.scorer) {
            const hop = Math.sin(Math.PI * clamp((q.t - .12) / .45, 0, 1));
            p.root.position.y += .13 * hop;
            p.kneeL.rotation.z -= .19 * hop; p.kneeR.rotation.z -= .19 * hop;
            p.chest.rotation.y += q.turn * a * .42;
          } else {
            p.chest.rotation.y += (right ? -.14 : .14) * a;
          }
        }
        else if (kd === 'slide') { // 膝で滑って両腕を広げる（得点者）
          const d = clamp(q.t / .25, 0, 1) * a; p.root.position.y -= .42 * d; p.legL.rotation.z *= 1 - d; p.legR.rotation.z *= 1 - d; p.legL.rotation.z += .2 * d; p.legR.rotation.z += .2 * d; p.kneeL.rotation.z = p.kneeR.rotation.z = -1.85 * d; bendAtHips(p, -.28 * d);
          p.armL.rotation.x += .9 * a; p.armR.rotation.x -= .9 * a; p.armL.rotation.z += 1.7 * a; p.armR.rotation.z += 1.7 * a; p.elbL.rotation.z = p.elbR.rotation.z = .3 * a;
        }
        else if (kd === 'jump') { // 跳んで拳を突き上げる（2回）
          const hop = q.t < 1 ? Math.abs(Math.sin(Math.PI * q.t / .5)) : 0;
          arm.rotation.z += 2.6 * a; elbow.rotation.z = .5 * a; p.root.position.y += .34 * hop; p.kneeL.rotation.z -= .7 * hop; p.kneeR.rotation.z -= .3 * hop; p.body.rotation.z += .1 * a;
        }
        else if (kd === 'both') { // 両手を上げる（得点者）
          p.armL.rotation.z += 2.35 * a; p.armR.rotation.z += 2.35 * a; p.elbL.rotation.z = p.elbR.rotation.z = .45 * a; p.body.rotation.z += .08 * a;
          p.root.position.y += .07 * Math.sin(Math.PI * clamp((q.t - .1) / .5, 0, 1));
        }
        else if (kd === 'wide') { // 両腕を横へ広げ、胸を張る（得点者）
          p.armL.rotation.x += 1.25 * a; p.armR.rotation.x -= 1.25 * a; p.armL.rotation.z += .95 * a; p.armR.rotation.z += .95 * a; p.elbL.rotation.z = p.elbR.rotation.z = .25 * a; p.body.rotation.z += .14 * a;
        }
        else if (kd === 'open') { // 腕を広げて得点者のほうへ向く（近くの味方。抱き合いに行く）
          p.armL.rotation.z += .95 * a; p.armR.rotation.z += .95 * a; p.armL.rotation.x += .45 * a; p.armR.rotation.x -= .45 * a; p.elbL.rotation.z = p.elbR.rotation.z = .35 * a; p.chest.rotation.y += q.turn * a * .5;
        }
        else if (kd === 'clap') { // 胸の前で拍手（離れた味方）
          p.armL.rotation.z += 1.0 * a; p.armR.rotation.z += 1.0 * a; p.elbL.rotation.z = p.elbR.rotation.z = (1.35 + .45 * Math.sin(q.t * 17)) * a; p.chest.rotation.y += q.turn * a * .3;
        }
        else if (kd === 'assist') { // アシスト: 得点者を片手で指し、うなずく（派手に跳ねない）
          arm.rotation.z += 1.55 * a; elbow.rotation.z = .12 * a; p.chest.rotation.y += q.turn * a * .55; p.body.rotation.z -= .06 * a;
        }
      }
      else if (q.type === 'sad') { // 落胆: 手を腰に・うつむく／両手を頭へ／膝に手をついてかがむ
        const a = ease(k, 0.2, 0.8), kd = q.kind || 'hip'; p.sadK = a; p.root.position.y -= 0.03 * a;
        if (kd === 'down' || kd === 'slap') { // 両膝をつく。うつむく／GK は拳でピッチを叩く
          p.root.position.y -= .42 * a; p.legL.rotation.z *= 1 - a; p.legR.rotation.z *= 1 - a; p.kneeL.rotation.z = p.kneeR.rotation.z = -1.85 * a;
          if (kd === 'down') { bendAtHips(p, .5 * a); p.armL.rotation.z = p.armR.rotation.z = .25 * a; }
          else { const beat = Math.abs(Math.sin(q.t * 6.5)); bendAtHips(p, (1.2 + .12 * beat) * a); p.armL.rotation.z = (1.2 + .9 * beat) * a; p.armR.rotation.z = (1.2 + .9 * beat) * a; p.elbL.rotation.z = p.elbR.rotation.z = .2 * a; }
        }
        else if (kd === 'head') { p.armL.rotation.z = p.armR.rotation.z = 2.55 * a; p.elbL.rotation.z = p.elbR.rotation.z = 2.0 * a; p.armL.rotation.x += 0.3 * a; p.armR.rotation.x -= 0.3 * a; p.body.rotation.z += 0.1 * a; }
        else if (kd === 'knees') { bendAtHips(p, 0.72 * a); p.armL.rotation.z = p.armR.rotation.z = 0.8 * a; p.elbL.rotation.z = p.elbR.rotation.z = 0.15 * a; p.kneeL.rotation.z -= 0.28 * a; p.kneeR.rotation.z -= 0.28 * a; p.root.position.y -= 0.05 * a; }
        else { bendAtHips(p, 0.42 * a); p.armL.rotation.z = p.armR.rotation.z = 0.35 * a; p.elbL.rotation.z = p.elbR.rotation.z = 1.2 * a; }
      }
      else if (q.type === 'sorry') { const a = ease(k, 0.2, 0.7); p.armL.rotation.z = p.armR.rotation.z = 1.15 * a; p.elbL.rotation.z = p.elbR.rotation.z = 0.25 * a; p.body.rotation.z += 0.08 * a; } // 両手を広げる（わざとじゃない）
      else if (q.type === 'dive' && q.plan) { // 球の通り道へ飛びつく（render/gkdive.js）。踏み出し・体を倒す・腕を伸ばす。記録で届く/届かないが変わったら 0.25 秒でなめらかに移る
        let v = diveVals(q.plan, q.t); if (q.from) { const w = clamp((q.t - q.mixT0) / 0.25, 0, 1), f = q.from; const n = v; v = {}; for (const k in n) v[k] = f[k] + (n[k] - f[k]) * w; }
        q.last = v;
        if (q.plan.outcome?.[1] === EV.SAVE && q.plan.parry === undefined) { const f = fb(q.plan.outcome[0] + 2); if (f) { q.plan.parry = f.own !== (p === pl[0] ? 0 : 11); } } // セーブのあと持ったか（捕る）・持たないか（はじく）
        const a = drawDive(p, v, q.plan.miss, q.plan.sg), ia = 1 - a; q.amt = a;
        p.legL.rotation.z = p.legL.rotation.z * ia + v.leg * a; p.legR.rotation.z = p.legR.rotation.z * ia + v.leg * a; p.kneeL.rotation.z = p.kneeL.rotation.z * ia + v.knee * a; p.kneeR.rotation.z = p.kneeR.rotation.z * ia + v.knee * a;
        if (!q.plan.lateral) for (const [l, k, f] of [[p.legL, p.kneeL, p.footL], [p.legR, p.kneeR, p.footR]]) f.rotation.z += (-(p.body.rotation.z + l.rotation.z + k.rotation.z) - f.rotation.z) * a; // 正面は足の裏で踏む（つま先立ちにしない）
      }
      else if (q.type === 'dive') { const a = ease(k, 0.25, 0.75); q.amt = a; p.body.rotation.x = a * 1.3 * q.s; p.root.position.y = a * (q.s ? 0.5 : 0.15); p.armL.rotation.z = p.armR.rotation.z = 2.8 * a; p.elbL.rotation.z = p.elbR.rotation.z = 0; p.legL.rotation.z = p.legR.rotation.z = 0.4 * a; p.kneeL.rotation.z = p.kneeR.rotation.z = -0.5 * a; }
      else if (q.type === 'gkcatch') { // GK がシュート以外の球を手で捕る: 高い球は跳んで頭上へ・胸の高さは胸の前・低い球はかがんですくう（球に届く 0.25秒あたりで最大）
        const a = ease(k, 0.36, 0.72), hop = q.hc === 2 ? Math.sin(Math.PI * clamp(k / 0.62, 0, 1)) : 0; q.amt = a;
        const az = q.hc === 2 ? 2.85 : q.hc === 1 ? 1.35 : 0.55, ez = q.hc === 2 ? 0.15 : q.hc === 1 ? 0.95 : 0.25;
        p.armL.rotation.z += (az - p.armL.rotation.z) * a; p.armR.rotation.z += (az - p.armR.rotation.z) * a;
        p.elbL.rotation.z += (ez - p.elbL.rotation.z) * a; p.elbR.rotation.z += (ez - p.elbR.rotation.z) * a;
        p.armL.rotation.x += (-0.22 - p.armL.rotation.x) * a; p.armR.rotation.x += (0.22 - p.armR.rotation.x) * a;
        if (q.hc === 2) { p.root.position.y += 0.3 * hop; p.kneeL.rotation.z -= 0.5 * hop; p.kneeR.rotation.z -= 0.3 * hop; p.body.rotation.z += 0.1 * a; }
        else if (q.hc === 0) { p.root.position.y -= 0.22 * a; bendAtHips(p, 0.55 * a); p.legL.rotation.z += 0.75 * a; p.legR.rotation.z += 0.6 * a; p.kneeL.rotation.z -= 1.35 * a; p.kneeR.rotation.z -= 1.25 * a; for (const [l, k, f] of [[p.legL, p.kneeL, p.footL], [p.legR, p.kneeR, p.footR]]) f.rotation.z = -(p.body.rotation.z + l.rotation.z + k.rotation.z); }
        else { p.root.position.y -= 0.05 * a; bendAtHips(p, 0.12 * a); p.kneeL.rotation.z -= 0.3 * a; p.kneeR.rotation.z -= 0.3 * a; }
      }
      else if (q.type === 'gkpunch') { // GK がシュート以外の球をこぶしではじく: 跳んで両腕を球へ突き出す
        const a = Math.sin(Math.PI * clamp(k / 0.7, 0, 1)); q.amt = a;
        p.root.position.y += 0.25 * a; p.armL.rotation.z += (2.4 - p.armL.rotation.z) * a; p.armR.rotation.z += (2.4 - p.armR.rotation.z) * a;
        p.elbL.rotation.z = p.elbR.rotation.z = 0.2 * a; p.armL.rotation.x = -0.15 * a; p.armR.rotation.x = 0.15 * a; p.kneeL.rotation.z -= 0.6 * a; p.body.rotation.z += 0.08 * a;
      }
      else if (q.type === 'air' && q.air) { // 空中の球（render/airplay.js）: 跳ぶ・かがむ、球の側へ傾けて寄せる、反って前へ振る（頭で受けるときは引く）、腕
        const A = q.air, v = airVals(A, q.t), c = Math.cos(p.h), s = Math.sin(p.h), uf = A.ux * c + A.uz * s, ur = -A.ux * s + A.uz * c;
        q.amt = v.a; q.nod = v.nod; q.plantW = q.fw0 ? v.plant * clamp(1 - Math.hypot(p.x - q.x0, p.z - q.z0) / 0.5, 0, 1) : 0; // 踏み切るまで・跳ばないときは足を残す（足合わせ plant）
        p.root.position.x += A.ux * v.shift; p.root.position.z += A.uz * v.shift; p.root.position.y += v.y;
        const ia = 1 - v.a; p.body.rotation.z *= ia; p.body.rotation.x *= ia; p.lean *= ia; p.chest.rotation.z *= ia; // 走りの前傾・内傾を抜く（頭の位置は計画どおりに）
        p.body.rotation.z -= v.lean * uf + v.pitch; p.body.rotation.x += v.lean * ur;
        const ar = v.arm, air = v.air, dip = Math.max(0, -v.y);
        const [az, ax, ez] = A.head ? [0.55, 1.15, 1.35] : [0.25, 1.05, 0.45]; // 頭: 腕を横へ上げて肘を曲げる（釣り合い・競り合いで肘を張る）／胸: 腕を横へ広げる（手で触らない）
        p.armL.rotation.z += (az - p.armL.rotation.z) * ar; p.armR.rotation.z += (az - p.armR.rotation.z) * ar;
        p.armL.rotation.x += (ax - p.armL.rotation.x) * ar; p.armR.rotation.x += (-ax - p.armR.rotation.x) * ar;
        p.elbL.rotation.z += (ez - p.elbL.rotation.z) * ar; p.elbR.rotation.z += (ez - p.elbR.rotation.z) * ar;
        // 脚: 空中は膝を曲げて片脚を前へ／沈む・着地・かがむときは膝で受ける
        p.legL.rotation.z += (0.45 - p.legL.rotation.z) * air + 1.2 * dip; p.legR.rotation.z += (-0.05 - p.legR.rotation.z) * air + 1.2 * dip;
        p.kneeL.rotation.z += (-1.0 - p.kneeL.rotation.z) * air - 2.5 * dip; p.kneeR.rotation.z += (-1.2 - p.kneeR.rotation.z) * air - 2.5 * dip;
        p.footL.rotation.z += 1.3 * dip * (1 - air); p.footR.rotation.z += 1.3 * dip * (1 - air);
        if (A.role === 'rival' && A.of >= 0) { // 受けた選手と競った相手: 触ったあとは、頭を受けた選手の頭から RIVAL_SEP 以上離す（その頭から落ちる球に頭を入れない。エンジンでは球はもう足元）
          let wx = 0, wz = 0;
          if (q.t > A.tl - 0.05) {
            const m = pl[A.of]; m.root.updateWorldMatrix(true, true); p.root.updateWorldMatrix(true, true);
            const a = headAt(m, hdA), b = headAt(p, hdB), dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3;
            const k = Math.min(0.6, Math.max(0, AP.RIVAL_SEP - d) + Math.hypot(q.kx || 0, q.kz || 0)) / d; wx = dx * k; wz = dz * k;
          }
          const e = 1 - Math.exp(-sdt * g * 20); q.kx = (q.kx || 0) + (wx - (q.kx || 0)) * e; q.kz = (q.kz || 0) + (wz - (q.kz || 0)) * e;
          p.root.position.x += q.kx; p.root.position.z += q.kz;
        }
      }
      else if (q.type === 'tackle') { const a = Math.sin(k * Math.PI); p.body.rotation.z = 1.0 * a; p.root.position.y = 0.12 * a; p.legR.rotation.z = 1.3 * a; p.kneeR.rotation.z = -0.1 * a; p.legL.rotation.z = -0.3 * a; p.kneeL.rotation.z = -1.5 * a; p.armL.rotation.z = 1.0 * a; p.armR.rotation.z = -0.6 * a; }
      else if (q.type === 'tkStand') { // 立ったままのタックル: 体を前へ入れ、片足を球へ伸ばす（逆の脚は膝で支える）
        const a = Math.sin(k * Math.PI), R = q.s > 0, lg = R ? p.legR : p.legL, kn = R ? p.kneeR : p.kneeL, sl = R ? p.legL : p.legR, sk = R ? p.kneeL : p.kneeR;
        lg.rotation.z = lg.rotation.z * (1 - a) + 1.05 * a; kn.rotation.z = kn.rotation.z * (1 - a) - 0.15 * a; (R ? p.footR : p.footL).rotation.z = -0.3 * a;
        sl.rotation.z *= 1 - 0.7 * a; sk.rotation.z -= 0.45 * a; p.body.rotation.z -= 0.3 * a; p.root.position.y -= 0.05 * a;
        p.armL.rotation.x += 0.55 * a; p.armR.rotation.x -= 0.55 * a;
      }
      else if (q.type === 'tkShoulder') { // 肩を入れる: 当たる側の肩を相手へ入れ、腕をたたむ。逆の腕は広げて釣り合いを取る
        const g = q.g || 0, a = Math.sin(k * Math.PI) * (1 - CW.AMP * g), R = q.s > 0; // g: 強さの差（強いほど小さく踏ん張る・弱いほど大きく流れる）
        if (g > 0) p.root.position.y -= CW.SET * g * a; else p.body.position.z += q.s * CW.BACK * -g * a;
        p.body.rotation.x += -q.s * 0.4 * a; p.body.rotation.z -= 0.12 * a; p.chest.rotation.y += q.s * 0.3 * a;
        (R ? p.armR : p.armL).rotation.z += 0.5 * a; (R ? p.elbR : p.elbL).rotation.z = 1.3 * a; (R ? p.armL : p.armR).rotation.x += (R ? 0.7 : -0.7) * a;
        p.kneeL.rotation.z -= 0.25 * a; p.kneeR.rotation.z -= 0.25 * a; p.root.position.y -= 0.03 * a;
      }
      else if (q.type === 'stagger') { // 奪われた側のよろめき: 当たった側と逆へ傾き、後ろへ反って腕を広げ、片足を踏み換える
        const g = q.g || 0, a = Math.sin(k * Math.PI) * (q.pw || 0.7) * (1 - CW.AMP * g);
        if (g < 0) p.body.position.z += q.s * CW.BACK * -g * Math.sin(k * Math.PI); // 弱い側は半歩下がる
        p.body.rotation.x += q.s * 0.3 * a; p.body.rotation.z += 0.34 * a; p.armL.rotation.x += 1.0 * a; p.armR.rotation.x -= 1.0 * a; p.armL.rotation.z += 0.3 * a; p.armR.rotation.z += 0.3 * a;
        p.legL.rotation.z += 0.55 * a; p.kneeR.rotation.z -= 0.3 * a; p.root.position.y += 0.02 * a;
      }
      else if (q.type === 'bump') { const g = q.g || 0, a = Math.sin(k * Math.PI) * (1 - CW.AMP * g); if (g > 0) p.root.position.y -= CW.SET * g * a; else p.body.position.z += q.s * CW.BACK * -g * a; p.body.rotation.x += -q.s * 0.28 * a; p.body.rotation.z += 0.08 * a; if (q.s > 0) { p.armR.rotation.x = -0.6 * a; p.armL.rotation.z += 0.4 * a; } else { p.armL.rotation.x = 0.6 * a; p.armR.rotation.z += 0.4 * a; } p.root.position.y += 0.02 * a; }
      else if (q.type === 'trapF' || q.type === 'trapT' || q.type === 'trapC') { // トラップ: 足の甲・太もも・胸でボールの勢いを殺す
        const a = Math.sin(k * Math.PI), R = q.s > 0, lg = R ? p.legR : p.legL, kn = R ? p.kneeR : p.kneeL;
        if (q.type === 'trapF') { lg.rotation.z = 0.55 * a; kn.rotation.z = -0.5 * a; p.body.rotation.z += 0.06 * a; p.armL.rotation.x = 0.35 * a; p.armR.rotation.x = -0.35 * a; }
        else if (q.type === 'trapT') { lg.rotation.z = 1.25 * a; kn.rotation.z = -1.4 * a; p.body.rotation.z += 0.12 * a; p.armL.rotation.x = 0.7 * a; p.armR.rotation.x = -0.7 * a; }
        else { p.body.rotation.z += 0.38 * a; p.root.position.y += 0.06 * a; p.armL.rotation.x = 0.9 * a; p.armR.rotation.x = -0.9 * a; p.kneeL.rotation.z -= 0.2 * a; p.kneeR.rotation.z -= 0.2 * a; }
      }
    }
    // 止まっているときのしぐさ（見た目だけ）: 呼吸・重心の揺れ・ときどき手を腰に。位相と周期は選手ごとにずらす（全員が同じ周期で動かない）。止まって 0.8秒かけて出し、動き出すと 0.3秒で消す。毎フレームは sin を 3つ・選手が止まっている間だけ
    const still = !p.pose && spd < 0.3 && p.look && !p.kick && !p.downMotion;
    p.idle = clamp((p.idle || 0) + (still ? sdt * g : -sdt * g * 3), 0, 4);
    if (p.idle > 0.03) {
      const w = clamp(p.idle / 0.8, 0, 1), sd = p.look.seed, ph = (sd % 97) * 0.37, ib = Math.sin(TAU * (0.22 + (sd % 7) * 0.012) * time + ph), isw = Math.sin(TAU * (0.085 + (sd % 5) * 0.011) * time + ph * 1.7);
      p.chest.rotation.z -= 0.03 * w * ib; p.armL.rotation.x += 0.03 * w * ib; p.armR.rotation.x -= 0.03 * w * ib; // 呼吸: 胸が上下に起き、肩が少し動く
      p.body.position.z += 0.028 * w * isw; p.body.rotation.x += 0.035 * w * isw; // 重心を左右へ移す（足は接地のまま）
      const hip = clamp((Math.sin(TAU * 0.055 * time + ph * 2.3) - 0.3) * 2.5, 0, 1) * clamp((p.idle - 2) / 1.5, 0, 1); // 長く止まったときだけ、ときどき片手を腰へ
      if (hip > 0.01) { const R = sd & 2, ar = R ? p.armR : p.armL, el = R ? p.elbR : p.elbL; ar.rotation.z += (0.35 - ar.rotation.z) * hip; el.rotation.z += (1.2 - el.rotation.z) * hip; }
    }
    if (cardUp) { p.armR.rotation.z = 3.0; p.elbR.rotation.z = 0; } // 審判がカードを掲げる・オフサイドの合図で腕を上げる
  }


  // GKの飛びつき（render/gkdive.js）。シュートの瞬間に先のコマから通り道を見積もって飛び出す。セーブ・失点の記録が見えたら（先読み）届く/届かないを決め直す
  const shotGK = (e, nowT) => {
    const t0 = e[0]; let Fa = null, Fb = null, ta = 0, tb = 0; // 早送りでは途中のコマが間引かれるので、近いコマを使う
    for (const d of [2, 3, 1]) { Fa = fb(t0 + d); if (Fa) { ta = t0 + d; break; } }
    for (const d of [6, 5, 4, 7, 3, 8]) { if (t0 + d <= ta) continue; Fb = fb(t0 + d); if (Fb) { tb = t0 + d; break; } }
    if (!Fa || !Fb) return;
    const g0 = predictShot(Fa.ball, Fb.ball, ta, tb, 0); if (!g0 || !g0.onTarget) return;
    const gi = Math.abs(Fa.xy[0] - g0.ex * HL) <= Math.abs(Fa.xy[22] - g0.ex * HL) ? 0 : 11, g = pl[gi];
    const old = g.pose && g.pose.plan ? g.pose : null;
    if (e[3] === gi || gone(g) || (old && old.t < old.plan.tt + 0.1)) return; // こぼれ球の次のシュートは、前の球が着いたあとなら受け付ける
    const pr = predictShot(Fa.ball, Fb.ball, ta, tb, g.x); if (!pr) return;
    const P = pr.pass, lat = -(P.x - g.x) * Math.sin(g.h) + (P.z - g.z) * Math.cos(g.h), tt = Math.max(0.12, (ta - nowT) * DT + pr.tg);
    const outcome = gkOutcome(gi, e[2], t0), plan = planDive(lat, P.h, tt, outcome?.[1] !== EV.SAVE, t0);
    Object.assign(plan, { h0: g.h, team: e[2], shotT: t0, outcome, px: P.x, pz: P.z });
    g.pose = { type: 'dive', t: 0, dur: plan.dur, s: 0, plan, from: old ? old.last : null, mixT0: 0 };
  };
  const gkOutcome = (gi, team, t0) => {
    for (const e of st.log) {
      if (e[0] < t0) continue;
      if (e[0] > t0 + 80 || (e[0] > t0 && (e[1] === EV.SHOT || e[1] === EV.RESTART))) break;
      if ((e[1] === EV.SAVE && e[3] === gi) || (e[1] === EV.GOAL && e[2] === team)) return e;
    }
    return null;
  };
  const gkHeld = (bx, bz, cy, gi, tick) => { // cy: 描画の球の中心の高さ。返す値も中心
    if (gi !== 0 && gi !== 11) return null;
    const g = pl[gi], q = g.pose, o = q?.plan;
    if (o?.outcome?.[1] !== EV.SAVE || tick < o.outcome[0] || !o.lateral || !q.last) return null;
    const hand = o.sg > 0 ? handWorld(g.armR, g.elbR, 0.31) : handWorld(g.armL, g.elbL, 0.31);
    const w = q.last.a;
    return [lerp(bx, hand.x, w), lerp(cy, hand.y, w), lerp(bz, hand.z, w)];
  };
  // GK が手で持つか: 自陣のペナルティエリアの中で、相手が最後に触った球・シュートを受けたとき（味方のパス・再開は足）。見た目だけの判定
  const team = (i) => (i < 11 ? 0 : 1);
  const gkHandsAt = (gi, t, xy) => {
    const x = xy[2 * gi], y = xy[2 * gi + 1];
    if (Math.abs(x) < HL - PA_D || Math.abs(y) > PA_HW) return false; // エリアの外は手を使わない（見た目の反則にしない）
    for (const e of st.log) {
      if (e[0] < t - 6) continue; if (e[0] > t + 2) break;
      if (e[1] === EV.RESTART && e[3] === gi) return false; // ゴールキックなど再開は足
      if (e[1] === EV.SAVE && e[3] === gi) return true;
    }
    return st.lastTeam >= 0 && st.lastTeam !== team(gi);
  };
  // GK の毎コマの姿勢（runPose・倒れのあと、接地の前に重ねる）: 構え（相手が自陣 32m 以内で持つ）・横のステップ・手で持つ・転がす/投げる・パントキックの手
  function gkPose(p, gi, time, sdt, vf, vs, opp) {
    const goalX = (Math.sign(p.x) || 1) * HL, bd = Math.hypot(st.bx - goalX, st.bz);
    const q = p.pose, mix = (v, t, w) => v + (t - v) * w;
    // 姿勢（飛びつき・捕る・はじく）が始まったら、始まりの構えを、その姿勢の深さ（q.amt）が増えるのに合わせて抜く（構えから飛ぶ。いきなり立ち上がらない）
    if (q && q.r0 === undefined) { q.r0 = p.rdy || 0; q.fw0 = p.fw && p.fw[7] < 2.5 ? Float32Array.from(p.fw) : null; q.x0 = p.x; q.z0 = p.z; q.ws = 1; }
    if (q) q.ws = Math.min(q.ws, 1 - clamp(q.amt ?? 1, 0, 1));
    const want = !p.holding && !q && opp && bd < 32 ? clamp((3.5 - Math.hypot(vf, vs)) / 1.3, 0, 1) : 0; // 走って出るときは構えない（2.2m/s から抜けはじめ 3.5m/s で 0）
    p.rdy = (p.rdy || 0) + (want - (p.rdy || 0)) * (1 - Math.exp(-sdt / 0.25));
    p.hw = (p.hw || 0) + ((p.hands && !q ? 1 : 0) - (p.hw || 0)) * (1 - Math.exp(-sdt / 0.12));
    const r = q ? q.r0 * q.ws : p.rdy;
    // 構えて止まっている・ゆっくり動いていたら、踏み切るまで足を元の位置に残す（膝で沈みを受ける。足合わせ plant は gkPose のあと）。姿勢の間に 0.5m 動いたら放す
    if (q) { q.plantW = q.fw0 ? q.ws * clamp(1 - Math.hypot(p.x - q.x0, p.z - q.z0) / 0.5, 0, 1) : 0; if (q.plantW > 0.01) p.body.position.y -= q.fw0[6] * q.plantW; }
    p.crouch = 0; p.wide = 0; p.shuffle = 0;
    if (r > 0.01) { // 構え: 腰を落とし、足を開き、腕を体の横・前へ。横へ動くときは足を交差させないステップ
      const close = clamp((7 - Math.hypot(st.bx - p.x, st.bz - p.z)) / 4, 0, 1); // 相手が近い（1対1）ほど低く・腕を広く
      p.crouch = (0.12 + 0.08 * close) * r; p.wide = (0.1 + 0.06 * close) * r;
      p.shuffle = r * clamp((Math.abs(vs) - Math.abs(vf)) / 1.2, 0, 1) * (Math.hypot(vf, vs) < 3.5 ? 1 : 0);
      p.armL.rotation.z = mix(p.armL.rotation.z, 0.35, r); p.armR.rotation.z = mix(p.armR.rotation.z, 0.35, r);
      p.armL.rotation.x = mix(p.armL.rotation.x, 0.5 + 0.3 * close, r); p.armR.rotation.x = mix(p.armR.rotation.x, -0.5 - 0.3 * close, r);
      p.elbL.rotation.z = mix(p.elbL.rotation.z, 0.6, r); p.elbR.rotation.z = mix(p.elbR.rotation.z, 0.6, r);
      p.body.rotation.z -= (0.14 + 0.08 * close) * r;
    }
    const w = p.hw;
    if (w > 0.01) { // 手で持つ: 両手で胸の前に抱える
      p.armL.rotation.z = mix(p.armL.rotation.z, 0.55, w); p.armR.rotation.z = mix(p.armR.rotation.z, 0.55, w);
      p.elbL.rotation.z = mix(p.elbL.rotation.z, 1.05, w); p.elbR.rotation.z = mix(p.elbR.rotation.z, 1.05, w);
      p.armL.rotation.x = mix(p.armL.rotation.x, -0.3, w); p.armR.rotation.x = mix(p.armR.rotation.x, 0.3, w);
    }
    const rel = p.rel;
    const pre = rel ? Math.max(0.1, rel.time - rel.t0) : 0; // 配球を知ってから放すまで（先読みで 0.2〜0.25秒）
    if (rel && !rel.punt) { // 転がす・投げる（右手）: かがんで腕を後ろへ引き、前へ振って低く放す
      const t = time - rel.time, u = clamp((time - rel.t0) / (0.5 * pre), 0, 1), sw = clamp((t + 0.5 * pre) / (0.5 * pre + 0.06), 0, 1), fo = 1 - clamp((t - 0.06) / 0.34, 0, 1), on = Math.min(u, fo);
      if (on > 0) {
        p.crouch = Math.max(p.crouch, 0.24 * on); p.body.rotation.z -= 0.5 * on; p.chest.rotation.y += 0.3 * on;
        p.armR.rotation.z = mix(p.armR.rotation.z, -0.8 + 1.5 * sw + 0.4 * (t > 0.06 ? 1 - fo : 0), on); p.elbR.rotation.z = mix(p.elbR.rotation.z, 0.15, on); p.armR.rotation.x = mix(p.armR.rotation.x, 0.05, on);
        p.armL.rotation.z = mix(p.armL.rotation.z, 0.7, on); p.elbL.rotation.z = mix(p.elbL.rotation.z, 0.4, on); p.armL.rotation.x = mix(p.armL.rotation.x, 0.35, on);
      }
    } else if (rel && rel.punt) { // パントキック: 蹴る少し前に両手を放して横へ広げる（球は手から落ちる）
      const t = time - rel.time, on = clamp((time - rel.t0) / Math.min(0.12, 0.5 * pre), 0, 1) * (1 - clamp((t - 0.1) / 0.3, 0, 1));
      if (on > 0) { p.armL.rotation.x = mix(p.armL.rotation.x, 0.9, on); p.armR.rotation.x = mix(p.armR.rotation.x, -0.9, on); p.elbL.rotation.z = mix(p.elbL.rotation.z, 0.3, on); p.elbR.rotation.z = mix(p.elbR.rotation.z, 0.3, on); }
    }
  }
  // GK の手の中の球: 捕る姿勢（gkcatch）の間は両手の間・転がす/投げる直前は右手。返す値は描画の球の中心
  const gkHands = (bx, bz, cy, own, time) => {
    if (own !== 0 && own !== 11) return null;
    const g = pl[own], q = g.pose, rel = g.rel;
    let w = 0, x = 0, y = 0, z = 0;
    if (q && q.type === 'gkcatch') { w = ease(clamp(q.t / q.dur, 0, 1), 0.36, 0.72); const a = handWorld(g.armL, g.elbL, 0.31).clone(), b = handWorld(g.armR, g.elbR, 0.31); x = (a.x + b.x) / 2; y = (a.y + b.y) / 2; z = (a.z + b.z) / 2; }
    else if (rel && !rel.punt && time <= rel.time + 0.02) { w = clamp((time - rel.t0) / 0.1, 0, 1); const h = handWorld(g.armR, g.elbR, 0.31); x = h.x; y = h.y; z = h.z; }
    if (w <= 0) return null;
    return [lerp(bx, x, w), lerp(cy, Math.max(BR, y), w), lerp(bz, z, w)];
  };
  const gkOwnGoal = (e, nowT) => { // シュートの記録がないゴール（オウンゴールなど）: 入る少し前に、球の通り道へ反応する
    if ([0, 11].some((gi) => pl[gi].pose && pl[gi].pose.plan)) return;
    shotGK([e[0] - 8, EV.SHOT, e[2], -1], nowT);
  };
  const gkRefine = () => {
    for (const gi of [0, 11]) {
      const g = pl[gi], q = g.pose, o = q?.plan;
      if (!o || o.outcome) continue;
      const outcome = gkOutcome(gi, o.team, o.shotT);
      if (!outcome) continue;
      o.outcome = outcome;
      if (outcome[1] !== EV.SAVE) continue;
      const lat = -(o.px - g.x) * Math.sin(o.h0) + (o.pz - g.z) * Math.cos(o.h0);
      const n = planDive(lat, o.hg, o.tt, false, o.seed);
      Object.assign(n, { h0: o.h0, team: o.team, shotT: o.shotT, outcome, px: o.px, pz: o.pz }); q.from = q.last || null; q.mixT0 = q.t; q.plan = n;
    }
  };
  // 先読み: 表示を遅らせた分、バッファに「これから」のコマがある。tick E の出来事を調べて、E の少し前（LD_* tick 前）から動きを始める
  const TK = { SLIDE_CL: 3.5, SLIDE_SP: 4.5, POKE_CL: 0.8, SIDE_SP: 2.5 }; // タックルの振り分け（近づく速さ m/s・寄せる速さ・並走の速さ m/s）
  const LA = 6, LD_KICK = 4, LD_TRAP = 4, LD_TACKLE = 5, LD_BUMP = 4;
  const fb = (t) => { const B = st.rp ? st.rp.fr : st.buf; for (let i = B.length - 1; i >= 0 && B[i].t >= t; i--) if (B[i].t === t) return B[i]; return null; }; // リプレイ中は記録（全コマある）から先読み
  const bfs = (E) => { // E の1つ前と E のボールの速さ。無ければ null
    const F0 = fb(E - 2), F1 = fb(E - 1), F2 = fb(E);
    if (!F0 || !F1 || !F2) return null;
    const v1x = (F1.ball[0] - F0.ball[0]) / DT, v1z = (F1.ball[1] - F0.ball[1]) / DT, v2x = (F2.ball[0] - F1.ball[0]) / DT, v2z = (F2.ball[1] - F1.ball[1]) / DT;
    return { F1, F2, v2x, v2z, v2h: (F2.ball[2] - F1.ball[2]) / DT, s1: Math.hypot(v1x, v1z), s2: Math.hypot(v2x, v2z), dv: Math.hypot(v2x - v1x, v2z - v1z) };
  };
  const CW = { D: 8, AMP: 0.5, BACK: 0.2, SET: 0.03 }; // 当たりの強弱（見た目だけ）: 強さの差 D で ±1 に。動きの大きさ 1∓AMP・弱い側は半歩 BACK m 下がる・強い側は SET m 腰を落とす
  const cwd = (a, b) => clamp(((a.cw ?? 10) - (b.cw ?? 10)) / CW.D, -1, 1); // a が b より強いほど +
  const side = (k, bx, bz) => ((bz - k.z) * Math.cos(k.h) - (bx - k.x) * Math.sin(k.h) >= 0 ? 1 : -1); // 選手の体の右（+1）・左（-1）のどちらにボールがあるか
  function throwPose(p, v) { // スローイン: 両手で頭の上に構え、振りかぶり（後ろへ反る）→ 振り抜き（前へ）→ 戻る。見た目だけ（球は render/restartview.js の ball）
    const e = v.rise * (1 - v.rel); if (e <= 0.001) return;
    const az = 2.9 + 0.5 * v.wind - 1.4 * v.swing, ez = 0.3 + 0.9 * v.wind - 0.1 * v.swing;
    p.armL.rotation.z += (az - p.armL.rotation.z) * e; p.armR.rotation.z += (az - p.armR.rotation.z) * e;
    p.armL.rotation.x += (0.12 - p.armL.rotation.x) * e; p.armR.rotation.x += (-0.12 - p.armR.rotation.x) * e;
    p.elbL.rotation.z += (ez - p.elbL.rotation.z) * e; p.elbR.rotation.z += (ez - p.elbR.rotation.z) * e;
    p.body.rotation.z += (0.3 * v.wind - 0.28 * v.swing) * e; // 振りかぶりで反り・振り抜きで前へ
    p.kneeL.rotation.z -= 0.2 * v.wind * e; p.kneeR.rotation.z -= 0.2 * v.wind * e;
  }
  // 地上の蹴りは素材にする（左足は左右反転）（render/mocap.js）: PK（記録の SHOT の種類 2・PK戦）は 10/11、強いシュートは 09、ほかの地上のパスは 08。当てはまらなければ何もしない＝従来の蹴り
  function kickMocap(E, o, bi, k, bx, bz) {
    if (!mocap || k.hands || o.s2 < MC.PASS_V || o.F1.ball[2] - BALL_R > 0.15) return;
    const shot = st.log.find((e) => e[1] === EV.SHOT && e[3] === bi && Math.abs(e[0] - E) <= 2); // 記録の tick の次のコマで球が速くなる
    const pk = o.F1.half === 5 || shot?.[7] === 2, kind = pk ? ((k.look?.seed >>> 3) & 1 ? 'pkA' : 'pkB') : shot ? 'shot' : 'pass';
    if (kind === 'shot' && o.s2 < MC.SHOT_V) return;
    const why = (w) => { if (opt.kickLog) opt.kickLog(kind + ':' + w, bi, E); };
    why('cand');
    const rp0 = rview.plan(); if (!pk && rp0 && bi === rp0.taker) return why('restart'); // PK 以外の再開の蹴り（助走の見せ方がある）は従来
    const x = o.F1.xy[2 * bi], z = o.F1.xy[2 * bi + 1], h = o.F1.face ? o.F1.face[bi] : k.h, dir = Math.atan2(o.v2z, o.v2x);
    const lateral = -(bx - x) * Math.sin(h) + (bz - z) * Math.cos(h), ahead = (bx - x) * Math.cos(dir) + (bz - z) * Math.sin(dir);
    const left = lateral < -0.05; // 球が左の側なら左右反転して左足で蹴る
    if (ahead < (kind === 'pass' ? -0.2 : -0.05)) return why('behind');
    if (Math.abs(wrap(dir - h)) > (kind === 'pass' ? MC.PASS_A : pk ? 1.8 : 1.1)) return why('angle'); // 左足の側・球が後ろ・体の向きと大きく違う
    if (kind === 'pass') { // インサイドは立ち足で蹴る素材。走り抜けながらのパスは従来（足が滑る）
      const P = fb(E - 3), sp = P ? Math.hypot(x - P.xy[2 * bi], z - P.xy[2 * bi + 1]) / (2 * DT) : 9;
      if (sp > MC.PASS_SPD) return why('speed'); if (o.s2 >= MC.PASS_MAX) return why('fast');
    }
    why('use'); mocap.startKick(k, { kind, left, time: (E - 1) * DT, now: st.nowT, x, z, bx, bz, bh: Math.max(0, o.F1.ball[2] - BALL_R), dir });
  }
  // 素材の動きを従来の姿勢に重ねる（喜び・GK・守備・スローイン）。素材が合わない場面では何もしない。戻り値 = 使ったか
  const sm = (a, b, v) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  const KNOTS = { gkLow: [[0, 0], [0.27, 0.73], [0.55, 1.0], [0.75, 1.83]], gkHigh: [[0, 0], [0.23, 0.47], [0.45, 0.77], [0.75, 1.03]] }; // 姿勢の時刻 → 素材の時刻（秒）
  const warp = (K, t) => { let i = 1; while (i < K.length - 1 && K[i][0] < t) i++; const [a, x] = K[i - 1], [b, y] = K[i]; return x + (y - x) * clamp((t - a) / (b - a), 0, 1); };
  const CEL_CLIP = { slide: 'celebKnee', both: 'celebBoth', jump: 'celebJump' };
  function poseClip(p, spd) {
    const q = p.pose; if (!q || !(q.t > 0)) return false;
    if (q.type === 'celebrate') { // 止まってから（走って寄る間は従来）
      const c = CEL_CLIP[q.kind]; if (!c) return false;
      return mocap.clip(p, c, q.t, sm(0, 0.2, q.t) * (1 - sm(q.dur - 0.6, q.dur, q.t)) * (1 - sm(0.3, 1.5, spd)));
    }
    if (q.type === 'gkcatch' && q.hc !== 1) { // 低い球はかがんですくう。高い球は脚の踏み切りだけ（手は従来＝球に届く高さ）
      const low = q.hc === 0, c = low ? 'gkLow' : 'gkHigh';
      return mocap.clip(p, c, warp(KNOTS[c], q.t), (q.amt || 0) * (low ? 0.65 : 1), low ? 'all' : 'legs'); // 低い球は深く曲げすぎないように 0.65
    }
    const o = q.type === 'dive' && q.plan; // 体の近くで止めるシュート: 横への踏み込みの脚。腕は従来（球の高さに合わせる）。横っ飛びは素材が合わない
    if (o && !o.lateral && !o.miss && Math.abs(o.lat) >= 0.5 && o.hg < 1.4) return mocap.clip(p, 'gkSide', clamp(0.72 - (o.ta - q.t), 0.1, CLIP_SEC.gkSide), q.amt || 0, 'legs', o.sg < 0);
    return false;
  }
  // 守備の構え: 相手の保持者の近くで、ゆっくり動いているとき。上半身は素材・脚は従来の接地（腰を落として足を開く）
  function defendWeight(p, i, spd, own, adt) {
    if (i === 0 || i === 11) return;
    let t = 0;
    if (own >= 0 && (own < 11) !== (i < 11) && !p.pose && !p.kick && !p.downMotion && !p.mk) {
      const d = Math.hypot(pl[own].x - p.x, pl[own].z - p.z);
      t = (1 - sm(3, 4.5, d)) * (1 - sm(1.2, 2.2, spd));
    }
    p.mcD = (p.mcD || 0) + (t - (p.mcD || 0)) * (1 - Math.exp(-adt / (p.pose || p.kick ? 0.05 : 0.2)));
    p.crouch = 0.08 * p.mcD; p.wide = 0.07 * p.mcD;
  }
  function lookKick(E, early) { // early: 先読みのいちばん先（約0.25秒前）で、手で持つ GK の配球だけを知る（投げる腕の振りかぶり・パントで球を落とす時間をとる）
    const o = bfs(E); if (!o || o.dv <= 3.5 || o.s1 > 45 || o.s2 > 45) return; // 置き直し（再開・前後半）の移動は蹴りではない
    const h1 = o.F1.ball[2]; if (h1 > AP.H_HEAD) return; // 頭の高さはヘディング（lookAir）
    // 保持が続く間の球の跳ね（エンジンが球を貼る向きが飛ぶ）・受ける/奪う瞬間（足元へ移る）は蹴りではない（トラップ・タックルの動き・render/ballview.js）
    if (o.F2.own >= 0) return;
    const bx = o.F1.ball[0], bz = o.F1.ball[1]; let bi = -1, bd = 1.6 * 1.6;
    // 保持者がいればその選手。競り合い時に近い別人が蹴る誤検出を避ける。
    const holder = o.F1.own;
    for (let i = 0; i < 22; i++) { if (holder >= 0 && i !== holder) continue; const d = (o.F1.xy[2 * i] - bx) ** 2 + (o.F1.xy[2 * i + 1] - bz) ** 2; if (d < bd) { bd = d; bi = i; } }
    if (bi < 0 || pl[bi].pose || pl[bi].kick > 0) return;
    const rp0 = rview.plan(); if (rp0 && rp0.type === SP.THROW && bi === rp0.taker && Math.abs(E - rp0.fK) <= 2) return; // スローインの投げは、手を離れる動き（throwPose）
    const k = pl[bi];
    if (h1 > 0.85 && h1 > AP.H_CHEST * (k.look?.sy || 1)) return; // 胸の高さは胸で当てる（lookAir。腰の高さまでは足で蹴る＝高いボレー）
    kickMocap(E, o, bi, k, bx, bz);
    if (early) { if ((bi === 0 || bi === 11) && k.hands && !k.rel) { const punt = o.v2h > 2.5 || o.s2 > 17; k.rel = { time: (E - 1) * DT, t0: st.nowT, bx, bz, rh: punt ? 0.46 : 0.3, punt }; } return; }
    k.kickS = clamp(o.dv / 14, 0.55, 1.25); k.loft = clamp((o.v2h - 3) / 5, 0, 1) * (o.s2 > 1 ? 1 : 0);
    k.kick = 1; k.touch = 0;
    const h = o.F1.face ? o.F1.face[bi] : k.h;
    const lateral = -(bx - o.F1.xy[2 * bi]) * Math.sin(h) + (bz - o.F1.xy[2 * bi + 1]) * Math.cos(h);
    k.kickR = lateral >= 0 ? 1 : -1;
    k.strike = { time: (E - 1) * DT, bx, bz, bh: Math.max(0, o.F1.ball[2] - BALL_R), right: k.kickR > 0, // bh: 球の下端の高さ（描画の球は下端が地面に着く）
      short: o.s2 < 14 && o.v2h < 2.5 && !st.log.some(e => e[1] === EV.SHOT && e[3] === bi && Math.abs(e[0] - E) <= 1),
      dx: o.v2x / (o.s2 || 1), dz: o.v2z / (o.s2 || 1),
      hi: clamp((h1 - 0.3) / 0.75, 0, 1), side: clamp(Math.abs(lateral) / 0.45, 0, 1) }; // 浮いた球の高さ・横への遠さ（横向きのボレー。runPose）
    if ((bi === 0 || bi === 11) && k.hands) { // 手で持つ GK: 浮き球・遠くへはパントキック（手から落として蹴る）、地面へは転がす・投げる
      const punt = o.v2h > 2.5 || o.s2 > 17;
      if (!k.rel || Math.abs(k.rel.time - (E - 1) * DT) > 1e-6) k.rel = { time: (E - 1) * DT, t0: st.nowT, bx, bz, rh: punt ? 0.46 : 0.3, punt };
      if (punt) k.strike.bh = Math.max(0, k.rel.rh - BALL_R); else { k.kick = 0; k.strike = null; }
    }
  }
  function lookTrap(E) { // 飛んできたボールを受ける: ボールの高さで足の甲・太もも・胸
    const o = bfs(E); if (!o || o.s1 <= 3) return;
    const h = o.F2.own; if (h < 0 || h === o.F1.own || h === 0 || h === 11) return;
    const k = pl[h]; if (k.pose || k.strike) return;
    const hh = Math.max(o.F1.ball[2], o.F2.ball[2]);
    if (hh > AP.H_HEAD * (k.look?.sy || 1)) return; // 頭で受ける（lookAir）
    const type = hh > 0.9 ? 'trapC' : hh > 0.3 ? 'trapT' : 'trapF';
    pose(k, type, 0.4); k.pose.s = side(k, o.F2.ball[0], o.F2.ball[1]); k.kick = 0; k.touch = 0;
    if (type !== 'trapF') k.rcv = { part: type === 'trapC' ? 'chest' : 'thigh', s: k.pose.s, t: (E - 0.5) * DT, until: (E + 10) * DT }; // 球を胸・ももへ運んでから落とす（rcvPoint・render/ballview.js）
  }
  function lookTackle(E) { // 相手チームのボールになった → 近ければタックル。寄せる勢いで振り分ける（勢いよく詰めた: スライディング・並んで寄せた: 肩を入れる・それ以外: 足を出す）。奪われた側はよろめく（見た目だけ。tools/tacklescan.js で割合を確認）
    const F1 = fb(E - 1), F2 = fb(E); if (!F1 || !F2) return;
    const a = F2.own; let b = -1; for (let t = E - 1; t >= E - 3 && b < 0; t--) { const F = fb(t); if (F && F.own >= 0) b = F.own; }
    if (a < 0 || b < 0 || (a < 11) === (b < 11) || (pl[a].pose && pl[a].pose.type !== 'bump')) return; // ぶつかりの途中なら、タックルの動きへ置き換える
    const ax = F2.xy[2 * a], az = F2.xy[2 * a + 1], bx = F2.xy[2 * b], bz = F2.xy[2 * b + 1], d = Math.hypot(ax - bx, az - bz);
    if (d >= 1.8) return;
    const F0 = fb(E - 3) || F1, k = (F0 === F1 ? 1 : 3) * DT, sa = Math.hypot(ax - F0.xy[2 * a], az - F0.xy[2 * a + 1]) / k, sb = Math.hypot(bx - F0.xy[2 * b], bz - F0.xy[2 * b + 1]) / k, cl = (Math.hypot(F0.xy[2 * a] - F0.xy[2 * b], F0.xy[2 * a + 1] - F0.xy[2 * b + 1]) - d) / k; // 寄せる速さ・奪われる側の速さ・近づく速さ
    const kind = a % 11 === 0 ? 'tackle' : cl >= TK.SLIDE_CL && sa >= TK.SLIDE_SP ? 'tackle' : cl < TK.POKE_CL && sb >= TK.SIDE_SP ? 'tkShoulder' : 'tkStand';
    pose(pl[a], kind, kind === 'tackle' ? 0.55 : 0.5); pl[a].pose.s = side(pl[a], bx, bz); if (kind === 'tkShoulder') pl[a].pose.g = cwd(pl[a], pl[b]);
    if ((!pl[b].pose || pl[b].pose.type === 'bump') && !gone(pl[b])) { pose(pl[b], 'stagger', 0.6); pl[b].pose.s = side(pl[b], ax, az); pl[b].pose.pw = clamp(0.45 + cl / 7, 0.45, 1); pl[b].pose.g = cwd(pl[b], pl[a]); } // 奪われた側: 当たりの強さに合わせて後ろへ反り、腕を広げて足を踏み換える
  }
  function lookBump(E) { // 体のぶつかり: 相手チームの外野手どうしが 0.75m 以内へ速く寄る → 当たる側へ体を預け、反動で離れる（エンジンの接触の記録は無いので、位置から見た目だけ）
    const F1 = fb(E - 1), F2 = fb(E); if (!F1 || !F2) return;
    for (let i = 1; i < 11; i++) {
      const a = pl[i]; if (a.pose) continue;
      const ax = F2.xy[2 * i], az = F2.xy[2 * i + 1], px = F1.xy[2 * i], pz = F1.xy[2 * i + 1];
      for (let j = 12; j < 22; j++) {
        const b = pl[j]; if (b.pose) continue;
        const d2 = Math.hypot(ax - F2.xy[2 * j], az - F2.xy[2 * j + 1]);
        if (d2 > 0.75) continue;
        const d1 = Math.hypot(px - F1.xy[2 * j], pz - F1.xy[2 * j + 1]);
        if ((d1 - d2) / DT < 1.5) continue;
        const sa = side(a, F2.xy[2 * j], F2.xy[2 * j + 1]), sb = side(b, ax, az);
        pose(a, 'bump', 0.4); a.pose.s = sa; a.pose.g = cwd(a, b); pose(b, 'bump', 0.4); b.pose.s = sb; b.pose.g = cwd(b, a);
      }
    }
  }
  function lookGK(E) { // GK がシュート以外の球を手で捕る（姿勢 gkcatch）・はじく（gkpunch）。シュートの飛びつき中は出さない
    const F1 = fb(E - 1), F2 = fb(E); if (!F1 || !F2) return;
    const gi = F2.own;
    if ((gi === 0 || gi === 11) && F1.own < 0 && !pl[gi].pose && gkHandsAt(gi, E, F2.xy)) {
      const h = Math.max(F1.ball[2], (fb(E - 2) || F1).ball[2]);
      pose(pl[gi], 'gkcatch', 0.75); pl[gi].pose.hc = h > 1.65 ? 2 : h > 0.75 ? 1 : 0; return;
    }
    const o = bfs(E); if (!o || o.dv <= 3.5 || o.F1.own >= 0 || o.F2.own >= 0 || o.F1.ball[2] <= 0.9) return;
    for (const g of [0, 11]) {
      if (pl[g].pose || Math.hypot(o.F1.xy[2 * g] - o.F1.ball[0], o.F1.xy[2 * g + 1] - o.F1.ball[1]) > 2.2 || !gkHandsAt(g, E, o.F1.xy)) continue;
      if (st.log.some((e) => e[1] === EV.SAVE && e[3] === g && Math.abs(e[0] - E) <= 2)) continue; // シュートは飛びつき
      pose(pl[g], 'gkpunch', 0.6); return;
    }
  }
  function lookAir(E) { // 空中の球を本当に触ったときだけ（render/airplay.js）: ヘディング（跳ぶ・立ったまま・かがむ）・胸で当てる・頭で受ける・競り合い（両チームの1人ずつ）
    const F1 = fb(E - 1), F2 = fb(E), o = airTouch(fb(E - 2), F1, F2, (i) => pl[i].look?.sy || 1); if (!o) return;
    const X = o.trap ? F2.xy : F1.xy; let avoid;
    for (const r of o.list) {
      r.avoid = avoid; r.of = r.role === 'rival' ? o.list[0].i : -1;
      const p = pl[r.i]; if (gone(p) || (p.pose && p.pose.type !== 'bump') || (p.strike && st.nowT < p.strike.time + 0.1)) continue; // ぶつかりの途中でも跳ぶ
      const A = planAir(o, r, { x: X[2 * r.i], z: X[2 * r.i + 1], h: p.h, sy: p.look?.sy || 1, sx: p.look?.sx || 1 }, st.nowT);
      p.pose = { type: 'air', t: 0, dur: A.dur, s: 0, air: A, fw0: p.fw && p.fw[7] < 2.5 ? Float32Array.from(p.fw) : null, x0: p.x, z0: p.z }; p.kick = 0; p.touch = 0; avoid = A.th;
      if (r.role === 'trap') p.rcv = { part: 'head', t: o.tc, until: o.tc + 0.5 };
    }
  }
  // 胸・もも・頭で受ける球の当たる所（いまの姿勢の体の前）。render/ballview.js が球をここへ運んでから落とし、落ちる間は体の部分（球）の外に保つ。
  // 返す [x, z, 球の中心の高さ（エンジンの基準）, 跳ね返る上向きの速さ, 部分の中心 x, z, 高さ（同じ基準）, 部分の中心と球の中心の最小の距離]
  function rcvPoint(p) {
    const r = p.rcv, sx = p.look?.sx || 1; p.root.updateWorldMatrix(true, true);
    let pop, rmin;
    if (r.part === 'head') { // 額〜顔の前（頭の中心から少し下・球の側）
      headAt(p, rcvV); rcvC.copy(rcvV); rmin = AP.HEAD_R * sx;
      const bs = bview.state; let a = Math.atan2(bs.y - rcvV.z, bs.x - rcvV.x); a = p.h + clamp(wrap(a - p.h), -1, 1);
      rcvN.set(Math.cos(a) * 0.98, -0.2, Math.sin(a) * 0.98).multiplyScalar(rmin); pop = 0.9;
    } else if (r.part === 'chest') { // 胸の上のほうの前
      p.chest.localToWorld(rcvV.set(0.12, 0.3, 0)); p.chest.localToWorld(rcvC.set(0, 0.3, 0)); rmin = 0.13 * sx + BR;
      rcvN.set(1, 0, 0).transformDirection(p.chest.matrixWorld).multiplyScalar(BR); pop = 0.15;
    } else { // 上げたももの上
      const leg = r.s > 0 ? p.legR : p.legL; leg.localToWorld(rcvV.set(0.075, -0.24, 0)); leg.localToWorld(rcvC.set(0, -0.24, 0)); rmin = 0.08 * sx + BR;
      rcvN.set(1, 0, 0).transformDirection(leg.matrixWorld).multiplyScalar(BR); pop = 0.7;
    }
    rcvV.add(rcvN);
    const lift = BR - BALL_R; // 描画の球の中心 → エンジンの基準の高さ
    return [rcvV.x, rcvV.z, rcvV.y - lift, pop, rcvC.x, rcvC.z, rcvC.y - lift, rmin];
  }
  // 1コマ描く。prev・cur = 20Hz の試合のコマ（frame()）、u = その間の割合（0〜1）、dt = 実時間の秒、sp = 再生の速さの倍率
  function draw(prev, cur, u, dt, sp, rp) { // rp: リプレイ中（イベント・検出・記録は使わない）
    showAttack(cur.half);
    resize();
    const sdt = Math.min(dt, 0.1), span = Math.max(1, cur.t - prev.t) * DT; // 2つのコマの間の秒（ビューアは1tick・ゲーム本体は数tick〜早送りで大きく飛ぶ）
    const tick = lerp(prev.t, cur.t, u), clock = animation.step(tick), adt = clock.dt, wholeTick = Math.floor(tick);
    showLineup(tick);
    const skipDown = clock.reset || span >= .3 || adt >= .3;
    if (clock.reset || span >= 1) cele.stop(); // 早送り・飛ばしたときは出さない
    else cele.step(sdt);
    // 喜び終わるまで試合を進めないよう、画面側へ知らせる（観戦の「短め」が先へ飛ぶと、始まる前に消える。SHO 2026-12-26）
    if (!rp && cele.busy !== celeOn) { celeOn = cele.busy; opt.onCelebrate?.(celeOn); }
    if (clock.reset) { for (const p of pl) { feet.reset(p); p.pose = p.next = null; p.kick = 0; p.touch = 0; p.rel = null; p.rcv = null; mocap?.reset(p); if (p.smile) face(p, 0, 0); } st.lastT = -1; bview.reset(); rview.reset(); }
    // 描画する前に先読み動作を用意し、表示tickに接触を合わせる。
    if (wholeTick !== st.lastT) {
      if (span < 0.2 && st.lastT >= 0 && wholeTick - st.lastT <= 3) {
        st.nowT = tick * DT;
        for (let c = st.lastT + 1; c <= wholeTick; c++) { lookKick(c + LA - 1, true); lookKick(c + LD_KICK); lookTrap(c + LD_TRAP); lookGK(c + LD_TACKLE); lookTackle(c + LD_TACKLE); lookAir(c + LD_TACKLE); lookBump(c + LD_BUMP); }
      }
      st.lastT = wholeTick;
    }
    for (const gi of [0, 11]) { // GK が持つ・手で持つ（保持の始まりに決める。見た目だけ）
      const g = pl[gi];
      if (cur.own === gi) { if (!g.holding) { g.holding = true; g.hands = gkHandsAt(gi, cur.t, cur.xy); } }
      else { g.holding = false; g.hands = false; }
      if (g.rel && tick * DT > g.rel.time + 0.45) g.rel = null;
    }
    if (cur.own >= 0) st.lastTeam = team(cur.own);
    const bx0 = lerp(prev.ball[0], cur.ball[0], u), bz0 = lerp(prev.ball[1], cur.ball[1], u), bh0 = Math.max(0, lerp(prev.ball[2], cur.ball[2], u));
    shotBall.set(bx0, Math.max(0, bh0 - BALL_R) + BR, bz0); // 描画の球の中心（下端が地面）
    gkRefine();
    // 再開の見せ方の計画（中断の始まり〜蹴るまで。細かく進めているときだけ）
    const rplan = !rp && !clock.reset && span < 0.2 && adt < 0.3 ? rview.track(st.log, cur, fb) : (rview.reset(), null);
    if (rplan && rplan.taker >= 0) { const k = rplan.taker; rview.runup(rplan, tick * DT, sdt, lerp(prev.xy[2 * k], cur.xy[2 * k], u), lerp(prev.xy[2 * k + 1], cur.xy[2 * k + 1], u)); }
    // 選手
    const pkR = cur.half === 5 ? pkRoles(cur.xy, cur.t, ...lastPkKicks(st.log, cur.t), prev.xy) : null; // PK戦の役（B48）
    for (let i = 0; i < 22; i++) {
      const p = pl[i], x0 = prev.xy[2 * i], y0 = prev.xy[2 * i + 1], x1 = cur.xy[2 * i], y1 = cur.xy[2 * i + 1];
      let x = lerp(x0, x1, u), z = lerp(y0, y1, u), vx = (x1 - x0) / span, vz = (y1 - y0) / span, spd = Math.hypot(vx, vz), offB = 0;
      if (rplan && (i === rplan.taker || i === rplan.fadeI)) { // 蹴る人の助走（見た目の位置を後ろへずらす。エンジンの位置・蹴る瞬間は変わらない）
        const o = i === rplan.taker ? rplan.O : rplan.fadeO;
        if (o > 0) { x += rplan.backX * o; z += rplan.backZ * o; offB = o > 0.02 ? 1 : 0; }
        if (i === rplan.taker) { const w = rplan.w || 0, dw = rplan.dw || 0; x += rplan.shiftX * w; z += rplan.shiftZ * w; if (w > 0.6 && tick * DT < rplan.tKick - 0.05) offB = 1; vx += rplan.backX * rplan.dO + rplan.shiftX * dw; vz += rplan.backZ * rplan.dO + rplan.shiftZ * dw; spd = Math.hypot(vx, vz); }
      }
      const cp = rp ? null : cele.place(i, x, z);
      if (cp) { x = cp.x; z = cp.z; vx = cp.vx; vz = cp.vz; spd = cp.spd; }
      p.x = x; p.z = z; p.spd = spd; p.vx = vx; p.vz = vz;
      if (p.strike && tick * DT > p.strike.time + 0.24) { p.strike = null; p.kick = 0; }
      let ht = p.h;
      if (cur.face && prev.face) { const d = wrap(cur.face[i] - prev.face[i]); ht = prev.face[i] + d * u; } else if (spd > 0.6) ht = Math.atan2(vz, vx);
      if (offB) ht = Math.atan2(rplan.ry - z, rplan.rx - x); // 助走の間は球を見る
      else if (rplan && rplan.type === SP.THROW && i === rplan.taker && rplan.rise >= 0) ht = Math.atan2(rplan.ry > 0 ? -1 : 1, -x * 0.02); // スローインはピッチの内側（わずかに中央寄り）を向いて構える（エンジンの向きはラインに沿う）
      if (cur.half === 5) ht = pkHeading(i, pkR, cur.xy, cur.ball, x, z); // PK戦は engine が体の向き（F_FACE）を更新しない（stepPK）ので、描画側で決める（B48）
      if (cp && cp.h !== null) ht = cp.h;
      const h0 = p.h;
      if (!p.hSet || clock.reset) { p.h = ht; p.hSet = true; } else if (p.pose && p.pose.plan) p.h = p.pose.plan.h0; else p.h += wrap(ht - p.h) * (1 - Math.exp(-Math.min(8, adt * 14))); // 飛びつき中は向きを変えない
      if (adt > 0) p.om += (clamp(wrap(p.h - h0) / adt, -8, 8) - p.om) * (1 - Math.exp(-adt * 12)); // 曲がるとき体を内側へ傾ける
      p.root.position.set(x, 0, z);
      p.root.rotation.y = -p.h;
      mocap?.restore(p);
      const down = downAt(prev, cur, u, i);
      if (down) { p.pose = p.next = null; p.kick = 0; p.touch = 0; feet.reset(p); if (p.smile) face(p, 0, 0); }
      runPose(p, down ? 0 : spd, adt, 1, false, down ? 0 : vx * Math.cos(p.h) + vz * Math.sin(p.h), down ? 0 : -vx * Math.sin(p.h) + vz * Math.cos(p.h), sdt, tick * DT);
      if (rplan && rplan.type === SP.THROW && i === rplan.taker && !down) throwPose(p, rview.throwVals(rplan, tick * DT));
      const canPlant = down || p.downMotion ? updateDownPose(p, i, !!down, tick, skipDown) : true;
      if (mocap) defendWeight(p, i, spd, cur.own, adt);
      const bs0 = bview.state; // 首は描画の球（直前の描画位置）を見る
      lookHead(p, bs0.ok ? bs0.x : bx0, bs0.ok ? bs0.y : bz0, bs0.ok ? bs0.h : bh0, cur.scn ? cur.scn[i] : 0, i === cur.own, adt, 1, tick);
      if (i === 0 || i === 11) gkPose(p, i, tick * DT, adt, vx * Math.cos(p.h) + vz * Math.sin(p.h), -vx * Math.sin(p.h) + vz * Math.cos(p.h), cur.own >= 0 ? team(cur.own) !== team(i) : st.lastTeam >= 0 && st.lastTeam !== team(i));
      if (JT >= 1 && canPlant) feet.update(p, { vx, vz, speed: spd, time: tick * DT, radius: BR });
      if (JT >= 1 && p.pose && p.pose.plantW > 0.01) feet.plant(p, p.pose.fw0, p.pose.plantW);
      // 素材の走り・シュート: ほかの動きが無いときに重ねる（ドリブル中・GK の構え・再開の蹴る人・喜びの移動は従来）
      let used = mocap ? mocap.apply(p, { time: tick * DT, dt: adt, spd, vf: vx * Math.cos(p.h) + vz * Math.sin(p.h),
        blocked: !!(p.pose || p.downMotion || p.kick > 0 || p.tap || p.touch > 0 || offB || cp || i === cur.own || p.holding || p.rdy > 0.05 || p.crouch > 0.02 || (rplan && i === rplan.taker)),
        dropKick: !!((p.pose && p.pose.type !== 'bump') || p.downMotion || (cp && p.pose)) }) : false; // 軽い接触（bump）では蹴りを止めない
      if (mocap && !down) {
        if (poseClip(p, spd)) used = true;
        if (p.mcD > 0.01) { const T2 = 3, u2 = (tick * DT + p.ph0) % (2 * T2); if (mocap.clip(p, 'defend', u2 < T2 ? u2 : 2 * T2 - u2, p.mcD * 0.5, 'upper')) used = true; } // 往復で繰り返す
        if (rplan && rplan.type === SP.THROW && i === rplan.taker) { const tv = rview.throwVals(rplan, tick * DT); if (mocap.clip(p, 'throwIn', 1.0 + tick * DT - rplan.tKick, tv.rise * (1 - tv.rel), 'legs')) used = true; }
      }
      if (used || p.pose || p.downMotion || i === 0 || i === 11) groundFigure(p); // 姿勢で地面より下へ行く所があれば持ち上げる（render/ground.js）
    }
    // ボール（描画の位置は render/ballview.js: 保持中は足元でなめらかに・歩調に合わせたタッチ、受ける・離れるはつなぐ。自由な球はエンジンの位置）。
    // 高さ bh はエンジンと同じ基準（球の中心。地面で BALL_R）。描画の球は下端を地面に着ける（中心 = bh − BALL_R + BR）
    // 置き直し（再開・前後半。1tick に 45m/s を超えて動く）は補間せず、置いた先を描く（途中を飛ばない）
    const tp = Math.hypot(cur.ball[0] - prev.ball[0], cur.ball[1] - prev.ball[1]) > 45 * span, ub = tp ? 1 : u;
    const ebx = lerp(prev.ball[0], cur.ball[0], ub), ebz = lerp(prev.ball[1], cur.ball[1], ub), ebh = Math.max(BALL_R, lerp(prev.ball[2], cur.ball[2], ub));
    const evx = (cur.ball[0] - prev.ball[0]) / span, evz = (cur.ball[1] - prev.ball[1]) / span, evh = (cur.ball[2] - prev.ball[2]) / span;
    if (Math.hypot(evx, evz) > 2 && !st.gb) st.bvv = [evx, evz, evh]; // ゴール直前の速さを覚えておく（ネットへ入れる向き・速さ）
    for (let i = 0; i < 22; i++) { const p = pl[i]; if (p.rcv && tick * DT > (i === cur.own ? p.rcv.until : p.rcv.t + 0.15)) p.rcv = null; p.rcvAt = p.rcv && i === cur.own ? rcvPoint(p) : null; } // 胸・もも・頭で受ける球の当たる所
    let ro = null; // 再開の演出の球（中断中の置き直し・スローインの頭上）。無ければ通常の描画
    if (rplan && rplan.taker >= 0) { const tk = pl[rplan.taker]; ro = rview.ball(rplan, tick * DT, adt, { bs: bview.state, ex: ebx, ey: ebz, tx: tk.x, tz: tk.z, th: tk.h, lift: BR - BALL_R, BALL_R }); }
    const bv = ro ? bview.place(ebx, ebz, ebh, ro.x, ro.y, ro.h) : bview.update(ebx, ebz, ebh, cur.ball[0], cur.ball[1], cur.own, pl, (i) => (i < 11 ? 0 : 1), adt, tick * DT, !clock.reset && span < 0.2 && adt < 0.3);
    if (bv.tap >= 0) { const k = pl[bv.tap]; if (JT >= 1) k.tap = { t0: tick * DT, dur: BV.TAP, right: true, b: bview.state }; else { k.touch = 0.2; k.touchR = 1; } } // ドリブルのタッチ（足を球の後ろへ。低画質は脚を前へ出す 0.2秒の動き）
    let bx = bv.x, bz = bv.y, bh = bv.h, bvx = bv.vx, bvz = bv.vy;
    if (rp && st.rp && !st.rp.gbs && st.rp.tr >= st.rp.goalT) { st.rp.gbs = 1; startGoalBall(bx >= 0 ? 1 : -1, bx, bz, bh - BALL_R, st.bvv || [0, 0, 0]); } // リプレイでも、ゴールの時刻にネットへ入れる
    if (st.gb) { stepGoalBall(sdt, ebx); if (st.gb) { bx = st.gb.x; bz = st.gb.z; bh = st.gb.h + BALL_R; bvx = st.gb.vx; bvz = st.gb.vz; } else bview.reset(); }
    st.bx = bx; st.bz = bz; st.bh = bh;
    stepNets(sdt);
    ball.position.set(bx, bh - BALL_R + BR, bz);
    let hd = !st.gb ? gkHeld(bx, bz, bh - BALL_R + BR, u >= 1 ? cur.own : prev.own, tick) : null;
    if (!hd && !st.gb) hd = gkHands(bx, bz, bh - BALL_R + BR, cur.own, tick * DT);
    if (hd) ball.position.set(hd[0], hd[1], hd[2]);
    const bs = Math.hypot(bvx, bvz);
    if (!bsp.step(rp ? st.rp.fr : st.buf, cur.t, ball.position.x, ball.position.z, ball.position.y, !!hd, adt) && bs > 0.05) { v3.set(bvz, 0, -bvx).normalize(); ball.rotateOnWorldAxis(v3, bs * adt / BR); } // 回転のある球は回転で回す（無ければ従来の転がり）
    if (rp) xfx.clear(); // リプレイには出さない
    else { xfx.step(ball.position.x, ball.position.y, ball.position.z, tick * DT, sdt); const st0 = bsp.tail(); if (st0 && xfx.mesh.visible) st0.visible = false; } // 発動中は回転の尾を虹色の帯に置き換える
    ballBlob.position.set(hd ? hd[0] : bx, 0.035, hd ? hd[2] : bz);
    ballBlob.scale.setScalar(0.35 * (1 + (bh - BALL_R) * 0.12));
    // エンジンのイベント（ゴール・セーブ・ファウル・カード）に合わせた動き。再生のコマの時刻に達したら出す
    while (!rp && st.evq.length && st.evq[0][0] <= (st.evq[0][1] === EV.GOAL || st.evq[0][1] === EV.PKK ? wholeTick : cur.t + (st.evq[0][1] === EV.SAVE ? 4 : 0))) {
      const e = st.evq.shift();
      if (cur.t - e[0] > 40) continue; // 古いイベント（途中から3Dにしたとき・早送りで過ぎたもの）は出さない
      if (e[1] === EV.RESTART) { // 再開（e[2]=種類・e[3]=蹴る人）。投げ入れは両手で頭の上、コーナー・フリーキック・PKはゴール裏のカメラ、審判は近くへ
        if (e[2] === SP.CORNER) st.auto = { id: 'goal', until: cur.t + 150, who: -1 };
        else if (e[2] === SP.PEN || e[2] === SP.DFK) st.auto = { id: 'goal', until: cur.t + 200, who: -1 };
        ref.tx = clamp(bx + 4, -HL + 2, HL - 2); ref.tz = clamp(bz + (bz > 0 ? -4 : 4), -HW - 1, HW + 1); ref.hold = 3;
      }
      if (e[1] === EV.SHOT) { st.auto = { id: 'goal', until: cur.t + 50, who: -1 }; shotGK(e, tick); }
      if (e[1] === EV.GOAL) { startGoalBall(st.bx >= 0 ? 1 : -1, st.bx, st.bz, st.bh - BALL_R, st.bvv || [0, 0, 0]); st.lastGoal = e[0]; st.rpWait = CEL_DELAY + CEL_S + 0.2; if (opt.onGoal) opt.onGoal(e[0]); }
      if (e[1] === EV.PKK && e[4] === 1) startGoalBall(st.bx >= 0 ? 1 : -1, st.bx, st.bz, st.bh - BALL_R, st.bvv || [0, 0, 0]); // PK戦のゴールは EV.GOAL が無い（engine/pk.js は EV.PKK の結果 1 だけ）。球がライン上で止まって見えないよう、ネットへ入れる（B46。見た目だけ）
      if (e[1] === EV.GOAL && e[3] >= 0) st.auto = { id: 'chase', until: cur.t + 90, who: e[3] };
      if (e[1] === EV.GOAL) { // 得点の側は近くの味方が一緒に喜び、相手は落ち込む。観客席も揺れる
        st.cheer = 5;
        const scorer = !e[5] ? pl[e[3]] : null;
        if (scorer) { pose(scorer, 'celebrate', CEL_S); scorer.pose.scorer = true; scorer.pose.kind = ['slide', 'both', 'jump'][(scorer.look.seed >>> 5) % 3]; scorer.pose.t = -(CEL_DELAY + 1.9); } // 角まで走ってから喜ぶ（3種。選手ごとに決まる）
        const gp = e[3] >= 0 ? pl[e[3]] : { x: bx, z: bz }, mates = [], opp = [], turnTo = (p) => clamp(-wrap(Math.atan2(gp.z - p.z, gp.x - p.x) - p.h), -1, 1);
        const asst = !e[5] && e[4] >= 0 && e[4] !== e[3] ? pl[e[4]] : null; // アシストした選手は、得点者を指す
        if (asst && !gone(asst) && !asst.pose) { pose(asst, 'celebrate', CEL_S - 2.4); asst.pose.t = -(CEL_DELAY + 2.4); asst.pose.kind = 'both'; asst.pose.turn = turnTo(asst); }
        for (let i = 0; i < 22; i++) { if (pl[i] === scorer || pl[i] === asst || gone(pl[i])) continue; const d = Math.hypot(pl[i].x - gp.x, pl[i].z - gp.z); ((i < 11 ? 0 : 1) === e[2] ? mates : opp).push([d, i]); }
        mates.sort((a, b) => a[0] - b[0]);
        for (const [d, i] of mates.slice(0, 5)) if (d < 45 && !pl[i].pose) {
          const p = pl[i], seed = p.look.seed;
          pose(p, 'celebrate', 1.7 + (seed % 3) * .12);
          p.pose.t = -(CEL_DELAY + 2.1) - ((seed >>> 8) % 5) * .1;
          p.pose.turn = turnTo(p);
          p.pose.kind = ['open', 'both', 'jump'][(seed >>> 3) % 3]; // 得点者を囲んで、抱きに行く・両手を上げる・跳ぶ
        }
        for (const [d, i] of opp) if (!gone(pl[i])) { const q = pl[i], gk = i % 11 === 0, dive = q.pose?.type === 'dive' ? q.pose : null; pose(q, 'sad', CEL_S - (q.look.seed % 3) * .15); q.pose.kind = gk ? 'slap' : ['knees', 'down', 'head', 'hip'][(q.look.seed >>> 6) % 4]; q.pose.t = -CEL_DELAY - (q.look.seed % 5) * .08; if (dive) { q.next = q.pose; q.pose = dive; } } // 飛びつき中の GK は、倒れ込みを最後まで見せてから落胆する // 失点側: 膝に手・膝をつく・頭を抱える・手を腰。GK はピッチを叩く
        if (scorer && span < 0.2) cele.start(e[3], mates.filter(([d]) => d < 45).slice(0, 5).map(([, i]) => i).concat(asst && !gone(asst) && !mates.slice(0, 5).some(([, i]) => i === e[4]) ? [e[4]] : []).filter((i) => i % 11 !== 0), opp.map(([, i]) => i), pl.map((p) => [p.x, p.z]));
      }
      else if (e[1] === EV.SAVE && pl[e[3]].pose && pl[e[3]].pose.plan) { /* 飛びつきは SHOT で始まっている */ }
      else if (e[1] === EV.SAVE) { const F = fb(e[0]); pose(pl[e[3]], 'dive', 1.2, F ? { bx: F.ball[0], bz: F.ball[1] } : { bx, bz }); }
      else if (e[1] === EV.FOUL) { if(!cur.dn)pose(pl[e[4]], 'fall', 2.2); if (!pl[e[3]].pose) pose(pl[e[3]], 'sorry', 1.8); ref.tx = e[5] + 1.5; ref.tz = e[6] + 3; ref.hold = 4; if (e[7]) ref.sig = 2.2; }
      else if (e[1] === EV.OFFSIDE) { ref.sig = 2.4; ref.tx = e[4] + 1.5; ref.tz = e[5] + 3; ref.hold = 4; }
      else if (e[1] === EV.CARD) { ref.card = e[4] === 1 ? 2.4 : -2.4; cardM.color.set(e[4] === 1 ? '#ffd60a' : '#e5231b'); ref.hold = 4; const q = pl[e[3]]; ref.tx = q.x + 1.2; ref.tz = q.z + 2; }
    }
    if (rp) { // リプレイ中も、GKはシュートに反応する（v46 まではここが無く、得点のリプレイではGKが棒立ちだった）
      for (const e of st.log) if (e[0] > st.rp.evT && e[0] <= cur.t) { if (e[1] === EV.SHOT) shotGK(e, tick); }
      st.rp.evT = Math.max(st.rp.evT, cur.t);
    }
    for (const e of st.log) if (e[1] === EV.GOAL && e[0] > cur.t && e[0] <= cur.t + 8) gkOwnGoal(e, tick);
    // 審判
    if (ref.hold > 0) ref.hold -= sdt; else { ref.tx = clamp(bx * 0.95 - 6, -HL + 4, HL - 4); ref.tz = clamp(bz * 0.8 + 9, -HW + 2, HW - 2); }
    { const dx = ref.tx - ref.px, dz = ref.tz - ref.pz, d = Math.hypot(dx, dz), step = Math.min(d, 6.5 * sdt * Math.min(sp, 3));
      let rv = 0; if (d > 0.05) { ref.px += dx / d * step; ref.pz += dz / d * step; rv = step / Math.max(1e-3, sdt * Math.min(sp, 3)); }
      const ht = Math.atan2(bz - ref.pz, bx - ref.px); ref.h = ref.hSet ? ref.h + wrap(ht - ref.h) * (1 - Math.exp(-Math.min(8, sdt * 6))) : ht; ref.hSet = true;
      ref.root.position.set(ref.px, 0, ref.pz); ref.root.rotation.y = -ref.h;
      if (ref.card !== 0) { ref.card -= Math.sign(ref.card) * sdt; if (Math.abs(ref.card) < 0.05) ref.card = 0; }
      if (ref.sig > 0) ref.sig -= sdt;
      cardMesh.visible = ref.card !== 0; if (ref.card) { ref.pose = null; }
      mocap?.restore(ref);
      runPose(ref, rv, adt, 1, ref.card !== 0 || ref.sig > 0);
      // カードの掲げ方は素材（右手に左右反転）。肘が曲げられる画質だけ。合図の腕は従来
      const el = 2.4 - Math.abs(ref.card), mcCard = !!(mocap && JT >= 2 && ref.card && mocap.clip(ref, 'card', 0.3 + el, sm(0, 0.3, el) * sm(0, 0.3, Math.abs(ref.card)), 'upper', true));
      const hand = mcCard ? ref.elbR : ref.armR;
      if (cardMesh.parent !== hand) hand.add(cardMesh);
      cardMesh.position.set(0, mcCard ? -DIM.foreArm - 0.14 : -0.55, 0);
    }
    // 目線の選手
    if (!rp) st.curT = cur.t;
    st.focus = st.sel >= 0 ? st.sel : cur.own >= 0 ? cur.own : st.focus;
    if (st.cam === 'auto' && st.auto && st.auto.who >= 0 && cur.t < st.auto.until) st.focus = st.auto.who;
    const holder = u >= 1 ? cur.own : prev.own;
    markR.visible = holder >= 0;
    if (markR.visible) markR.position.set(pl[holder].x, 0.05, pl[holder].z);
    pickR.visible = st.sel >= 0 && (!opt.pickCameraTargetOnly || !st.rp);
    if (pickR.visible) pickR.position.set(pl[st.sel].x, 0.05, pl[st.sel].z);
    heroMark.update(st.rp ? null : pl[st.hero]); // リプレイ中は出場者が違うことがあるので出さない
    // カメラ
    const kk = st.snap ? 1 : 1 - Math.exp(-sdt / 0.35);
    st.Ts.x += (clamp(bx, -(HL - 10), HL - 10) - st.Ts.x) * kk;
    st.Ts.z += (bz - st.Ts.z) * kk;
    if (bx > 9) st.end = 1; else if (bx < -9) st.end = -1;
    const cfg = camCfg(), me = pl[st.focus];
    const r = cfg.rig(st.Ts, { end: st.end, me: { x: me.x, z: me.z, h: me.h } });
    let px = r.px, py = r.py, pz = r.pz, lx = r.lx, ly = r.ly, lz = r.lz, fov = r.fov;
    if (cfg.fp) { // 一人称: ドラッグで首を振り、ピンチで画角
      let dx = lx - px, dy = ly - py, dz = lz - pz;
      const hl = Math.hypot(dx, dz) || 1, a = st.uYaw, ca = Math.cos(a), sa = Math.sin(a);
      const e = clamp(Math.atan2(dy, hl) + st.uPitch, -0.9, 0.9), len = Math.hypot(hl, dy);
      const nx = dx * ca + dz * sa, nz = -dx * sa + dz * ca, nh = Math.hypot(nx, nz) || 1;
      dx = nx / nh * len * Math.cos(e); dz = nz / nh * len * Math.cos(e); dy = len * Math.sin(e);
      lx = px + dx; ly = py + dy; lz = pz + dz;
      fov = clamp(fov / st.uZoom, 18, 110);
    } else { // 三人称: 見る点を中心にドラッグで回り、ピンチで寄る・引く
      let dx = px - lx, dy = py - ly, dz = pz - lz;
      const hl = Math.hypot(dx, dz) || 1, a = st.uYaw, ca = Math.cos(a), sa = Math.sin(a);
      const e = clamp(Math.atan2(dy, hl) + st.uPitch, 0.04, 1.5), len = Math.hypot(hl, dy) * clamp(1.55 / cam.aspect, 1, 2.2) / st.uZoom;
      const nx = dx * ca + dz * sa, nz = -dx * sa + dz * ca, nh = Math.hypot(nx, nz) || 1;
      const place = (el) => { cq[0] = lx + nx / nh * len * Math.cos(el); cq[1] = Math.max(0.9, ly + len * Math.sin(el)); cq[2] = lz + nz / nh * len * Math.cos(el); return cq; };
      place(e);
      // B118: カメラが観客席・屋根・校舎の中に入る、または見る点・ボールへの視線が遮られるなら、見る点を中心に必要な分だけ上へ回す（指で上へ払う・引く・回すと起きていた）
      if (venue && venue.occH && camBlocked(cq, lx, ly, lz, bx, bh, bz)) {
        let lo = e, hi = 1.5;
        for (let k = 0; k < 8; k++) { const mid = (lo + hi) / 2; if (camBlocked(place(mid), lx, ly, lz, bx, bh, bz)) lo = mid; else hi = mid; }
        place(hi);
      }
      px = cq[0]; py = cq[1]; pz = cq[2];
    }
    const cc = cfg.fp ? null : rp ? replayClose(bx, bz) : cele.camera() || liveClose(cur.t, sdt, bx, bz);
    if (cc) ({ px, py, pz, lx, ly, lz, fov } = cc);
    if (cc && cc.id !== st.celId) st.snap = true; // カットの切り替えは一気に
    if (!cc && st.celId) st.snap = true;
    if (cc?.follow) st.snap = true;
    st.celId = cc ? cc.id : 0;
    if (st.dc) ({ px, py, pz, lx, ly, lz, fov } = st.dc);
    const kp = st.snap ? 1 : 1 - Math.exp(-sdt / (cfg.fp ? 0.07 : 0.2));
    st.P.x += (px - st.P.x) * kp; st.P.y += (py - st.P.y) * kp; st.P.z += (pz - st.P.z) * kp;
    st.Lk.x += (lx - st.Lk.x) * kp; st.Lk.y += (ly - st.Lk.y) * kp; st.Lk.z += (lz - st.Lk.z) * kp;
    st.fov += (fov - st.fov) * kp;
    st.snap = false;
    cam.position.copy(st.P);
    if (Math.abs(cam.fov - st.fov) > 0.01) { cam.fov = st.fov; cam.updateProjectionMatrix(); }
    cam.lookAt(st.Lk);
    // ゴール直後の見せ場は得点者に寄る（選手視点は変えない）
    // ボールを画面から外さない: 外れそうなら、カメラの位置は変えずに、向きだけをボールの側へ必要な分だけ振る（選手視点・追従は選手を見るので対象外）
    if (cfg.id !== 'player' && cfg.id !== 'chase' && !cc && !st.dc) {
      const out = (L) => { cam.lookAt(L); cam.updateMatrixWorld(); gB.set(bx, bh, bz).project(cam); return Math.max(Math.abs(gB.x) / GUARD_X, Math.abs(gB.y) / GUARD_Y); };
      if (out(st.Lk) > 1 && gB.z < 1) {
        let lo = 0, hi = 1;
        for (let k = 0; k < 7; k++) { const mid = (lo + hi) / 2; gL.set(lerp(st.Lk.x, bx, mid), lerp(st.Lk.y, bh, mid), lerp(st.Lk.z, bz, mid)); if (out(gL) > 1) lo = mid; else hi = mid; }
        gL.set(lerp(st.Lk.x, bx, hi), lerp(st.Lk.y, bh, hi), lerp(st.Lk.z, bz, hi)); cam.lookAt(gL);
      } else cam.lookAt(st.Lk);
    }
    for (let i = 0; i < 22; i++) pl[i].root.visible = !(cfg.id === 'player' && i === st.focus) && !gone(pl[i]); // 一人称では自分の体を消す・退場者（エンジンが場外の隅へ置く）は描かない
    nmt.update(pl, holder, ball.position, st.h);
    swt.update(dt, cur.sta, (i) => pl[i].head.getWorldPosition(hv), (i) => !pl[i].root.visible, (i) => pl[i].h);
    if (!rp) bub.update(cur.t, dt, (i) => pl[i], 2.6, st.celId >= 11 ? 0.4 : 1); // 吹き出し（寄りの演出では画面を覆うので小さく）
    if (st.cheer > 0) { st.cheer -= Math.min(dt, 0.1); if (venue.cheer) venue.cheer(clamp(st.cheer / 1.5, 0, 1), performance.now() / 1000); if (st.cheer <= 0 && venue.cheer) venue.cheer(0, 0); }
    if (sky) sky.update(Math.min(dt, 0.1), cam.position, st.Lk, wfx.wind);
    wfx.update(Math.min(dt, 0.1), cam.position, st.Lk, { x: st.bx, y: st.bh, z: st.bz });
    if (!st.lost && !opt.noRender) renderer.render(scene, cam); // noRender: 描画試験（動きの数字だけ）
  }

  // 寄りの演出。観戦中はシュートの少し前から（先のイベントは表示を遅らせた分だけ先に分かる）
  function liveClose(t, sdt, bx, bz) {
    st.clCool = Math.max(0, st.clCool - sdt);
    if (!st.closeup || st.dc || (st.cam !== 'auto' && st.cam !== 'tv')) { st.cl = null; return null; }
    if (!st.cl && st.clCool <= 0 && st.rate <= CLOSE.RATE) {
      const e = st.evq.find((e) => e[1] === EV.SHOT && e[0] !== st.clT && e[0] - t >= -2 && e[0] - t <= CLOSE.LEAD)
        || st.log.findLast((e) => e[1] === EV.SHOT && e[0] !== st.clT && t - e[0] >= 0 && t - e[0] <= 2);
      if (e && e[7] !== undefined && pl[e[3]] && !gone(pl[e[3]])) { st.clT = e[0]; st.cl = { age: 0, f: clearSide(shotFrame(pl[e[3]].x, pl[e[3]].z, HL), pl.filter((o) => o !== pl[e[3]])) }; }
    }
    if (!st.cl) return null;
    if ((st.cl.age += sdt) > CLOSE.SEC || st.rate > CLOSE.RATE) { st.cl = null; st.clCool = CLOSE.COOL; return null; }
    return rearShot(st.cl.f, { x: bx, z: bz }, clamp((st.cl.age - 0.15) / 0.5, 0, 0.7), cam.aspect, HL, HW);
  }
  function replayClose(bx, bz) {
    const r = st.rp, q = r?.shot; if (!q || !st.closeup || st.dc) return null;
    const d = r.tr - q.t;
    if (d < -CLOSE.RP_PRE || r.tr > r.goalT + CLOSE.RP_POST) return null;
    const me = pl[q.who];
    q.f ||= clearSide(shotFrame(me.x, me.z, HL), pl.filter((o) => o !== me));
    if (d < CLOSE.RP_HOLD) return sideShot(q.f, me, { x: bx, z: bz }, cam.aspect, HL, HW);
    return rearShot(q.f, { x: bx, z: bz }, clamp(d / 14, 0.35, 0.75), cam.aspect, HL, HW);
  }

  // リプレイ: 見たコマを直近 約30秒ぶん持っておき、得点の少しあと（2.8秒）に、直前の8秒〜直後2秒をゆっくり再生する
  const RP_BEFORE = 160, RP_AFTER = 40, RP_RATE = 0.9, RP_SLOW = 0.4;
  const clearPoses = () => { st.cl = null; cele.stop(); animation.reset(); bview.reset(); for (const p of pl) { p.pose = p.next = null; p.kick = 0; p.touch = 0; feet.reset(p); mocap?.reset(p); } };
  function stopReplay() { if (!st.rp) return; st.rp = null; st.gb = null; st.lastT = -1; st.snap = true; clearPoses(); if (opt.onReplay) opt.onReplay(false); }
  function startReplay(goalT = st.lastGoal) {
    if (goalT < 0 || st.rp) return false;
    const fr = st.rec.filter((f) => f.t >= goalT - RP_BEFORE && f.t <= goalT + RP_AFTER);
    if (fr.length < 3) return false;
    const se = goalT === st.lastGoal ? st.log.findLast((e) => e[1] === EV.SHOT && e[0] <= goalT && e[0] >= goalT - 80) : null; // 得点のシュート（寄りで見せる）
    st.rp = { fr, tr: fr[0].t, goalT, shot: se && { t: se[0], who: se[3], f: null }, i: 0, evT: fr[0].t - 1 }; st.gb = null; ripples.length = 0; st.rpWait = 0; st.snap = true; st.lastT = -1; clearPoses();
    if (opt.onReplay) opt.onReplay(true);
    return true;
  }
  function update(prev, cur, u, dt, sp = 1) {
    const sdt = Math.min(dt, 0.1);
    if (st.rp) {
      const r = st.rp, fr = r.fr, last = fr[fr.length - 1];
      const rate = r.tr > r.goalT - 50 && r.tr < r.goalT + 10 ? RP_SLOW : RP_RATE;
      r.tr += sdt * 20 * rate;
      if (r.tr >= last.t) { stopReplay(); } else {
        while (r.i < fr.length - 2 && fr[r.i + 1].t <= r.tr) r.i++;
        const a = fr[r.i], b = fr[r.i + 1];
        draw(a, b, clamp((r.tr - a.t) / Math.max(1, b.t - a.t), 0, 1), dt, rate, true);
        return;
      }
    }
    if (st.rpWait > 0 && (st.rpWait -= sdt) <= 0 && opt.replay !== false) startReplay();
    // 先読み用に、表示を約0.3秒（LA tick）遅らせる。細かく進めているときだけ。早送りでは遅らせない
    const B = st.buf, Tn = prev.t + u * (cur.t - prev.t), fine = (cur.t - prev.t) * DT < 0.2;
    if (!B.length || (st.lastTn >= 0 && Tn < st.lastTn)) { B.length = 0; st.dispT = -1; st.lastTn = -1; }
    appendFrames(B, [prev, cur]);
    for (const f of B) if (f.t > st.recT && f.t <= cur.t) { st.rec.push(f); st.recT = f.t; }
    while (st.rec.length > 2 && st.rec[0].t < cur.t - 1600) st.rec.shift();
    const dT = st.lastTn >= 0 ? Tn - st.lastTn : 0; st.lastTn = Tn;
    if (dT > 0 && sdt > 0) st.rate += (Math.min(60, dT / (sdt * 20)) - st.rate) * 0.15;
    if (!fine || st.dispT < 0 || dT < 0) { st.dispT = Tn; st.stall = 0; }
    else if (dT > 0) { const lag = Tn - st.dispT; st.dispT += dT * (lag < LA - 0.5 ? 0.75 : lag > LA + 1 ? 1.4 : 1); st.stall = 0; } // 遅れが足りなければゆっくり、多ければ速く
    else if ((st.stall += sdt) > 0.3 && st.dispT < Tn) st.dispT = Math.min(Tn, st.dispT + sdt * 20); // 止まっているとき（一時停止・終了）は追いつく
    st.dispT = Math.min(st.dispT, Tn);
    let i = B.length - 1; while (i > 0 && B[i].t > st.dispT) i--;
    if (i >= B.length - 1) i = Math.max(0, B.length - 2);
    const a = B[i], b = B[i + 1] || a;
    draw(a, b, b === a ? 1 : clamp((st.dispT - a.t) / Math.max(1, b.t - a.t), 0, 1), dt, sp, false);
  }
  return {
    update, resize, startReplay, stopReplay, setVenue, setSky, setWind: (speed, dirDeg) => wfx.setWind(speed, dirDeg), // 風 = 速さ m/s・吹いていく向き 度（0=+x・90=+z）。見た目だけ
    setExtreme(v) { xfx.set(v); }, extremeInfo: () => xfx.info(), // エクストリーム発動中の見た目
    setResolutionScale(scale) { renderer.setPixelRatio(maxPixelRatio * scale); },
    addFrames(frames) { appendFrames(st.buf, frames); }, // UIが受け取った20Hzの途中コマ（読み取りのみ）
    setLooks,
    setLineups(list) { lineups = list; },
    setExpression(smile, open) { for (const p of pl) face(p, smile, open); }, // 全員の表情（確認用。smile -1〜1・open 0〜1）
    isReplay: () => !!st.rp, hasGoal: () => st.lastGoal >= 0,
    setKits(kits) { // 2チームの色 [{shirt,shorts,socks,gk:{…}}×2]（data/kits.js の matchKits）。着せ替えて、名前プレートの色にも使う
      if (!Array.isArray(kits) || kits.length < 2) return;
      venueKits = kits;
      venue.setBenchKits(kits);
      atkM.color.set(kits[0].shirt);
      for (let i = 0; i < 22; i++) { const p = pl[i], kit = kitAt(kits, i); if (JSON.stringify(p.kit) !== JSON.stringify(kit)) { p.kit = kit; dress(p, p.look); } }
      nmt.setColors(pl.map((_, i) => kits[i < 11 ? 0 : 1].shirt));
    },
    setEmblem(e) { // 自校（0〜10番）の胸の校章。null で外す。他校・審判には付けない。低画質は出さない
      const key = JSON.stringify(e ?? null);
      for (let i = 0; i < 11; i++) { const p = pl[i]; if (JSON.stringify(p.emblem ?? null) !== key) { p.emblem = e; dress(p, p.look); } }
    },
    setNames(list) { nmt.setNames(list); }, // 22人の {no,name}（自校11・相手11）
    setNameMode(v) { nmt.setMode(v); }, // 'near'|'all'|'own'|'none'
    addCues(list) { if (list && list.length) bub.push(list); }, // 演出キュー（engine/cue.js の drainCues の結果）を吹き出しに。試合の結果には影響しない
    clearCues() { bub.clear(); },
    setGoalNet(v) { gnetOpt = v === 'full' ? 2 : v === 'simple' ? 1 : v === 'off' ? 0 : null; }, goalBallInfo: () => st.gb ? { x: st.gb.x, z: st.gb.z, h: st.gb.h, hit: st.gb.hit, age: st.gb.age } : null, // 確認用 // 'full'|'simple'|'off'|null(画質に合わせる)
    setAttack(v) { atkState.on = v !== 'off' && v !== false; showAttack(null); }, // 自校の攻める向きの表示
    attackAngle() { if (!atk.visible) return null; cam.updateMatrixWorld(); return screenAngle(cam.matrixWorldInverse.elements, atkState.ex); }, // 画面で攻める向きがどちらに見えるか（度）。非表示なら null
    pointerCount: () => ptr.size, // 確認用（古い指が残っていないか）
    setSweat(v) { swt.setLevel(v); }, sweatInfo: () => swt.info(), // 確認用 // 'on'|'off'
    setBubbleLevel(v) { bub.setLevel(v); }, // 'all'|'few'|'none'
    setEvents(log) { if (!log) return; st.log = log; if (log.length < st.evN) { st.evN = 0; st.evq.length = 0; } for (let i = st.evN; i < log.length; i++) st.evq.push(log[i]); st.evN = log.length; }, // エンジンのイベント記録（追記されるだけの配列）。新しい分を動きに使う
    setCloseup(v) { st.closeup = v !== 'off' && v !== false; if (!st.closeup) st.cl = null; },
    setCamera(id) { if (CAMERAS.some((c) => c.id === id) && id !== st.cam) { st.cl = null; st.cam = id; resetUser(); st.snap = true; } },
    getCamera: () => st.cam,
    headYaw: (i) => pl[i].hy, // 確認用
    closeupInfo: () => ({ on: st.closeup, live: !!st.cl, rp: !!st.rp, celId: st.celId || 0, rate: +st.rate.toFixed(2), cam: st.cam, p: st.P.toArray().map((v) => +v.toFixed(1)), t: st.curT }), // 確認用
    motionInfo: (i) => { // 描画試験用。hb・cb: 頭の中心・胸の前と描画の球の中心の距離（m）
      if (i < 0) return { x: ref.px, z: ref.pz, h: ref.h, mc: { clip: ref.mcClip || null, x: ref.px, z: ref.pz, h: ref.h } }; // 審判
      const p = pl[i]; p.root.updateWorldMatrix(true, true);
      const hc = JT >= 1 ? p.head.localToWorld(new T.Vector3(0, DIM.headY, 0)) : p.chest.localToWorld(new T.Vector3(0, DIM.neck + DIM.headY * HEAD_K, 0)), cc = p.chest.localToWorld(new T.Vector3(0.12, 0.3, 0));
      return { low: lowestY(p), phase: p.ph, feet: p.footDebug, strike: p.strike, pose: p.pose, rdy: p.rdy, mc: { clip: p.mcClip || null, pose: p.pose && [p.pose.type, p.pose.kind, +p.pose.t.toFixed(2)], run: p.mcW || 0, kick: p.mcKick || 0, mk: p.mk && { kind: p.mk.kind, left: p.mk.left, time: p.mk.time, dir: p.mk.dir, shift: p.mk.shift, res: p.mk.res }, x: p.x, z: p.z, h: p.h, spd: p.spd, om: p.om, ac: p.ac, inGap: (p.mk?.left ? p.footL : p.footR).localToWorld(new T.Vector3(MC.PT.pass[0], MC.PT.pass[1], MC.PT.pass[2] * (p.mk?.left ? -1 : 1))).distanceTo(ball.position) - BR, // 蹴る側の靴の内側と球の表面（m）
        toeGap: (p.mk?.left ? p.footL : p.footR).localToWorld(new T.Vector3(0.15, -0.05, 0)).distanceTo(ball.position) - BR, // 蹴る側の靴の先と球の表面（m）
        anyGap: Math.min(...[p.footL, p.footR].flatMap((f, n) => [[0.15, -0.05, 0], [MC.PT.pass[0], MC.PT.pass[1], MC.PT.pass[2] * (n ? 1 : -1)]].map((c) => Math.abs(f.localToWorld(new T.Vector3(...c)).distanceTo(ball.position) - BR)))), // 両足の靴の先・内側のうち近い方
        feet: [p.footL, p.footR].map((f) => [[-0.0875, -0.086], [0.04, -0.086], [0.165, -0.075]].map(([x, y]) => f.localToWorld(new T.Vector3(x, y, 0)).toArray())) }, /* 靴底の3点（かかと・中・つま先） */ hw: p.hw, hands: p.hands, rel: p.rel, now: st.nowT, hb: hc.distanceTo(ball.position), cb: cc.distanceTo(ball.position), bv: { hit: bview.state.hit, air: bview.state.air } };
    },
    ballNdc: () => { cam.updateMatrixWorld(); gB.set(st.bx, st.bh, st.bz).project(cam); return [gB.x, gB.y, gB.z, camCfg().id]; }, // 確認用
    getAuto: () => ({ auto: st.auto, t: st.curT, evN: st.evN, q: st.evq.length }), // 確認用
    setHero(i) { st.hero = i; }, // 目印を付ける選手（0〜21。-1 で消す）
    setSelected(i) { st.sel = i; },
    getSelected: () => st.sel,
    getFocus: () => st.focus,
    getCam: () => ({ p: st.P.toArray().map((v) => +v.toFixed(1)), l: st.Lk.toArray().map((v) => +v.toFixed(1)), fov: +st.fov.toFixed(1), Ts: st.Ts }),
    // 線で操作する試作（?draw=1）: 画面の点 ↔ ピッチの座標、操作中の固定カメラ
    pickPlane(cx, cy, goalX) { // goalX を渡すとゴールの面（x=goalX）の {y,h}、省略は地面の {x,y}。当たらなければ null
      const r = canvas.getBoundingClientRect(); cam.updateMatrixWorld();
      v3.set((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2, 0.5).unproject(cam);
      const o = cam.position, dx = v3.x - o.x, dy = v3.y - o.y, dz = v3.z - o.z, t = goalX === undefined ? -o.y / dy : (goalX - o.x) / dx;
      if (!(t > 0)) return null;
      return goalX === undefined ? { x: o.x + dx * t, y: o.z + dz * t } : { y: o.z + dz * t, h: o.y + dy * t };
    },
    screenAt(x, y, h = 0) { const r = canvas.getBoundingClientRect(); cam.updateMatrixWorld(); v3.set(x, h, y).project(cam); return v3.z > 1 ? null : [r.left + (v3.x + 1) / 2 * r.width, r.top + (1 - v3.y) / 2 * r.height]; },
    setDrawCam(c) { st.dc = c; st.snap = true; }, // c = {px,py,pz,lx,ly,lz,fov}（py・ly が高さ、pz・lz がエンジンの y）。null で元に戻す
    screenOf(i) { const r = canvas.getBoundingClientRect(); v3.set(pl[i].x, 1.0, pl[i].z).project(cam); return [r.left + (v3.x + 1) / 2 * r.width, r.top + (1 - v3.y) / 2 * r.height]; }, // 確認用
    getUser: () => ({ yaw: st.uYaw, pitch: st.uPitch, zoom: st.uZoom }),
    resetUser,
    stats() { const i = renderer.info; return { calls: i.render.calls, tris: i.render.triangles, pr: renderer.getPixelRatio(), w: st.w, h: st.h, quality: q.name }; },
    dispose() {
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel); canvas.removeEventListener('webglcontextlost', onLost); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', onVis); window.removeEventListener('pageshow', onVis); window.removeEventListener('blur', onVis); window.removeEventListener('focus', onVis); canvas.removeEventListener('lostpointercapture', onLostCap); resetPointers(); canvas.removeEventListener('webglcontextrestored', onRestored);
      clearTimeout(tapTimer); swt.dispose(); nmt.dispose(); heroMark.dispose();
      for (const o of owned) o.dispose?.();
      if (venue) venue.dispose();
      if (sky) sky.dispose();
      renderer.dispose();
    },
  };
}
