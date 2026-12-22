// 練習風景アニメーション（絵柄B「セミ3D俯瞰」12場面）の SVG を文字列で組み立てる。DOM・試合計算・乱数には触れない。
// 元: docs/design/gemini/11_練習風景アニメーション_12メニュー改訂案.html（構図・動き・色は資料のまま）。
const TIMING = {
  light: { durSec: 5.6, idleSec: 2.35, limbSec: 0.68 },
  normal: { durSec: 4.4, idleSec: 1.85, limbSec: 0.48 },
  hard: { durSec: 3.2, idleSec: 1.34, limbSec: 0.32 },
};
const f1 = (n) => Number(n.toFixed(1));
const f2 = (n) => Number(n.toFixed(2));
let uidCounter = 0;
const nextUid = (prefix) => `${prefix}_${++uidCounter}`;
// 組み立て中の1枚の条件
let timing = TIMING.normal, look = { skins: [], pat: '' }, figureNo = 0;
const getEffectiveTimings = () => timing;

function createProj() {
  const cx = 160;
  const hwNear = 140;
  const y0 = 66;
  const y1 = 164;
  const k = 0.38;
  const denom0 = 1 + k;
  const cY = (y1 - y0) / (1 - 1 / denom0);
  const yH = y1 - cY;
  const sMid = 1 / (1 + k * 0.5);

  // (u: 0..1 左→右, v: 0..1 奥→手前, h: 地面からの高さpx)
  const proj = (u, v, h = 0) => {
    const denom = 1 + k * (1 - v);
    const s = 1 / denom;
    const x = cx + (u - 0.5) * 2 * hwNear * s;
    const yg = yH + cY * s;
    return { x, y: yg - h * s, yg, s };
  };

  const poly = (pts) => pts.map(([u, v, h = 0]) => {
    const p = proj(u, v, h);
    return `${f1(p.x)},${f1(p.y)}`;
  }).join(' ');

  const line = (u1, v1, h1, u2, v2, h2) => {
    const a = proj(u1, v1, h1);
    const b = proj(u2, v2, h2);
    return `M${f1(a.x)},${f1(a.y)} L${f1(b.x)},${f1(b.y)}`;
  };

  const circlePath = (uc, vc, ru, rv, segs = 32, filterFn = null) => {
    let d = '';
    let penDown = false;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const u = uc + ru * Math.cos(a);
      const v = vc + rv * Math.sin(a);
      if (filterFn && !filterFn(u, v)) {
        penDown = false;
        continue;
      }
      const p = proj(u, v, 0);
      d += `${penDown ? 'L' : 'M'}${f1(p.x)},${f1(p.y)} `;
      penDown = true;
    }
    return d.trim();
  };

  // スタジアム型トラック座標生成（弧長パラメータ化で等速走行）
  const ASPECT = 2.38;
  const stadiumPoint = (frac, uL, uR, rv) => {
    const ru = rv / ASPECT;
    const Ls = (uR - uL) * ASPECT;
    const Lc = Math.PI * rv;
    const Ptot = 2 * (Ls + Lc);
    let s = (((frac % 1) + 1) % 1) * Ptot;
    const halfS = Ls * 0.5;
    if (s < halfS) return { u: 0.5 + s / ASPECT, v: 0.5 + rv, dir: 1 };
    s -= halfS;
    if (s < Lc) {
      const th = Math.PI / 2 - (s / Lc) * Math.PI;
      return { u: uR + ru * Math.cos(th), v: 0.5 + rv * Math.sin(th), dir: Math.sin(th) >= 0 ? 1 : -1 };
    }
    s -= Lc;
    if (s < Ls) return { u: uR - s / ASPECT, v: 0.5 - rv, dir: -1 };
    s -= Ls;
    if (s < Lc) {
      const th = -Math.PI / 2 - (s / Lc) * Math.PI;
      return { u: uL + ru * Math.cos(th), v: 0.5 + rv * Math.sin(th), dir: Math.sin(th) >= 0 ? 1 : -1 };
    }
    s -= Lc;
    return { u: uL + s / ASPECT, v: 0.5 + rv, dir: 1 };
  };

  const stadiumPath = (uL, uR, rv, segs = 64) => {
    let d = '';
    for (let i = 0; i < segs; i++) {
      const pt = stadiumPoint(i / segs, uL, uR, rv);
      const p = proj(pt.u, pt.v, 0);
      d += `${i === 0 ? 'M' : 'L'}${f1(p.x)},${f1(p.y)} `;
    }
    return d + 'Z';
  };

  return { proj, poly, line, circlePath, stadiumPoint, stadiumPath, sMid };
}

const PR = createProj();

function buildTrackKeyframes(name, flipName, uL, uR, rv, baseScaleFactor = 1.0) {
  const steps = 40;
  let kf = `@keyframes ${name} {\n`;
  let fkf = `@keyframes ${flipName} {\n`;
  for (let i = 0; i <= steps; i++) {
    const pct = f1((i / steps) * 100);
    const pt = PR.stadiumPoint(i / steps, uL, uR, rv);
    const p = PR.proj(pt.u, pt.v, 0);
    const sc = f2((p.s / PR.sMid) * baseScaleFactor);
    kf += `  ${pct}% { transform: translate(${f1(p.x)}px, ${f1(p.yg)}px) scale(${sc}); }\n`;
    fkf += `  ${pct}% { transform: scaleX(${pt.dir}); }\n`;
  }
  return kf + `}\n` + fkf + `}\n`;
}

function buildBallKeyframesProj(ballName, shdName, stops) {
  let kb = `@keyframes ${ballName} {\n`;
  let ks = `@keyframes ${shdName} {\n`;
  for (const [pct, u, v, h] of stops) {
    const p = PR.proj(u, v, h);
    const shSc = f2(Math.max(0.42, 1 - h * 0.017));
    const shOp = f2(Math.max(0.12, 0.36 - h * 0.0075));
    kb += `  ${pct}% { transform: translate(${f1(p.x)}px, ${f1(p.y)}px) scale(${f2(p.s / PR.sMid)}); }\n`;
    ks += `  ${pct}% { transform: translate(${f1(p.x)}px, ${f1(p.yg)}px) scale(${f2(shSc * (p.s / PR.sMid))}); opacity: ${shOp}; }\n`;
  }
  return kb + `}\n` + ks + `}\n`;
}

function buildPersonKeyframesProj(name, stops) {
  let kf = `@keyframes ${name} {\n`;
  for (const st of stops) {
    const [pct, u, v, h = 0] = st;
    const p = PR.proj(u, v, h);
    kf += `  ${pct}% { transform: translate(${f1(p.x)}px, ${f1(p.y)}px) scale(${f2(p.s / PR.sMid)}); }\n`;
  }
  return kf + `}\n`;
}

export function trackKeyframes() {
  return [
    /* 01. 走り込み */
    buildTrackKeyframes('trackOrbitB_L2', 'trackFlipB_L2', 0.25, 0.75, 0.328, 1.0),
    buildTrackKeyframes('trackOrbitB_L1', 'trackFlipB_L1', 0.25, 0.75, 0.262, 1.0),

    /* 02. シュート */
    buildBallKeyframesProj('shootBallB', 'shootShdB', [
      [0, 0.52, 0.32, 0], [13, 0.635, 0.52, 0], [24, 0.64, 0.52, 0],
      [29, 0.74, 0.48, 13], [34, 0.86, 0.44, 21], [39, 1.00, 0.40, 22],
      [43, 1.072, 0.40, 19], [48, 1.055, 0.41, 3], [51, 1.046, 0.42, 5],
      [54, 1.04, 0.43, 0], [59, 1.005, 0.43, 6], [65, 0.93, 0.49, 8],
      [72, 0.80, 0.42, 14], [79, 0.66, 0.36, 9], [86, 0.55, 0.32, 2],
      [89, 0.52, 0.32, 0], [100, 0.52, 0.32, 0]
    ]),
    buildPersonKeyframesProj('shooterMoveB', [
      [0, 0.54, 0.57], [11, 0.54, 0.57], [22, 0.615, 0.53],
      [28, 0.635, 0.52], [42, 0.61, 0.54], [66, 0.54, 0.57], [100, 0.54, 0.57]
    ]),
    buildPersonKeyframesProj('gkMoveB', [
      [0, 0.955, 0.52], [24, 0.955, 0.52], [36, 0.96, 0.47],
      [43, 0.965, 0.42], [51, 0.99, 0.43], [59, 1.01, 0.43],
      [66, 0.94, 0.49], [82, 0.955, 0.52], [100, 0.955, 0.52]
    ]),

    /* 03. パス回し */
    buildBallKeyframesProj('passBallB', 'passShdB', [
      [0, 0.26, 0.72, 0], [13, 0.38, 0.49, 2], [26, 0.50, 0.255, 0],
      [34, 0.50, 0.255, 0], [47, 0.63, 0.47, 2], [60, 0.75, 0.69, 0],
      [68, 0.75, 0.69, 0], [80, 0.51, 0.705, 1.5], [92, 0.26, 0.72, 0], [100, 0.26, 0.72, 0]
    ]),
    buildPersonKeyframesProj('defMoveB', [
      [0, 0.46, 0.58], [24, 0.49, 0.39], [36, 0.51, 0.39],
      [58, 0.62, 0.58], [69, 0.60, 0.61], [90, 0.39, 0.62], [100, 0.46, 0.58]
    ]),

    /* 04. ドリブル（5連コーンスラローム→奥レーンジョグ戻り） */
    buildPersonKeyframesProj('dribMoveB', [
      [0, 0.14, 0.52], [12, 0.27, 0.38], [24, 0.41, 0.66],
      [36, 0.55, 0.38], [48, 0.69, 0.66], [60, 0.85, 0.50],
      [68, 0.84, 0.26], [92, 0.15, 0.26], [100, 0.14, 0.52]
    ]),
    buildBallKeyframesProj('dribBallB', 'dribShdB', [
      [0, 0.165, 0.52, 0], [12, 0.295, 0.38, 0.8], [24, 0.435, 0.66, 0],
      [36, 0.575, 0.38, 0.8], [48, 0.715, 0.66, 0], [60, 0.875, 0.50, 0],
      [68, 0.815, 0.26, 0], [92, 0.125, 0.26, 0], [100, 0.165, 0.52, 0]
    ]),
    buildPersonKeyframesProj('dribChaseB', [
      [0, 0.08, 0.56], [14, 0.20, 0.43], [26, 0.34, 0.64],
      [38, 0.48, 0.43], [50, 0.62, 0.64], [62, 0.74, 0.50],
      [72, 0.72, 0.28], [94, 0.09, 0.30], [100, 0.08, 0.56]
    ]),

    /* 05. 守備・プレス（攻撃2人展開 vs 3枚DFラインスライド） */
    buildBallKeyframesProj('defBallB', 'defShdB', [
      [0, 0.24, 0.28, 0], [20, 0.24, 0.28, 0],
      [40, 0.24, 0.72, 1.5], [68, 0.24, 0.72, 0],
      [88, 0.24, 0.28, 1.5], [100, 0.24, 0.28, 0]
    ]),
    buildPersonKeyframesProj('defLine1B', [
      [0, 0.40, 0.28], [22, 0.40, 0.28],
      [46, 0.56, 0.39], [66, 0.56, 0.39],
      [90, 0.40, 0.28], [100, 0.40, 0.28]
    ]),
    buildPersonKeyframesProj('defLine2B', [
      [0, 0.53, 0.43], [22, 0.53, 0.43],
      [46, 0.53, 0.58], [66, 0.53, 0.58],
      [90, 0.53, 0.43], [100, 0.53, 0.43]
    ]),
    buildPersonKeyframesProj('defLine3B', [
      [0, 0.56, 0.62], [22, 0.56, 0.62],
      [46, 0.40, 0.72], [66, 0.40, 0.72],
      [90, 0.56, 0.62], [100, 0.56, 0.62]
    ]),

    /* 06. セットプレー（壁2人越えカーブ直接FK） */
    buildPersonKeyframesProj('fkKickerB', [
      [0, 0.46, 0.64], [18, 0.535, 0.59], [26, 0.555, 0.58],
      [46, 0.52, 0.60], [72, 0.46, 0.64], [100, 0.46, 0.64]
    ]),
    buildPersonKeyframesProj('fkGkB', [
      [0, 0.96, 0.47], [28, 0.96, 0.47], [46, 0.965, 0.40],
      [62, 1.01, 0.41], [76, 0.96, 0.47], [100, 0.96, 0.47]
    ]),
    buildPersonKeyframesProj('fkTargetB', [
      [0, 0.74, 0.30], [26, 0.84, 0.34], [48, 0.88, 0.38],
      [76, 0.74, 0.30], [100, 0.74, 0.30]
    ]),
    buildBallKeyframesProj('fkBallB', 'fkShdB', [
      [0, 0.57, 0.57, 0], [24, 0.57, 0.57, 0],
      [30, 0.66, 0.60, 18], [36, 0.75, 0.57, 30], [42, 0.88, 0.48, 27],
      [46, 1.00, 0.39, 22], [50, 1.072, 0.39, 19],
      [56, 1.045, 0.41, 2], [62, 1.00, 0.42, 6],
      [72, 0.80, 0.51, 14], [84, 0.62, 0.55, 6], [90, 0.57, 0.57, 0], [100, 0.57, 0.57, 0]
    ]),

    /* 08. フィジカル（ハードル3台跳び越え＋戻りジョグ） */
    buildPersonKeyframesProj('hurdleRunnerB', [
      [0, 0.16, 0.74, 0],
      [10, 0.28, 0.74, 0], [16, 0.34, 0.74, 15], [22, 0.40, 0.74, 0],
      [27, 0.46, 0.74, 0], [33, 0.52, 0.74, 15], [39, 0.58, 0.74, 0],
      [44, 0.64, 0.74, 0], [50, 0.70, 0.74, 15], [56, 0.78, 0.74, 0],
      [64, 0.78, 0.56, 0], [92, 0.16, 0.56, 0], [100, 0.16, 0.74, 0]
    ]),

    /* 10. 紅白戦（ドリブル→スルーパス→得点→GKロングクリア） */
    buildPersonKeyframesProj('scrimAtk1B', [
      [0, 0.25, 0.56], [22, 0.42, 0.53], [46, 0.49, 0.56],
      [78, 0.27, 0.56], [100, 0.25, 0.56]
    ]),
    buildPersonKeyframesProj('scrimAtk2B', [
      [0, 0.44, 0.31], [38, 0.68, 0.36], [56, 0.74, 0.39],
      [82, 0.46, 0.31], [100, 0.44, 0.31]
    ]),
    buildPersonKeyframesProj('scrimDef1B', [
      [0, 0.54, 0.64], [26, 0.44, 0.58], [56, 0.58, 0.62],
      [84, 0.54, 0.64], [100, 0.54, 0.64]
    ]),
    buildPersonKeyframesProj('scrimDef2B', [
      [0, 0.64, 0.40], [42, 0.78, 0.46], [62, 0.76, 0.44],
      [86, 0.64, 0.40], [100, 0.64, 0.40]
    ]),
    buildPersonKeyframesProj('scrimGkB', [
      [0, 0.955, 0.52], [38, 0.955, 0.50], [54, 0.965, 0.45],
      [66, 1.01, 0.46], [76, 0.95, 0.49], [90, 0.955, 0.52], [100, 0.955, 0.52]
    ]),
    buildBallKeyframesProj('scrimBallB', 'scrimShdB', [
      [0, 0.275, 0.56, 0], [14, 0.38, 0.54, 0], [22, 0.445, 0.53, 0],
      [32, 0.58, 0.43, 2], [40, 0.70, 0.36, 0],
      [46, 0.85, 0.41, 10], [52, 1.00, 0.46, 14], [56, 1.072, 0.46, 12],
      [62, 1.045, 0.47, 2], [68, 1.00, 0.47, 6],
      [79, 0.66, 0.51, 17], [90, 0.31, 0.555, 3], [94, 0.275, 0.56, 0], [100, 0.275, 0.56, 0]
    ]),

    /* 11. 合宿（高原シャトル強化ダッシュ3レーン） */
    buildPersonKeyframesProj('campRun1B', [
      [0, 0.20, 0.44], [48, 0.80, 0.44], [50, 0.80, 0.44], [98, 0.20, 0.44], [100, 0.20, 0.44]
    ]),
    buildPersonKeyframesProj('campRun2B', [
      [0, 0.20, 0.60], [48, 0.80, 0.60], [50, 0.80, 0.60], [98, 0.20, 0.60], [100, 0.20, 0.60]
    ]),
    buildPersonKeyframesProj('campRun3B', [
      [0, 0.20, 0.76], [48, 0.80, 0.76], [50, 0.80, 0.76], [98, 0.20, 0.76], [100, 0.20, 0.76]
    ])
  ].join('\n').replace(/@keyframes /g, '@keyframes tr-');
}
function renderBallSvg(r = 3.2) {
  return `
    <circle cx="0" cy="${f1(-r)}" r="${r}" fill="#ffffff" stroke="#1b2a24" stroke-width="0.9"/>
    <polygon points="0,${f1(-r - 1.1)} ${f1(r * 0.36)},${f1(-r - 0.35)} ${f1(r * 0.24)},${f1(-r + 0.55)} ${f1(-r * 0.24)},${f1(-r + 0.55)} ${f1(-r * 0.36)},${f1(-r - 0.35)}" fill="#1b2a24" opacity="0.88"/>
    <circle cx="${f1(-r * 0.28)}" cy="${f1(-r * 1.28)}" r="${f1(r * 0.28)}" fill="#ffffff" opacity="0.72"/>
  `;
}

function renderConeProj(u, v, scale = 1, color = '#f97316') {
  const p = PR.proj(u, v, 0);
  const s = f2((p.s / PR.sMid) * scale);
  return `
    <g transform="translate(${f1(p.x)},${f1(p.yg)}) scale(${s})">
      <ellipse cx="1.6" cy="0.3" rx="4.4" ry="1.8" fill="#0e291b" fill-opacity="0.30"/>
      <ellipse cx="0" cy="0" rx="3.9" ry="1.6" fill="#9a3412" stroke="#1b2a24" stroke-width="0.7"/>
      <polygon points="-3.3,-0.1 3.3,-0.1 1.1,-6.8 -1.1,-6.8" fill="${color}" stroke="#1b2a24" stroke-width="0.7" stroke-linejoin="round"/>
      <polygon points="-2.2,-2.9 2.2,-2.9 1.6,-4.6 -1.6,-4.6" fill="#ffffff" fill-opacity="0.92"/>
      <polygon points="0.6,-6.8 1.1,-6.8 3.3,-0.1 1.3,-0.1" fill="#000000" fill-opacity="0.16"/>
    </g>
  `;
}

function renderCornerFlagProj(u, v) {
  const p = PR.proj(u, v, 0);
  const s = f2(p.s / PR.sMid);
  return `
    <g transform="translate(${f1(p.x)},${f1(p.yg)}) scale(${s})">
      <ellipse cx="2" cy="0.4" rx="2.6" ry="0.9" fill="#0e291b" fill-opacity="0.26"/>
      <line x1="0" y1="0" x2="0" y2="-13" stroke="#f8fafc" stroke-width="1.3" stroke-linecap="round"/>
      <g transform="translate(0,-12.5)">
        <g class="flag-wave" data-anim="1">
          <polygon points="0,0 7.5,2.2 0,4.8" fill="#ef4444" stroke="#1b2a24" stroke-width="0.6"/>
        </g>
      </g>
    </g>
  `;
}

// ミニハードル（フィジカル用・立体透視投影）
function renderMiniHurdleProj(u, v) {
  const pA = PR.proj(u, v - 0.055, 0);
  const pB = PR.proj(u, v + 0.055, 0);
  const pAT = PR.proj(u, v - 0.055, 9.5);
  const pBT = PR.proj(u, v + 0.055, 9.5);
  return `
    <g>
      <line x1="${f1(pA.x + 2)}" y1="${f1(pA.yg + 0.5)}" x2="${f1(pB.x + 2)}" y2="${f1(pB.yg + 0.5)}" stroke="#0d261a" stroke-opacity="0.26" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="${f1(pA.x)}" y1="${f1(pA.yg)}" x2="${f1(pAT.x)}" y2="${f1(pAT.y)}" stroke="#f97316" stroke-width="1.8" stroke-linecap="round"/>
      <line x1="${f1(pB.x)}" y1="${f1(pB.yg)}" x2="${f1(pBT.x)}" y2="${f1(pBT.y)}" stroke="#f97316" stroke-width="1.8" stroke-linecap="round"/>
      <line x1="${f1(pAT.x)}" y1="${f1(pAT.y)}" x2="${f1(pBT.x)}" y2="${f1(pBT.y)}" stroke="#1b2a24" stroke-width="3.0" stroke-linecap="round"/>
      <line x1="${f1(pAT.x)}" y1="${f1(pAT.y)}" x2="${f1(pBT.x)}" y2="${f1(pBT.y)}" stroke="#fef08a" stroke-width="1.8" stroke-linecap="round"/>
    </g>
  `;
}

// 練習マット（フィジカル・リカバリー用）
function renderMatProj(u, v, du = 0.085, dv = 0.075, color = '#38bdf8') {
  return `
    <polygon points="${PR.poly([[u-du,v-dv],[u+du,v-dv],[u+du,v+dv],[u-du,v+dv]])}" fill="#0d261a" fill-opacity="0.22" transform="translate(1.5,1.5)"/>
    <polygon points="${PR.poly([[u-du,v-dv],[u+du,v-dv],[u+du,v+dv],[u-du,v+dv]])}" fill="${color}" stroke="#1b2a24" stroke-width="0.75" stroke-linejoin="round"/>
    <polygon points="${PR.poly([[u-du*0.82,v-dv*0.72],[u+du*0.82,v-dv*0.72],[u+du*0.82,v+dv*0.72],[u-du*0.82,v+dv*0.72]])}" fill="#ffffff" fill-opacity="0.22"/>
  `;
}

// 人物パーツ（絵柄B専用）：.face-slot は .flip の外側なので左右反転時も常に正立
function renderPlayerSvg({
  role = 'field',        // field / gk / bib / coach / staff
  mode = 'idle',
  dir = 1,
  flipAnim = '',
  delayFactor = 0,       // 軌道用（var(--dur) 基準）
  limbDelayFactor = 0,   // 四肢・bob用（var(--limb-dur) / var(--idle-dur) 基準）
  showSweat = false,
  showSpeed = false,
  faceIdx = 0,
  extraOverlay = ''      // 閃き電球・キラキラ等
}) {
  const isCoach = role === 'coach';
  const isStaff = role === 'staff';
  const own = !isCoach && !isStaff;
  const slot = own ? figureNo++ : -1;
  const skin = look.skins[slot];
  const mainColor = role === 'gk' ? 'var(--uni-gk-main)'
    : role === 'bib' ? 'var(--uni-bib)'
    : isCoach ? '#334155'
    : isStaff ? '#0f766e'
    : 'var(--uni-main)';
  const subColor = role === 'gk' ? 'var(--uni-gk-sub)'
    : (isCoach || isStaff) ? '#f8fafc'
    : 'var(--uni-sub)';
  const shortsColor = (role === 'gk' || isCoach || isStaff) ? '#1e293b' : 'var(--uni-shorts)';

  const tim = getEffectiveTimings();
  const isRun = mode === 'run' || mode === 'defRun' || mode === 'hurdle';
  const isGkSave = mode === 'gk';
  const isGkScrim = mode === 'gkScrim';
  const isGkDive = mode === 'gkDive';
  const isSquat = mode === 'squat';
  const isNod = mode === 'nod';
  const isStretchSide = mode === 'stretchSide';
  const isStretchBow = mode === 'stretchBow';
  const isHeadCf = mode === 'headJumpCf';
  const isHeadCb = mode === 'headJumpCb';
  const isWallJump = mode === 'wallJump';
  const isCheer = mode === 'cheer';

  const bobCls = isRun ? 'run-bob'
    : isGkDive ? 'gk-tilt-dive'
    : isHeadCf ? 'head-jump-cf'
    : isHeadCb ? 'head-jump-cb'
    : isWallJump ? 'wall-jump'
    : isCheer ? 'cheer-hop'
    : isSquat ? 'squat-bob'
    : isNod ? 'nod-bob'
    : isStretchSide ? 'stretch-side'
    : isStretchBow ? 'stretch-bow'
    : 'idle-bob';

  const orbitDelaySec = `${f2(tim.durSec * delayFactor)}s`;
  const limbDelaySec = `${f2((isRun ? tim.limbSec : tim.idleSec) * limbDelayFactor)}s`;
  const orbitDelayAttr = delayFactor !== 0 ? `data-delay-factor="${delayFactor}"` : '';
  const limbDelayAttr = limbDelayFactor !== 0
    ? (isRun ? `data-limb-delay-factor="${limbDelayFactor}"` : `data-idle-delay-factor="${limbDelayFactor}"`)
    : '';

  const flipStyle = flipAnim
    ? `style="transform-origin:0px 0px; animation:tr-${flipAnim} var(--dur) step-end infinite; animation-delay:${orbitDelaySec};"`
    : '';

  const legLCls = isRun ? 'leg-l-run' : '';
  const legRCls = isRun ? 'leg-r-run'
    : mode === 'kickShoot' ? 'kick-leg'
    : mode === 'kickFeed' ? 'kick-feed'
    : mode === 'kickCross' ? 'kick-cross'
    : mode === 'kickFk' ? 'kick-fk'
    : mode === 'kickGkDrill' ? 'kick-gk-drill'
    : mode === 'kickP1' ? 'kick-p1'
    : mode === 'kickP2' ? 'kick-p2'
    : mode === 'kickP3' ? 'kick-p3'
    : '';

  const armLCls = isRun ? 'arm-l-run'
    : isGkSave ? 'gk-arm-l'
    : isGkScrim ? 'gk-arm-scrim'
    : isGkDive ? 'gk-arm-dive'
    : isStretchSide ? 'stretch-arm-up'
    : isSquat ? 'squat-arm'
    : '';
  const armRCls = isRun ? 'arm-r-run'
    : (mode === 'coach' ? 'coach-arm'
      : isGkSave ? 'gk-arm-r'
      : isGkScrim ? 'gk-arm-scrim'
      : isGkDive ? 'gk-arm-dive'
      : isStretchSide ? 'stretch-arm-up'
      : isSquat ? 'squat-arm'
      : '');

  const dLimbStyle = limbDelayFactor !== 0 ? `style="animation-delay:${limbDelaySec};"` : '';
  const faceR = 4.4;
  const faceY = -23.0;

  const bodyBase = `<rect x="-5.4" y="-17.8" width="10.8" height="9.4" rx="2.7" fill="${mainColor}"/>`;
  const patternOverlay = role !== 'field' ? ''
    : look.pat === 'v' ? `<rect x="-2.8" y="-17.4" width="1.6" height="8.6" fill="${subColor}"/><rect x="1.2" y="-17.4" width="1.6" height="8.6" fill="${subColor}"/>`
    : look.pat === 'h' ? `<rect x="-5.2" y="-14.1" width="10.4" height="2.6" fill="${subColor}"/>`
    : look.pat === 'half' ? `<rect x="0" y="-17.6" width="5.2" height="9.0" rx="1.2" fill="${subColor}"/>`
    : '';
  const bodyShadeAndStroke = `
    <rect x="2.2" y="-17.3" width="3.0" height="8.4" rx="1.2" fill="#000000" fill-opacity="0.22"/>
    <rect x="-4.8" y="-17.3" width="2.4" height="3.2" rx="1.0" fill="#ffffff" fill-opacity="0.26"/>
    <rect x="-5.4" y="-17.8" width="10.8" height="9.4" rx="2.7" fill="none" stroke="#1b2a24" stroke-width="0.95"/>
  `;

  // 監督・スタッフのクリップボードは静止側の左手に固定（宙浮き防止）
  const clipboard = (isCoach || isStaff) ? `
    <g transform="translate(-4.6,-10.2)">
      <rect x="-2.1" y="-2.6" width="4.2" height="5.1" rx="0.6" fill="#d97706" stroke="#1b2a24" stroke-width="0.7"/>
      <rect x="-1.5" y="-1.8" width="3.0" height="3.5" fill="#fff"/>
      <line x1="-1.0" y1="-0.7" x2="1.0" y2="-0.7" stroke="#64748b" stroke-width="0.5"/>
      <line x1="-1.0" y1="0.4" x2="0.8" y2="0.4" stroke="#64748b" stroke-width="0.5"/>
    </g>
  ` : '';

  const speedLinesSvg = showSpeed ? `
    <g class="speed-lines pulse-line" data-anim="1">
      <line x1="-10" y1="-16" x2="-16.5" y2="-16" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round"/>
      <line x1="-9" y1="-11.5" x2="-14" y2="-11.5" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round"/>
    </g>
  ` : '';

  const sweatSvg = showSweat ? `
    <g class="sweat-drop">
      <path d="M5.6,-26.5 C6.5,-25 6.8,-24.2 5.6,-23.8 C4.4,-24.2 4.7,-25 5.6,-26.5 Z" fill="#38bdf8" stroke="#1b2a24" stroke-width="0.45"/>
    </g>
  ` : '';

  const sockMain = (isCoach || isStaff) ? '#1e293b' : role === 'field' ? 'var(--uni-socks)' : mainColor;
  const sockBand = (isCoach || isStaff) ? '#475569' : subColor;
  const handFill = role === 'gk' ? '#f8fafc' : skin || '#f3c6a5';

  return `
    <g data-person="1">
      <ellipse cx="1.5" cy="0.4" rx="7.6" ry="2.8" fill="#0d261a" fill-opacity="0.31"/>

      <g class="${bobCls}" data-anim="1" ${limbDelayAttr} ${dLimbStyle}>
        <!-- 左右反転する本体グループ（顔スロットは含めない） -->
        <g ${flipAnim ? `class="flip" data-anim="1" ${orbitDelayAttr}` : ''} transform="scale(${dir}, 1)" ${flipStyle}>
          ${speedLinesSvg}

          <!-- 奥の腕 -->
          <g transform="translate(-3.6,-15.8)">
            <g class="${armLCls}" ${armLCls ? `data-anim="1" ${limbDelayAttr} ${dLimbStyle}` : ''}>
              <line x1="0" y1="0" x2="-0.5" y2="5.6" stroke="${mainColor}" stroke-width="2.7" stroke-linecap="round"/>
              <circle cx="-0.5" cy="5.9" r="${role === 'gk' ? 1.55 : 1.25}" fill="${handFill}" stroke="#1b2a24" stroke-width="0.5"/>
            </g>
          </g>
          ${clipboard}

          <!-- 奥の脚 -->
          <g transform="translate(-2.0,-8.5)">
            <g class="${legLCls}" ${legLCls ? `data-anim="1" ${limbDelayAttr} ${dLimbStyle}` : ''}>
              <rect x="-1.6" y="-0.4" width="3.2" height="3.8" rx="0.9" fill="${shortsColor}" stroke="#1b2a24" stroke-width="0.7"/>
              <line x1="0" y1="3.4" x2="0" y2="7.5" stroke="${skin || '#e9b592'}" stroke-width="2.5" stroke-linecap="round"/>
              <line x1="0" y1="5.0" x2="0" y2="7.5" stroke="${sockMain}" stroke-width="2.6"/>
              <line x1="-1.2" y1="5.7" x2="1.2" y2="5.7" stroke="${sockBand}" stroke-width="0.8"/>
              <path d="M-1.3,7.3 L2.6,7.3 C3.0,7.3 3.1,8.5 2.4,8.6 L-1.4,8.6 Z" fill="#18181b" stroke="#000" stroke-width="0.4"/>
            </g>
          </g>

          <!-- 手前の脚 -->
          <g transform="translate(2.0,-8.5)">
            <g class="${legRCls}" ${legRCls ? `data-anim="1" ${limbDelayAttr} ${dLimbStyle}` : ''}>
              <rect x="-1.6" y="-0.4" width="3.2" height="3.8" rx="0.9" fill="${shortsColor}" stroke="#1b2a24" stroke-width="0.7"/>
              <line x1="0" y1="3.4" x2="0" y2="7.5" stroke="${skin || '#f3c6a5'}" stroke-width="2.5" stroke-linecap="round"/>
              <line x1="0" y1="5.0" x2="0" y2="7.5" stroke="${sockMain}" stroke-width="2.6"/>
              <line x1="-1.2" y1="5.7" x2="1.2" y2="5.7" stroke="${sockBand}" stroke-width="0.8"/>
              <path d="M-1.3,7.3 L2.6,7.3 C3.0,7.3 3.1,8.5 2.4,8.6 L-1.4,8.6 Z" fill="#18181b" stroke="#000" stroke-width="0.4"/>
            </g>
          </g>

          <rect x="-4.4" y="-9.6" width="8.8" height="3.0" rx="1.1" fill="${shortsColor}" stroke="#1b2a24" stroke-width="0.8"/>
          ${bodyBase}
          ${patternOverlay}
          ${bodyShadeAndStroke}
          <path d="M-2.2,-17.5 L0,-15.5 L2.2,-17.5" fill="none" stroke="${subColor}" stroke-width="1.2" stroke-linecap="round"/>
          ${role === 'bib' ? `<rect x="-3.5" y="-13.8" width="7.0" height="4.0" rx="0.6" fill="#fff" fill-opacity="0.28"/>` : ''}

          <!-- 手前の腕 -->
          <g transform="translate(4.0,-15.8)">
            <g class="${armRCls}" ${armRCls ? `data-anim="1" ${limbDelayAttr} ${dLimbStyle}` : ''}>
              <line x1="0" y1="0" x2="0.6" y2="5.5" stroke="${mainColor}" stroke-width="2.8" stroke-linecap="round"/>
              <circle cx="0.6" cy="5.9" r="${role === 'gk' ? 1.6 : 1.28}" fill="${handFill}" stroke="#1b2a24" stroke-width="0.5"/>
            </g>
          </g>
        </g>

        <!-- 顔差し込みスロット（.flip の外側＝常に正立） -->
        <g class="face-slot"${skin ? ` data-face="${slot}"` : ''} transform="translate(0,${f1(faceY)})">
          <circle cx="0" cy="0" r="${faceR}" fill="${skin || '#f5c9a7'}" stroke="#1b2a24" stroke-width="0.9"/>
          <path d="M${f1(-faceR)},-0.6 A${faceR},${faceR} 0 0,1 ${f1(faceR)},-0.6 C2.2,-2.2 -1.8,-2.6 ${f1(-faceR)},-0.6 Z" fill="#1e2421"/>
          <circle cx="-1.3" cy="0.6" r="0.55" fill="#1b2a24"/>
          <circle cx="1.3" cy="0.6" r="0.55" fill="#1b2a24"/>
        </g>
        ${sweatSvg}
        ${extraOverlay}
      </g>
    </g>
  `;
}

/* =========================================================
   5. 共通校庭背景（通常・シルエット・超簡略）・ピッチ・立体ゴール
========================================================= */
function renderBackdropB(uid, opts = {}) {
  const skyId = `${uid}_sky`;
  const hillId = `${uid}_hill`;
  const fenceId = `${uid}_fence`;
  const isCalm = !!opts.calm;
  const bgMode = opts.bgMode || 'full'; // full / silhouette / flat

  // 簡略案1：シルエット背景（雲・窓列・ネット・ポスト・ベンチ・ベンチ小物を省略）
  if (bgMode === 'silhouette') {
    return `
      <defs>
        <linearGradient id="${skyId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${isCalm ? '#97d3c6' : '#87c5ea'}"/>
          <stop offset="100%" stop-color="#e6f4ed"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="320" height="60" fill="url(#${skyId})"/>
      <path d="M0,56 Q72,38 148,49 T320,42 L320,60 L0,60 Z" fill="#89b5a6" opacity="0.58"/>
      <rect x="16" y="29" width="70" height="27" rx="1" fill="#c7d5ce"/>
      <path d="M214,35 Q246,23 278,35 L278,56 L214,56 Z" fill="#bdd0cb"/>
      <rect x="0" y="56" width="320" height="124" fill="#3a6b52"/>
      <polygon points="0,56 320,56 320,64 0,64" fill="#8ca398" fill-opacity="0.4"/>
    `;
  }

  // 通常背景（既存どおり）
  let posts = '';
  for (let i = 0; i <= 8; i++) {
    const x = 10 + i * 37.5;
    posts += `<line x1="${x}" y1="22" x2="${x}" y2="56" stroke="#475569" stroke-width="1.3" stroke-opacity="0.55"/>`;
  }

  return `
    <defs>
      <linearGradient id="${skyId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${isCalm ? '#97d3c6' : '#87c5ea'}"/>
        <stop offset="68%" stop-color="${isCalm ? '#d6efe8' : '#cbe8f8'}"/>
        <stop offset="100%" stop-color="#eaf5ef"/>
      </linearGradient>
      <linearGradient id="${hillId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#7faea0"/>
        <stop offset="100%" stop-color="#5d8c7f"/>
      </linearGradient>
      <pattern id="${fenceId}" width="8" height="8" patternUnits="userSpaceOnUse">
        <path d="M0,4 L8,4 M4,0 L4,8" stroke="#334155" stroke-width="0.45" stroke-opacity="0.22"/>
      </pattern>
    </defs>

    <rect x="0" y="0" width="320" height="62" fill="url(#${skyId})"/>
    <g fill="#ffffff" fill-opacity="0.82">
      <ellipse cx="64" cy="14" rx="18" ry="5.5"/>
      <ellipse cx="77" cy="12" rx="12" ry="6"/>
      <ellipse cx="222" cy="16" rx="22" ry="5.5"/>
      <ellipse cx="238" cy="13.5" rx="11" ry="5"/>
    </g>

    <path d="M0,56 Q55,34 115,47 T230,44 T320,38 L320,62 L0,62 Z" fill="url(#${hillId})" opacity="0.58"/>

    <!-- 校舎 -->
    <g>
      <rect x="14" y="25" width="76" height="31" fill="#e9e4d5" stroke="#475569" stroke-width="0.8"/>
      <rect x="12" y="23" width="80" height="3" fill="#b7afa0" stroke="#475569" stroke-width="0.6"/>
      <rect x="64" y="19" width="16" height="6" fill="#dcd6c5" stroke="#475569" stroke-width="0.6"/>
      <line x1="14" y1="20.5" x2="64" y2="20.5" stroke="#64748b" stroke-width="0.7"/>
      ${[30, 39, 47].map((wy) =>
        [19, 30, 41, 52, 66, 77].map((wx) =>
          `<rect x="${wx}" y="${wy}" width="7" height="4.8" fill="#89b0c7" stroke="#5b7182" stroke-width="0.45"/>`
        ).join('')
      ).join('')}
      <circle cx="72" cy="22" r="2.2" fill="#fff" stroke="#475569" stroke-width="0.55"/>
      <path d="M72,22 L72,20.8 M72,22 L73,22.4" stroke="#1e293b" stroke-width="0.5"/>
    </g>

    <!-- 体育館 -->
    <g>
      <path d="M214,33 Q246,19 278,33 Z" fill="#9fb2bd" stroke="#475569" stroke-width="0.8"/>
      <rect x="216" y="33" width="60" height="23" fill="#dde3e6" stroke="#475569" stroke-width="0.8"/>
      <rect x="222" y="36" width="48" height="4.5" fill="#94b8cd" stroke="#5b7182" stroke-width="0.45"/>
      <line x1="234" y1="36" x2="234" y2="40.5" stroke="#5b7182" stroke-width="0.45"/>
      <line x1="246" y1="36" x2="246" y2="40.5" stroke="#5b7182" stroke-width="0.45"/>
      <line x1="258" y1="36" x2="258" y2="40.5" stroke="#5b7182" stroke-width="0.45"/>
      <rect x="240" y="47" width="12" height="9" fill="#64748b"/>
    </g>

    <!-- 樹木 -->
    <g>
      ${[[104, 44, 12], [122, 46, 9.5], [174, 47, 10], [198, 45, 11.5], [295, 44, 12.5], [312, 46, 9]]
        .map(([cx, cy, r]) => `
          <rect x="${f1(cx - 1.5)}" y="${f1(cy + 2)}" width="3" height="10" fill="#6b513e"/>
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="#4c8c64"/>
          <circle cx="${f1(cx - r * 0.25)}" cy="${f1(cy - r * 0.24)}" r="${f1(r * 0.68)}" fill="#67ad7b"/>
        `).join('')}
    </g>

    <!-- 防球ネット＆擁壁 -->
    <rect x="0" y="22" width="320" height="31" fill="url(#${fenceId})"/>
    <line x1="0" y1="22" x2="320" y2="22" stroke="#475569" stroke-width="1" stroke-opacity="0.5"/>
    ${posts}
    <rect x="0" y="51" width="320" height="6" fill="#9fb0a8" stroke="#4a5e56" stroke-width="0.6"/>
    <line x1="0" y1="43" x2="320" y2="43" stroke="#475569" stroke-width="0.8" stroke-opacity="0.5"/>

    <!-- グラウンド外周・ベンチ・スポーツジャグ -->
    <rect x="0" y="56" width="320" height="124" fill="#4f8368"/>
    <polygon points="0,56 320,56 320,180 0,180" fill="#3a6b52" fill-opacity="0.45"/>
    <polygon points="0,56 320,56 320,64 0,64" fill="#98a39c" fill-opacity="0.45"/>
    <g transform="translate(128,58)">
      <ellipse cx="14" cy="4.2" rx="15" ry="1.8" fill="#0d261a" fill-opacity="0.28"/>
      <rect x="0" y="-1.2" width="26" height="3.0" rx="0.6" fill="#b47b47" stroke="#1b2a24" stroke-width="0.6"/>
      <line x1="4" y1="1.8" x2="4" y2="4.2" stroke="#334155" stroke-width="1.2"/>
      <line x1="22" y1="1.8" x2="22" y2="4.2" stroke="#334155" stroke-width="1.2"/>
      <rect x="30" y="-2.5" width="4.5" height="6.2" rx="1" fill="#0284c7" stroke="#1b2a24" stroke-width="0.5"/>
      <rect x="30.8" y="-3.3" width="2.9" height="1.2" fill="#e2e8f0"/>
      <path d="M-8,3.6 L-2,3.6 L-3,-0.6 L-7,-0.6 Z" fill="#1e293b" stroke="#000" stroke-width="0.4"/>
    </g>
  `;
}

// 合宿専用背景（高原の夕映え・山並み・合宿所・テント・万国旗）
function renderBackdropCamp(uid, opts = {}) {
  const skyId = `${uid}_csky`;
  const bgMode = opts.bgMode || 'full';

  if (bgMode === 'silhouette') {
    return `
      <defs>
        <linearGradient id="${skyId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#4f95ec"/>
          <stop offset="65%" stop-color="#fbd38d"/>
          <stop offset="100%" stop-color="#fed7aa"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="320" height="60" fill="url(#${skyId})"/>
      <polygon points="0,56 48,26 98,48 164,20 226,46 278,29 320,50 320,58 0,58" fill="#5e9c84" opacity="0.72"/>
      <polygon points="10,33 46,20 82,33 82,56 10,56" fill="#d6c6ae"/>
      <polygon points="236,56 262,33 288,56" fill="#f3a673"/>
      <rect x="0" y="56" width="320" height="124" fill="#2b7e4f"/>
    `;
  }

  return `
    <defs>
      <linearGradient id="${skyId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#3b82f6"/>
        <stop offset="52%" stop-color="#93c5fd"/>
        <stop offset="82%" stop-color="#fde68a"/>
        <stop offset="100%" stop-color="#fed7aa"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="320" height="62" fill="url(#${skyId})"/>
    <g fill="#fffbeb" fill-opacity="0.78">
      <ellipse cx="116" cy="14" rx="18" ry="4.5"/>
      <ellipse cx="128" cy="12" rx="10" ry="4.5"/>
      <ellipse cx="212" cy="15" rx="16" ry="4"/>
    </g>
    <!-- 奥の山並み -->
    <polygon points="0,56 44,24 98,48 158,18 220,46 274,25 320,48 320,60 0,60" fill="#467a6f"/>
    <polygon points="158,18 176,30 162,32 150,27" fill="#d1fae5" fill-opacity="0.4"/>
    <polygon points="0,56 32,37 86,52 132,36 188,52 246,35 320,52 320,62 0,62" fill="#3a6b52"/>
    <!-- 針葉樹 -->
    ${[96, 108, 120, 198, 210, 222].map((tx, idx) => {
      const th = idx % 2 === 0 ? 15 : 12;
      return `<polygon points="${tx},${54 - th} ${tx - 5.5},54 ${tx + 5.5},54" fill="${idx % 2 === 0 ? '#1f5e42' : '#287250'}"/>`;
    }).join('')}
    <!-- 合宿所（ロッジ） -->
    <g>
      <polygon points="8,35 45,19 82,35" fill="#7c2d12" stroke="#1b2a24" stroke-width="0.9"/>
      <rect x="13" y="34" width="64" height="22" fill="#f5e6cf" stroke="#1b2a24" stroke-width="0.8"/>
      <rect x="20" y="39" width="10" height="7" fill="#fde047" stroke="#7c2d12" stroke-width="0.6"/>
      <rect x="36" y="39" width="10" height="7" fill="#fde047" stroke="#7c2d12" stroke-width="0.6"/>
      <rect x="52" y="39" width="10" height="7" fill="#fde047" stroke="#7c2d12" stroke-width="0.6"/>
      <rect x="65" y="42" width="8" height="14" fill="#9a3412" stroke="#1b2a24" stroke-width="0.6"/>
    </g>
    <!-- スポーツテント -->
    <g>
      <polygon points="234,56 264,31 294,56" fill="#f97316" stroke="#1b2a24" stroke-width="0.85"/>
      <polygon points="256,56 264,38 272,56" fill="#1e293b"/>
      <polygon points="264,31 294,56 280,56" fill="#000" fill-opacity="0.14"/>
      <line x1="234" y1="56" x2="225" y2="57" stroke="#f8fafc" stroke-width="0.8"/>
      <line x1="294" y1="56" x2="303" y2="57" stroke="#f8fafc" stroke-width="0.8"/>
    </g>
    <!-- キャンプのペナントガーランド -->
    <path d="M80,29 Q157,41 264,31" fill="none" stroke="#f8fafc" stroke-width="0.8" stroke-opacity="0.85"/>
    ${[
      [106, 33.8, '#ef4444'], [128, 35.6, '#facc15'], [152, 36.4, '#3b82f6'],
      [176, 36.1, '#f97316'], [200, 35.1, '#22c55e'], [224, 33.6, '#ef4444']
    ].map(([px, py, col]) => `
      <g transform="translate(${px},${py})">
        <g class="flag-wave" data-anim="1">
          <polygon points="-4,0 4,0 0,6.8" fill="${col}" stroke="#1b2a24" stroke-width="0.5"/>
        </g>
      </g>
    `).join('')}
    <!-- グラウンド -->
    <rect x="0" y="56" width="320" height="124" fill="#2b7e4f"/>
    <polygon points="0,56 320,56 320,64 0,64" fill="#8b7355" fill-opacity="0.34"/>
  `;
}

// 年末年始の休養専用背景（初日の出・富士山・雪化粧校舎・霜芝）
function renderBackdropNewYear(uid, opts = {}) {
  const skyId = `${uid}_nsky`;
  const bgMode = opts.bgMode || 'full';

  if (bgMode === 'silhouette') {
    return `
      <defs>
        <linearGradient id="${skyId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#38bdf8"/>
          <stop offset="65%" stop-color="#fde68a"/>
          <stop offset="100%" stop-color="#fed7aa"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="320" height="60" fill="url(#${skyId})"/>
      <circle cx="204" cy="34" r="14" fill="#f97316"/>
      <polygon points="88,58 150,18 170,18 232,58" fill="#476b8c"/>
      <polygon points="134,29 150,18 170,18 186,29 175,33 166,28 159,34 150,28 142,32" fill="#f8fafc"/>
      <rect x="0" y="56" width="320" height="124" fill="#4f8b6f"/>
      <ellipse cx="42" cy="64" rx="46" ry="8" fill="#f1f5f9" fill-opacity="0.72"/>
      <ellipse cx="282" cy="64" rx="48" ry="8" fill="#f1f5f9" fill-opacity="0.72"/>
    `;
  }

  return `
    <defs>
      <linearGradient id="${skyId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2563eb"/>
        <stop offset="48%" stop-color="#93c5fd"/>
        <stop offset="80%" stop-color="#fef3c7"/>
        <stop offset="100%" stop-color="#fdba74"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="320" height="62" fill="url(#${skyId})"/>
    <!-- 初日の出と光輪 -->
    <g transform="translate(204,34)">
      <circle class="sun-pulse" data-anim="1" cx="0" cy="0" r="24" fill="#fde68a"/>
      <circle cx="0" cy="0" r="15" fill="#fb923c"/>
      <circle cx="0" cy="0" r="11.5" fill="#fef08a"/>
    </g>
    <!-- 雪化粧の富士山シルエット -->
    <polygon points="82,58 148,16 172,16 238,58" fill="#3b6080"/>
    <polygon points="131,27 148,16 172,16 189,27 177,32 167,27 160,34 150,27 141,32" fill="#f8fafc"/>
    <!-- 遠景・雪の乗った校舎 -->
    <g>
      <rect x="14" y="29" width="66" height="27" fill="#e6dfd0" stroke="#475569" stroke-width="0.7"/>
      <rect x="12" y="26" width="70" height="4" rx="1.5" fill="#f8fafc" stroke="#94a3b8" stroke-width="0.5"/>
      ${[34, 43].map((wy) =>
        [19, 31, 43, 55, 67].map((wx) =>
          `<rect x="${wx}" y="${wy}" width="7" height="4.8" fill="#93c5fd" stroke="#5b7182" stroke-width="0.4"/>`
        ).join('')
      ).join('')}
    </g>
    <!-- 雪を乗せた木々 -->
    ${[[256, 44, 11], [278, 46, 9.5], [298, 43, 11.5]].map(([cx, cy, r]) => `
      <rect x="${f1(cx - 1.5)}" y="${f1(cy + 2)}" width="3" height="10" fill="#6b513e"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="#3d755a"/>
      <path d="M${f1(cx - r * 0.85)},${f1(cy - r * 0.2)} Q${cx},${f1(cy - r * 1.15)} ${f1(cx + r * 0.85)},${f1(cy - r * 0.2)} Q${cx},${f1(cy - r * 0.45)} ${f1(cx - r * 0.85)},${f1(cy - r * 0.2)} Z" fill="#f8fafc"/>
    `).join('')}
    <!-- 霜・雪のある冬休みグラウンド -->
    <rect x="0" y="56" width="320" height="124" fill="#478064"/>
    <polygon points="0,56 320,56 320,64 0,64" fill="#e2e8f0" fill-opacity="0.72"/>
    <ellipse cx="38" cy="70" rx="52" ry="11" fill="#f8fafc" fill-opacity="0.78"/>
    <ellipse cx="284" cy="70" rx="54" ry="11" fill="#f8fafc" fill-opacity="0.78"/>
    <ellipse cx="18" cy="170" rx="46" ry="12" fill="#f8fafc" fill-opacity="0.58"/>
    <ellipse cx="302" cy="170" rx="46" ry="12" fill="#f8fafc" fill-opacity="0.58"/>
  `;
}

// 門松（年末年始の休養用）
function renderKadomatsuProj(u, v) {
  const p = PR.proj(u, v, 0);
  const s = f2(p.s / PR.sMid);
  return `
    <g transform="translate(${f1(p.x)},${f1(p.yg)}) scale(${s})">
      <ellipse cx="0" cy="1" rx="6.8" ry="2.2" fill="#0d261a" fill-opacity="0.26"/>
      <!-- 竹3本 -->
      <rect x="-4.0" y="-17.5" width="3.0" height="11.5" rx="0.6" fill="#22c55e" stroke="#1b2a24" stroke-width="0.6"/>
      <ellipse cx="-2.5" cy="-17.5" rx="1.5" ry="0.9" fill="#dcfce7" stroke="#1b2a24" stroke-width="0.45"/>
      <rect x="1.0" y="-15.5" width="3.0" height="9.5" rx="0.6" fill="#16a34a" stroke="#1b2a24" stroke-width="0.6"/>
      <ellipse cx="2.5" cy="-15.5" rx="1.5" ry="0.9" fill="#dcfce7" stroke="#1b2a24" stroke-width="0.45"/>
      <rect x="-1.6" y="-21.5" width="3.2" height="15.5" rx="0.6" fill="#4ade80" stroke="#1b2a24" stroke-width="0.6"/>
      <ellipse cx="0" cy="-21.5" rx="1.6" ry="1.0" fill="#fef9c3" stroke="#1b2a24" stroke-width="0.45"/>
      <!-- 松の葉 -->
      <polygon points="-5.8,-7.5 -2,-11.5 2,-11.5 5.8,-7.5" fill="#14532d" stroke="#1b2a24" stroke-width="0.5"/>
      <!-- 藁の台座と紅白帯 -->
      <rect x="-5.2" y="-7.5" width="10.4" height="8.0" rx="1.2" fill="#d97706" stroke="#1b2a24" stroke-width="0.7"/>
      <rect x="-5.2" y="-5.2" width="10.4" height="1.8" fill="#ef4444"/>
      <rect x="-5.2" y="-3.4" width="10.4" height="1.6" fill="#f8fafc"/>
    </g>
  `;
}

// 合宿シャトル用ポールゲート
function renderGatePoleProj(u, v, color = '#ef4444') {
  const p = PR.proj(u, v, 0);
  const s = f2(p.s / PR.sMid);
  return `
    <g transform="translate(${f1(p.x)},${f1(p.yg)}) scale(${s})">
      <ellipse cx="1.6" cy="0.4" rx="3.2" ry="1.2" fill="#0d261a" fill-opacity="0.28"/>
      <line x1="0" y1="0" x2="0" y2="-16" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round"/>
      <g transform="translate(0,-15.5)">
        <g class="flag-wave" data-anim="1">
          <polygon points="0,0 7.2,2.0 0,4.5" fill="${color}" stroke="#1b2a24" stroke-width="0.55"/>
        </g>
      </g>
    </g>
  `;
}

function renderPitchB(withFlags = true) {
  let stripes = '';
  for (let i = 0; i < 10; i++) {
    const u0 = i * 0.1;
    const u1 = (i + 1) * 0.1;
    stripes += `<polygon points="${PR.poly([[u0, 0], [u1, 0], [u1, 1], [u0, 1]])}" fill="${i % 2 === 0 ? '#2f8a57' : '#389b63'}"/>`;
  }
  const apron = `<polygon points="${PR.poly([[-0.08, -0.05], [1.08, -0.05], [1.14, 1.12], [-0.14, 1.12]])}" fill="#256f46"/>`;
  const stroke = 'stroke="#f1f8f3" stroke-opacity="0.88" fill="none" stroke-linejoin="round"';
  const pkL = PR.proj(0.12, 0.5);
  const pkR = PR.proj(0.88, 0.5);

  const lines = `
    <polygon points="${PR.poly([[0,0],[1,0],[1,1],[0,1]])}" ${stroke} stroke-width="1.45"/>
    <path d="${PR.line(0.5, 0, 0, 0.5, 1, 0)}" ${stroke} stroke-width="1.25"/>
    <path d="${PR.circlePath(0.5, 0.5, 0.082, 0.195, 36)}" ${stroke} stroke-width="1.25"/>
    <circle cx="${f1(PR.proj(0.5,0.5).x)}" cy="${f1(PR.proj(0.5,0.5).yg)}" r="1.4" fill="#f1f8f3"/>

    <polygon points="${PR.poly([[0,0.18],[0.18,0.18],[0.18,0.82],[0,0.82]])}" ${stroke} stroke-width="1.2"/>
    <polygon points="${PR.poly([[0,0.31],[0.07,0.31],[0.07,0.69],[0,0.69]])}" ${stroke} stroke-width="1.15"/>
    <circle cx="${f1(pkL.x)}" cy="${f1(pkL.yg)}" r="1.2" fill="#f1f8f3"/>
    <path d="${PR.circlePath(0.12, 0.5, 0.082, 0.195, 28, (u) => u > 0.18)}" ${stroke} stroke-width="1.15"/>

    <polygon points="${PR.poly([[0.82,0.18],[1,0.18],[1,0.82],[0.82,0.82]])}" ${stroke} stroke-width="1.25"/>
    <polygon points="${PR.poly([[0.93,0.31],[1,0.31],[1,0.69],[0.93,0.69]])}" ${stroke} stroke-width="1.2"/>
    <circle cx="${f1(pkR.x)}" cy="${f1(pkR.yg)}" r="1.35" fill="#f1f8f3"/>
    <path d="${PR.circlePath(0.88, 0.5, 0.082, 0.195, 28, (u) => u < 0.82)}" ${stroke} stroke-width="1.2"/>
  `;
  return `${apron}${stripes}${lines}${withFlags ? renderCornerFlagProj(0, 0) + renderCornerFlagProj(1, 0) : ''}`;
}

function renderGoalB(rippleCls = 'net-ripple', impactCls = 'net-impact', impU = 1.072, impV = 0.40, impH = 19) {
  const vMin = 0.34, vMax = 0.66;
  const uFront = 1.0, uBack = 1.08;
  const H = 40, Hb = 36.5;

  let backMesh = '';
  for (let i = 1; i <= 5; i++) {
    const vt = vMin + ((vMax - vMin) * i) / 6;
    backMesh += PR.line(uBack, vt, 0, uBack, vt, Hb) + ' ';
  }
  for (let j = 1; j <= 4; j++) {
    const ht = (Hb * j) / 5;
    backMesh += PR.line(uBack, vMin, ht, uBack, vMax, ht) + ' ';
  }
  let farMesh = '';
  for (let j = 1; j <= 4; j++) {
    farMesh += PR.line(uFront, vMin, (H * j) / 5, uBack, vMin, (Hb * j) / 5) + ' ';
  }
  for (let i = 1; i <= 2; i++) {
    const ut = uFront + ((uBack - uFront) * i) / 3;
    const ht = H + ((Hb - H) * i) / 3;
    farMesh += PR.line(ut, vMin, 0, ut, vMin, ht) + ' ';
  }
  let nearMesh = '';
  for (let j = 1; j <= 4; j++) {
    nearMesh += PR.line(uFront, vMax, (H * j) / 5, uBack, vMax, (Hb * j) / 5) + ' ';
  }
  let roofMesh = '';
  for (let i = 1; i <= 4; i++) {
    const vt = vMin + ((vMax - vMin) * i) / 5;
    roofMesh += PR.line(uFront, vt, H, uBack, vt, Hb) + ' ';
  }
  roofMesh += PR.line(1.04, vMin, (H + Hb) * 0.5, 1.04, vMax, (H + Hb) * 0.5);

  const fFar = PR.proj(uFront, vMin, 0);
  const fNear = PR.proj(uFront, vMax, 0);
  const fFarT = PR.proj(uFront, vMin, H);
  const fNearT = PR.proj(uFront, vMax, H);
  const impact = PR.proj(impU, impV, impH);

  const back = `
    <polygon points="${PR.poly([[uFront,vMin],[uBack+0.015,vMin+0.01],[uBack+0.015,vMax+0.015],[uFront,vMax]])}" fill="#0d261a" fill-opacity="0.34"/>
    <polygon points="${PR.poly([[uFront,vMin,0],[uBack,vMin,0],[uBack,vMin,Hb],[uFront,vMin,H]])}" fill="#ffffff" fill-opacity="0.16" stroke="#dbeafe" stroke-opacity="0.7" stroke-width="0.7"/>
    <path d="${farMesh}" stroke="#f8fafc" stroke-opacity="0.52" stroke-width="0.55" fill="none"/>
    <g transform="translate(${f1(fFar.x)},${f1(fFar.yg)})">
      <g class="${rippleCls}" data-anim="${rippleCls ? '1' : '0'}">
        <g transform="translate(${f1(-fFar.x)},${f1(-fFar.yg)})">
          <polygon points="${PR.poly([[uBack,vMin,0],[uBack,vMax,0],[uBack,vMax,Hb],[uBack,vMin,Hb]])}" fill="#e2e8f0" fill-opacity="0.22" stroke="#f8fafc" stroke-opacity="0.82" stroke-width="0.8"/>
          <path d="${backMesh}" stroke="#ffffff" stroke-opacity="0.65" stroke-width="0.55" fill="none"/>
        </g>
      </g>
    </g>
    <path d="${PR.line(uFront,vMin,0,uBack,vMin,0)} ${PR.line(uBack,vMin,0,uBack,vMax,0)} ${PR.line(uBack,vMax,0,uFront,vMax,0)}" stroke="#e2e8f0" stroke-width="1.35" fill="none"/>
    <path d="${PR.line(uBack,vMin,0,uBack,vMin,Hb)} ${PR.line(uBack,vMax,0,uBack,vMax,Hb)} ${PR.line(uBack,vMin,Hb,uBack,vMax,Hb)}" stroke="#cbd5e1" stroke-width="1.15" fill="none"/>
    <line x1="${f1(fFar.x)}" y1="${f1(fFar.yg)}" x2="${f1(fFarT.x)}" y2="${f1(fFarT.y)}" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
    ${impactCls ? `<g transform="translate(${f1(impact.x)},${f1(impact.y)})"><circle class="${impactCls}" data-anim="1" cx="0" cy="0" r="8" fill="none" stroke="#fef08a" stroke-width="1.8"/></g>` : ''}
  `;

  const front = `
    <polygon points="${PR.poly([[uFront,vMin,H],[uBack,vMin,Hb],[uBack,vMax,Hb],[uFront,vMax,H]])}" fill="#ffffff" fill-opacity="0.14"/>
    <path d="${roofMesh}" stroke="#ffffff" stroke-opacity="0.5" stroke-width="0.55" fill="none"/>
    <polygon points="${PR.poly([[uFront,vMax,0],[uBack,vMax,0],[uBack,vMax,Hb],[uFront,vMax,H]])}" fill="#e2e8f0" fill-opacity="0.14" stroke="#f8fafc" stroke-opacity="0.72" stroke-width="0.7"/>
    <path d="${nearMesh}" stroke="#ffffff" stroke-opacity="0.5" stroke-width="0.5" fill="none"/>
    <line x1="${f1(fFarT.x)}" y1="${f1(fFarT.y + 1.0)}" x2="${f1(fNearT.x)}" y2="${f1(fNearT.y + 1.0)}" stroke="#334155" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="${f1(fFarT.x)}" y1="${f1(fFarT.y)}" x2="${f1(fNearT.x)}" y2="${f1(fNearT.y)}" stroke="#ffffff" stroke-width="2.9" stroke-linecap="round"/>
    <line x1="${f1(fNear.x)}" y1="${f1(fNear.yg)}" x2="${f1(fNearT.x)}" y2="${f1(fNearT.y)}" stroke="#334155" stroke-width="3.6" stroke-linecap="round"/>
    <line x1="${f1(fNear.x)}" y1="${f1(fNear.yg)}" x2="${f1(fNearT.x)}" y2="${f1(fNearT.y)}" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
  `;
  return { back, front };
}

/* 小アイコンパーツ（閃き電球・回復キラ星） */
function renderIdeaBulbSvg(delayFactor = 0) {
  const dSec = `${f2(getEffectiveTimings().durSec * delayFactor)}s`;
  return `
    <g transform="translate(0,-33)">
      <g class="idea-pop" data-anim="1" data-delay-factor="${delayFactor}" style="animation-delay:${dSec};">
        <circle cx="0" cy="0" r="4.0" fill="#fef08a" stroke="#1b2a24" stroke-width="0.75"/>
        <rect x="-1.6" y="3.2" width="3.2" height="2.0" rx="0.6" fill="#94a3b8" stroke="#1b2a24" stroke-width="0.5"/>
        <line x1="0" y1="-5.6" x2="0" y2="-7.2" stroke="#eab308" stroke-width="0.9" stroke-linecap="round"/>
        <line x1="-4.5" y1="-3.5" x2="-5.8" y2="-4.6" stroke="#eab308" stroke-width="0.9" stroke-linecap="round"/>
        <line x1="4.5" y1="-3.5" x2="5.8" y2="-4.6" stroke="#eab308" stroke-width="0.9" stroke-linecap="round"/>
      </g>
    </g>
  `;
}

function renderSparkleSvg(delayFactor = 0) {
  const dSec = `${f2(getEffectiveTimings().durSec * delayFactor)}s`;
  return `
    <g transform="translate(7.5,-26)">
      <g class="sparkle-pop" data-anim="1" data-delay-factor="${delayFactor}" style="animation-delay:${dSec};">
        <path d="M0,-4.5 L1.2,-1.2 L4.5,0 L1.2,1.2 L0,4.5 L-1.2,1.2 L-4.5,0 L-1.2,-1.2 Z" fill="#bbf7d0" stroke="#15803d" stroke-width="0.55"/>
      </g>
    </g>
  `;
}

/* =========================================================
   6. 全12メニューのSVGビルダー（絵柄B専用・bgMode対応）
========================================================= */
function buildBody(menuId, bgMode) {
  const uid = nextUid(`trb_${menuId}`);
  const tim = getEffectiveTimings();
  let content = '';

  switch (menuId) {
    /* 01. 走り込み（前回から背景簡略化を除き完全維持） */
    case 'run': {
      const uL = 0.25, uR = 0.75;
      const trackOuter = PR.stadiumPath(uL, uR, 0.430, 72);
      const trackL3 = PR.stadiumPath(uL, uR, 0.362, 72);
      const trackL2 = PR.stadiumPath(uL, uR, 0.295, 72);
      const trackIn = PR.stadiumPath(uL, uR, 0.228, 72);
      const startA = PR.proj(0.5, 0.5 + 0.228);
      const startB = PR.proj(0.5, 0.5 + 0.430);
      const coachP = PR.proj(1.01, 0.90);
      const cfg = [
        { anim: 'trackOrbitB_L2', flip: 'trackFlipB_L2', rv: 0.328, frac: 0.00, delay: 0,     limb: 0,     role: 'field', sweat: true,  face: 0 },
        { anim: 'trackOrbitB_L2', flip: 'trackFlipB_L2', rv: 0.328, frac: 0.25, delay: -0.25, limb: -0.35, role: 'field', sweat: false, face: 1 },
        { anim: 'trackOrbitB_L1', flip: 'trackFlipB_L1', rv: 0.262, frac: 0.50, delay: -0.50, limb: -0.62, role: 'field', sweat: true,  face: 2 },
        { anim: 'trackOrbitB_L1', flip: 'trackFlipB_L1', rv: 0.262, frac: 0.75, delay: -0.75, limb: -0.18, role: 'bib',   sweat: false, face: 3 }
      ];
      const runners = cfg.map((r) => {
        const pt = PR.stadiumPoint(r.frac, uL, uR, r.rv);
        const p = PR.proj(pt.u, pt.v, 0);
        return `<g data-anim="1" data-delay-factor="${r.delay}" transform="translate(${f1(p.x)},${f1(p.yg)}) scale(${f2(p.s / PR.sMid)})" style="animation:tr-${r.anim} var(--dur) linear infinite; animation-delay:${f2(tim.durSec * r.delay)}s;">
          ${renderPlayerSvg({ role: r.role, mode: 'run', dir: pt.dir, flipAnim: r.flip, delayFactor: r.delay, limbDelayFactor: r.limb, showSpeed: true, showSweat: r.sweat, faceIdx: r.face })}
        </g>`;
      }).join('');
      content = `
        ${renderBackdropB(uid, { bgMode })}
        <polygon points="${PR.poly([[-0.12,-0.04],[1.12,-0.04],[1.16,1.12],[-0.16,1.12]])}" fill="#2b7e4f"/>
        <path d="${trackOuter}" fill="#b85a3a" stroke="#1b2a24" stroke-width="0.9"/>
        <path d="${trackL3}" fill="#cc6b49" stroke="#f8fafc" stroke-width="0.9" stroke-opacity="0.85"/>
        <path d="${trackL2}" fill="#b85a3a" stroke="#f8fafc" stroke-width="0.9" stroke-opacity="0.85"/>
        <path d="${trackIn}" fill="#35945e" stroke="#f8fafc" stroke-width="1.35"/>
        <clipPath id="${uid}_in"><path d="${trackIn}"/></clipPath>
        <g clip-path="url(#${uid}_in)">
          ${[0,1,2,3,4,5].map((i) => `<polygon points="${PR.poly([[0.12+i*0.13,0.2],[0.185+i*0.13,0.2],[0.185+i*0.13,0.8],[0.12+i*0.13,0.8]])}" fill="#2c8151" fill-opacity="0.6"/>`).join('')}
        </g>
        <line x1="${f1(startA.x)}" y1="${f1(startA.yg)}" x2="${f1(startB.x)}" y2="${f1(startB.yg)}" stroke="#ffffff" stroke-width="1.6" stroke-dasharray="3 2"/>
        ${renderConeProj(0.36, 0.44, 0.9)}${renderConeProj(0.50, 0.44, 0.9)}${renderConeProj(0.64, 0.44, 0.9)}
        ${renderConeProj(0.43, 0.58, 0.9)}${renderConeProj(0.57, 0.58, 0.9)}
        ${runners}
        <g transform="translate(${f1(coachP.x)},${f1(coachP.yg)}) scale(${f2(coachP.s / PR.sMid)})">${renderPlayerSvg({ role: 'coach', mode: 'coach', dir: -1, faceIdx: 4 })}</g>
      `;
      break;
    }

    /* 02. シュート（前回から背景簡略化を除き完全維持） */
    case 'shoot': {
      const g = renderGoalB('net-ripple', 'net-impact');
      const feeder = PR.proj(0.52, 0.30), wait = PR.proj(0.40, 0.61), coach = PR.proj(0.24, 0.16);
      const shoot = PR.proj(0.54, 0.57), gk = PR.proj(0.955, 0.52), ball = PR.proj(0.64, 0.52, 0);
      content = `
        ${renderBackdropB(uid, { bgMode })}${renderPitchB()}
        <path d="${PR.line(0.52,0.32,0,0.64,0.52,0)}" stroke="#fef08a" stroke-width="1.1" stroke-dasharray="3.5 3" stroke-opacity="0.72" fill="none"/>
        <path d="${PR.line(0.64,0.52,0,1.0,0.40,0)}" stroke="#ffffff" stroke-width="1.25" stroke-dasharray="4 3" stroke-opacity="0.65" fill="none"/>
        ${renderConeProj(0.56, 0.62, 0.95)}${renderConeProj(0.45, 0.64, 0.95)}
        ${g.back}
        <g transform="translate(${f1(coach.x)},${f1(coach.yg)}) scale(${f2(coach.s / PR.sMid)})">${renderPlayerSvg({ role: 'coach', mode: 'coach', dir: 1, faceIdx: 4 })}</g>
        <g transform="translate(${f1(feeder.x)},${f1(feeder.yg)}) scale(${f2(feeder.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'kickFeed', dir: 1, faceIdx: 1 })}</g>
        <g transform="translate(${f1(wait.x)},${f1(wait.yg)}) scale(${f2(wait.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'idle', dir: 1, faceIdx: 2 })}</g>
        <g data-anim="1" transform="translate(${f1(shoot.x)},${f1(shoot.yg)}) scale(${f2(shoot.s / PR.sMid)})" style="animation:tr-shooterMoveB var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'field', mode: 'kickShoot', dir: 1, showSweat: true, faceIdx: 0 })}</g>
        <g transform="translate(${f1(ball.x)},${f1(ball.yg)})">
          <ellipse class="shot-impact" data-anim="1" cx="0" cy="0" rx="10" ry="4.5" fill="none" stroke="#fff" stroke-width="1.6"/>
          <g class="shot-dust" data-anim="1"><ellipse cx="-2" cy="0" rx="2.8" ry="1.3" fill="#e5e7eb" fill-opacity="0.72"/><ellipse cx="-5" cy="-1.5" rx="1.8" ry="1.0" fill="#fef08a" fill-opacity="0.65"/></g>
        </g>
        <g data-anim="1" transform="translate(${f1(gk.x)},${f1(gk.yg)}) scale(${f2(gk.s / PR.sMid)})" style="animation:tr-gkMoveB var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'gk', mode: 'gk', dir: -1, faceIdx: 5 })}</g>
        <ellipse data-anim="1" cx="0" cy="0" rx="3.4" ry="1.4" fill="#0d261a" fill-opacity="0.34" transform="translate(${f1(ball.x)},${f1(ball.yg)})" style="animation:tr-shootShdB var(--dur) linear infinite;"/>
        <g class="scene-ball" data-anim="1" transform="translate(${f1(ball.x)},${f1(ball.y)})" style="animation:tr-shootBallB var(--dur) linear infinite;">${renderBallSvg(3.2)}</g>
        ${g.front}${renderCornerFlagProj(1, 1)}
      `;
      break;
    }

    /* 03. パス回し（前回から背景簡略化を除き完全維持） */
    case 'pass': {
      const p1 = PR.proj(0.50, 0.24), p2 = PR.proj(0.24, 0.74), p3 = PR.proj(0.77, 0.71);
      const def = PR.proj(0.46, 0.58), coach = PR.proj(0.86, 0.14), ball = PR.proj(0.26, 0.72, 0);
      content = `
        ${renderBackdropB(uid, { bgMode })}${renderPitchB()}
        <polygon points="${PR.poly([[0.26,0.72],[0.50,0.255],[0.75,0.69]])}" fill="#fef08a" fill-opacity="0.06" stroke="#fef08a" stroke-width="1.35" stroke-dasharray="4 3" stroke-opacity="0.78"/>
        ${renderConeProj(0.50, 0.20, 0.95)}${renderConeProj(0.18, 0.77, 1.0)}${renderConeProj(0.83, 0.74, 1.0)}
        <g transform="translate(${f1(coach.x)},${f1(coach.yg)}) scale(${f2(coach.s / PR.sMid)})">${renderPlayerSvg({ role: 'coach', mode: 'coach', dir: -1, faceIdx: 4 })}</g>
        <g transform="translate(${f1(p1.x)},${f1(p1.yg)}) scale(${f2(p1.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'kickP1', dir: 1, faceIdx: 0 })}</g>
        <g data-anim="1" transform="translate(${f1(def.x)},${f1(def.yg)}) scale(${f2(def.s / PR.sMid)})" style="animation:tr-defMoveB var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'bib', mode: 'defRun', dir: -1, flipAnim: 'defFlip', showSweat: true, faceIdx: 3 })}</g>
        <ellipse data-anim="1" cx="0" cy="0" rx="3.4" ry="1.4" fill="#0d261a" fill-opacity="0.34" transform="translate(${f1(ball.x)},${f1(ball.yg)})" style="animation:tr-passShdB var(--dur) linear infinite;"/>
        <g class="scene-ball" data-anim="1" transform="translate(${f1(ball.x)},${f1(ball.y)})" style="animation:tr-passBallB var(--dur) linear infinite;">${renderBallSvg(3.2)}</g>
        <g transform="translate(${f1(p2.x)},${f1(p2.yg)}) scale(${f2(p2.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'kickP2', dir: 1, faceIdx: 1 })}</g>
        <g transform="translate(${f1(p3.x)},${f1(p3.yg)}) scale(${f2(p3.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'kickP3', dir: -1, faceIdx: 2 })}</g>
      `;
      break;
    }

    /* 04. ドリブル（5連コーンスラローム突破＋追いかけDF） */
    case 'dribble': {
      const dribInit = PR.proj(0.14, 0.52), chaseInit = PR.proj(0.08, 0.56);
      const ballInit = PR.proj(0.165, 0.52, 0), wait = PR.proj(0.12, 0.78), coach = PR.proj(0.84, 0.14);
      const wavePts = [[0.14,0.52],[0.27,0.38],[0.41,0.66],[0.55,0.38],[0.69,0.66],[0.85,0.50]]
        .map(([u, v]) => { const p = PR.proj(u, v); return `${f1(p.x)},${f1(p.yg)}`; }).join(' ');
      content = `
        ${renderBackdropB(uid, { bgMode })}${renderPitchB()}
        <polyline points="${wavePts}" fill="none" stroke="#fef08a" stroke-width="1.3" stroke-dasharray="4 3" stroke-opacity="0.78"/>
        ${renderConeProj(0.27, 0.52, 1.0, '#f97316')}
        ${renderConeProj(0.41, 0.52, 1.0, '#eab308')}
        ${renderConeProj(0.55, 0.52, 1.0, '#f97316')}
        ${renderConeProj(0.69, 0.52, 1.0, '#eab308')}
        ${renderConeProj(0.84, 0.36, 0.9, '#38bdf8')}${renderConeProj(0.84, 0.64, 0.9, '#38bdf8')}
        <g transform="translate(${f1(coach.x)},${f1(coach.yg)}) scale(${f2(coach.s / PR.sMid)})">${renderPlayerSvg({ role: 'coach', mode: 'coach', dir: -1, faceIdx: 4 })}</g>
        <g data-anim="1" transform="translate(${f1(chaseInit.x)},${f1(chaseInit.yg)}) scale(${f2(chaseInit.s / PR.sMid)})" style="animation:tr-dribChaseB var(--dur) linear infinite;">
          ${renderPlayerSvg({ role: 'bib', mode: 'run', dir: 1, flipAnim: 'dribbleFlip', limbDelayFactor: -0.45, showSweat: true, faceIdx: 3 })}
        </g>
        <g data-anim="1" transform="translate(${f1(dribInit.x)},${f1(dribInit.yg)}) scale(${f2(dribInit.s / PR.sMid)})" style="animation:tr-dribMoveB var(--dur) linear infinite;">
          ${renderPlayerSvg({ role: 'field', mode: 'run', dir: 1, flipAnim: 'dribbleFlip', showSpeed: true, showSweat: true, faceIdx: 0 })}
        </g>
        <ellipse data-anim="1" cx="0" cy="0" rx="3.4" ry="1.4" fill="#0d261a" fill-opacity="0.34" transform="translate(${f1(ballInit.x)},${f1(ballInit.yg)})" style="animation:tr-dribShdB var(--dur) linear infinite;"/>
        <g class="scene-ball" data-anim="1" transform="translate(${f1(ballInit.x)},${f1(ballInit.y)})" style="animation:tr-dribBallB var(--dur) linear infinite;">${renderBallSvg(3.2)}</g>
        <g transform="translate(${f1(wait.x)},${f1(wait.yg)}) scale(${f2(wait.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'idle', dir: 1, faceIdx: 1 })}</g>
      `;
      break;
    }

    /* 05. 守備・プレス（3枚DFライン連動スライド） */
    case 'defense': {
      const atk1 = PR.proj(0.22, 0.28), atk2 = PR.proj(0.22, 0.72), coach = PR.proj(0.84, 0.16);
      const df1 = PR.proj(0.40, 0.28), df2 = PR.proj(0.53, 0.43), df3 = PR.proj(0.56, 0.62);
      const ball = PR.proj(0.24, 0.28, 0);
      content = `
        ${renderBackdropB(uid, { bgMode })}${renderPitchB()}
        <g class="def-block-band" data-anim="1">
          <polygon points="${PR.poly([[0.43,0.22],[0.62,0.22],[0.62,0.74],[0.43,0.74]])}" fill="#f97316" fill-opacity="0.16" stroke="#fdba74" stroke-width="1.2" stroke-dasharray="4 3"/>
        </g>
        <path d="${PR.line(0.24,0.28,0,0.24,0.72,0)}" stroke="#fef08a" stroke-width="1.2" stroke-dasharray="3.5 3" stroke-opacity="0.72" fill="none"/>
        ${renderConeProj(0.72, 0.24, 0.9, '#38bdf8')}${renderConeProj(0.72, 0.76, 0.9, '#38bdf8')}
        <g transform="translate(${f1(coach.x)},${f1(coach.yg)}) scale(${f2(coach.s / PR.sMid)})">${renderPlayerSvg({ role: 'coach', mode: 'coach', dir: -1, faceIdx: 4 })}</g>
        <g transform="translate(${f1(atk1.x)},${f1(atk1.yg)}) scale(${f2(atk1.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'idle', dir: 1, faceIdx: 0 })}</g>
        <g data-anim="1" transform="translate(${f1(df1.x)},${f1(df1.yg)}) scale(${f2(df1.s / PR.sMid)})" style="animation:tr-defLine1B var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'bib', mode: 'defRun', dir: -1, showSweat: true, faceIdx: 1 })}</g>
        <g data-anim="1" transform="translate(${f1(df2.x)},${f1(df2.yg)}) scale(${f2(df2.s / PR.sMid)})" style="animation:tr-defLine2B var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'bib', mode: 'defRun', dir: -1, limbDelayFactor: -0.35, faceIdx: 2 })}</g>
        <g data-anim="1" transform="translate(${f1(df3.x)},${f1(df3.yg)}) scale(${f2(df3.s / PR.sMid)})" style="animation:tr-defLine3B var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'bib', mode: 'defRun', dir: -1, limbDelayFactor: -0.65, showSweat: true, faceIdx: 3 })}</g>
        <ellipse data-anim="1" cx="0" cy="0" rx="3.4" ry="1.4" fill="#0d261a" fill-opacity="0.34" transform="translate(${f1(ball.x)},${f1(ball.yg)})" style="animation:tr-defShdB var(--dur) linear infinite;"/>
        <g class="scene-ball" data-anim="1" transform="translate(${f1(ball.x)},${f1(ball.y)})" style="animation:tr-defBallB var(--dur) linear infinite;">${renderBallSvg(3.2)}</g>
        <g transform="translate(${f1(atk2.x)},${f1(atk2.yg)}) scale(${f2(atk2.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'idle', dir: 1, faceIdx: 5 })}</g>
      `;
      break;
    }

    /* 06. セットプレー（壁2人越えカーブ直接FK） */
    case 'setpiece': {
      const g = renderGoalB('net-ripple-fk', 'net-impact-fk');
      const kicker = PR.proj(0.46, 0.64), target = PR.proj(0.74, 0.30), coach = PR.proj(0.24, 0.20);
      const wall1 = PR.proj(0.73, 0.48), wall2 = PR.proj(0.73, 0.56);
      const gk = PR.proj(0.96, 0.47), ball = PR.proj(0.57, 0.57, 0);
      const curveGuide = `M${f1(PR.proj(0.57,0.57).x)},${f1(PR.proj(0.57,0.57).yg)} Q${f1(PR.proj(0.80,0.68,36).x)},${f1(PR.proj(0.80,0.68,36).y)} ${f1(PR.proj(1.00,0.39,22).x)},${f1(PR.proj(1.00,0.39,22).y)}`;
      const spotP = PR.proj(0.57, 0.57);
      content = `
        ${renderBackdropB(uid, { bgMode })}${renderPitchB()}
        <ellipse cx="${f1(spotP.x)}" cy="${f1(spotP.yg)}" rx="4.5" ry="1.8" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-opacity="0.8"/>
        <path d="${curveGuide}" stroke="#fef08a" stroke-width="1.35" stroke-dasharray="4 2.5" stroke-opacity="0.82" fill="none"/>
        ${g.back}
        <g transform="translate(${f1(coach.x)},${f1(coach.yg)}) scale(${f2(coach.s / PR.sMid)})">${renderPlayerSvg({ role: 'coach', mode: 'coach', dir: 1, faceIdx: 4 })}</g>
        <g data-anim="1" transform="translate(${f1(target.x)},${f1(target.yg)}) scale(${f2(target.s / PR.sMid)})" style="animation:tr-fkTargetB var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'field', mode: 'cheer', dir: 1, faceIdx: 1 })}</g>
        <g transform="translate(${f1(wall1.x)},${f1(wall1.yg)}) scale(${f2(wall1.s / PR.sMid)})">${renderPlayerSvg({ role: 'bib', mode: 'wallJump', dir: -1, faceIdx: 2 })}</g>
        <g transform="translate(${f1(wall2.x)},${f1(wall2.yg)}) scale(${f2(wall2.s / PR.sMid)})">${renderPlayerSvg({ role: 'bib', mode: 'wallJump', dir: -1, limbDelayFactor: 0.04, faceIdx: 3 })}</g>
        <g data-anim="1" transform="translate(${f1(gk.x)},${f1(gk.yg)}) scale(${f2(gk.s / PR.sMid)})" style="animation:tr-fkGkB var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'gk', mode: 'gk', dir: -1, faceIdx: 5 })}</g>
        <g data-anim="1" transform="translate(${f1(kicker.x)},${f1(kicker.yg)}) scale(${f2(kicker.s / PR.sMid)})" style="animation:tr-fkKickerB var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'field', mode: 'kickFk', dir: 1, showSweat: true, faceIdx: 0 })}</g>
        <g transform="translate(${f1(ball.x)},${f1(ball.yg)})"><ellipse class="shot-impact" data-anim="1" cx="0" cy="0" rx="10" ry="4.5" fill="none" stroke="#fff" stroke-width="1.6"/></g>
        <ellipse data-anim="1" cx="0" cy="0" rx="3.4" ry="1.4" fill="#0d261a" fill-opacity="0.34" transform="translate(${f1(ball.x)},${f1(ball.yg)})" style="animation:tr-fkShdB var(--dur) linear infinite;"/>
        <g class="scene-ball" data-anim="1" transform="translate(${f1(ball.x)},${f1(ball.y)})" style="animation:tr-fkBallB var(--dur) linear infinite;">${renderBallSvg(3.2)}</g>
        ${g.front}${renderCornerFlagProj(1, 1)}
      `;
      break;
    }

    /* 07. 戦術（脚付き作戦盤を使った配置・矢印・動きの確認） */
    case 'tactics': {
      const bL = PR.proj(0.24, 0.25), bR = PR.proj(0.74, 0.25);
      const coach = PR.proj(0.80, 0.35), ballFoot = PR.proj(0.29, 0.31);
      const p1 = PR.proj(0.22, 0.65), p2 = PR.proj(0.40, 0.78), p3 = PR.proj(0.60, 0.78), p4 = PR.proj(0.77, 0.66);
      const bx = Number(f1(bL.x)), bxW = Number(f1(bR.x - bL.x)), byTop = Number(f1(bL.yg - 54)), byH = 44;
      const innerX = bx + 4, innerY = byTop + 4, innerW = bxW - 8, innerH = byH - 8;
      content = `
        ${renderBackdropB(uid, { bgMode, calm: true })}
        <polygon points="${PR.poly([[-0.12,-0.04],[1.12,-0.04],[1.16,1.12],[-0.16,1.12]])}" fill="#2e8353"/>
        <path d="${PR.circlePath(0.50, 0.56, 0.34, 0.32, 40)}" fill="#3a9862" stroke="#f1f8f3" stroke-opacity="0.45" stroke-width="1.1"/>
        <!-- 作戦盤（大型ホワイトボード＋ピッチ図＋動くマグネット＋矢印） -->
        <g>
          <ellipse cx="${f1((bL.x + bR.x) / 2)}" cy="${f1(bL.yg + 1.5)}" rx="${f1(bxW * 0.54)}" ry="3.4" fill="#0d261a" fill-opacity="0.28"/>
          <line x1="${f1(bx + 12)}" y1="${f1(byTop + byH)}" x2="${f1(bx + 6)}" y2="${f1(bL.yg)}" stroke="#475569" stroke-width="2.4" stroke-linecap="round"/>
          <line x1="${f1(bx + bxW - 12)}" y1="${f1(byTop + byH)}" x2="${f1(bx + bxW - 6)}" y2="${f1(bR.yg)}" stroke="#475569" stroke-width="2.4" stroke-linecap="round"/>
          <rect x="${bx}" y="${byTop}" width="${bxW}" height="${byH}" rx="3.4" fill="#f8fafc" stroke="#1b2a24" stroke-width="1.6"/>
          <rect x="${innerX}" y="${innerY}" width="${innerW}" height="${innerH}" rx="1.6" fill="#2f855a" stroke="#1b2a24" stroke-width="0.75"/>
          <!-- ボード上のコート白線 -->
          <line x1="${f1(innerX + innerW / 2)}" y1="${innerY}" x2="${f1(innerX + innerW / 2)}" y2="${f1(innerY + innerH)}" stroke="#fff" stroke-opacity="0.72" stroke-width="0.8"/>
          <circle cx="${f1(innerX + innerW / 2)}" cy="${f1(innerY + innerH / 2)}" r="5.5" fill="none" stroke="#fff" stroke-opacity="0.72" stroke-width="0.8"/>
          <rect x="${innerX}" y="${f1(innerY + 9)}" width="11" height="18" fill="none" stroke="#fff" stroke-opacity="0.72" stroke-width="0.75"/>
          <rect x="${f1(innerX + innerW - 11)}" y="${f1(innerY + 9)}" width="11" height="18" fill="none" stroke="#fff" stroke-opacity="0.72" stroke-width="0.75"/>
          <!-- 作戦矢印ルート -->
          <path class="board-arrow-pulse" data-anim="1" d="M${f1(innerX + 26)},${f1(innerY + 26)} Q${f1(innerX + 38)},${f1(innerY + 17)} ${f1(innerX + 50)},${f1(innerY + 14)}" fill="none" stroke="#fef08a" stroke-width="1.7" stroke-dasharray="3 2"/>
          <path class="board-arrow-pulse-2" data-anim="1" d="M${f1(innerX + 46)},${f1(innerY + 11)} Q${f1(innerX + 62)},${f1(innerY + 16)} ${f1(innerX + 74)},${f1(innerY + 20)}" fill="none" stroke="#7dd3fc" stroke-width="1.6" stroke-dasharray="3 2"/>
          <!-- 移動マグネット（チーム主色 vs 相手オレンジ） -->
          <circle class="magnet-slide-a" data-anim="1" cx="${f1(innerX + 26)}" cy="${f1(innerY + 26)}" r="2.8" fill="var(--uni-main)" stroke="#fff" stroke-width="0.75"/>
          <circle class="magnet-slide-b" data-anim="1" cx="${f1(innerX + 34)}" cy="${f1(innerY + 11)}" r="2.8" fill="var(--uni-main)" stroke="#fff" stroke-width="0.75"/>
          <circle cx="${f1(innerX + 18)}" cy="${f1(innerY + 18)}" r="2.5" fill="var(--uni-main)" stroke="#fff" stroke-width="0.65"/>
          <circle class="magnet-slide-def" data-anim="1" cx="${f1(innerX + 63)}" cy="${f1(innerY + 22)}" r="2.6" fill="var(--uni-bib)" stroke="#fff" stroke-width="0.7"/>
          <circle cx="${f1(innerX + 76)}" cy="${f1(innerY + 14)}" r="2.5" fill="var(--uni-bib)" stroke="#fff" stroke-width="0.65"/>
          <rect x="${f1(bx + 14)}" y="${f1(byTop + byH - 1)}" width="${f1(bxW - 28)}" height="2.6" rx="1" fill="#64748b"/>
        </g>
        <g transform="translate(${f1(ballFoot.x)},${f1(ballFoot.yg)})">${renderBallSvg(2.8)}</g>
        <g transform="translate(${f1(coach.x)},${f1(coach.yg)}) scale(${f2(coach.s / PR.sMid)})">${renderPlayerSvg({ role: 'coach', mode: 'coach', dir: -1, faceIdx: 4 })}</g>
        <g transform="translate(${f1(p1.x)},${f1(p1.yg)}) scale(${f2(p1.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'nod', dir: 1, limbDelayFactor: 0, extraOverlay: renderIdeaBulbSvg(0), faceIdx: 0 })}</g>
        <g transform="translate(${f1(p2.x)},${f1(p2.yg)}) scale(${f2(p2.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'nod', dir: 1, limbDelayFactor: -0.35, extraOverlay: renderIdeaBulbSvg(-0.32), faceIdx: 1 })}</g>
        <g transform="translate(${f1(p3.x)},${f1(p3.yg)}) scale(${f2(p3.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'nod', dir: -1, limbDelayFactor: -0.6, faceIdx: 2 })}</g>
        <g transform="translate(${f1(p4.x)},${f1(p4.yg)}) scale(${f2(p4.s / PR.sMid)})">${renderPlayerSvg({ role: 'bib', mode: 'nod', dir: -1, limbDelayFactor: -0.18, extraOverlay: renderIdeaBulbSvg(-0.56), faceIdx: 3 })}</g>
      `;
      break;
    }

    /* 08. フィジカル（ミニハードル3台跳び＋マット体幹スクワット） */
    case 'physical': {
      const sq1 = PR.proj(0.32, 0.28), sq2 = PR.proj(0.56, 0.28), coach = PR.proj(0.84, 0.28);
      const hr1 = PR.proj(0.16, 0.74), hr2 = PR.proj(0.16, 0.74);
      content = `
        ${renderBackdropB(uid, { bgMode })}
        <polygon points="${PR.poly([[-0.12,-0.04],[1.12,-0.04],[1.16,1.12],[-0.16,1.12]])}" fill="#2b7e4f"/>
        <polygon points="${PR.poly([[0.04,0.12],[0.94,0.12],[0.96,0.92],[0.02,0.92]])}" fill="#35945e" stroke="#f1f8f3" stroke-opacity="0.55" stroke-width="1.1"/>
        ${renderMatProj(0.32, 0.29, 0.085, 0.08, '#38bdf8')}
        ${renderMatProj(0.56, 0.29, 0.085, 0.08, '#fb923c')}
        <path d="${PR.line(0.10,0.65,0,0.88,0.65,0)}" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1.1" stroke-dasharray="4 3" fill="none"/>
        <path d="${PR.line(0.10,0.83,0,0.88,0.83,0)}" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1.1" stroke-dasharray="4 3" fill="none"/>
        ${renderConeProj(0.12, 0.74, 0.9, '#ef4444')}${renderConeProj(0.86, 0.74, 0.9, '#ef4444')}
        <g transform="translate(${f1(sq1.x)},${f1(sq1.yg)}) scale(${f2(sq1.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'squat', dir: 1, showSweat: true, faceIdx: 1 })}</g>
        <g transform="translate(${f1(sq2.x)},${f1(sq2.yg)}) scale(${f2(sq2.s / PR.sMid)})">${renderPlayerSvg({ role: 'bib', mode: 'squat', dir: -1, limbDelayFactor: -0.5, showSweat: true, faceIdx: 2 })}</g>
        <g transform="translate(${f1(coach.x)},${f1(coach.yg)}) scale(${f2(coach.s / PR.sMid)})">${renderPlayerSvg({ role: 'coach', mode: 'coach', dir: -1, faceIdx: 4 })}</g>
        ${renderMiniHurdleProj(0.34, 0.74)}${renderMiniHurdleProj(0.52, 0.74)}${renderMiniHurdleProj(0.70, 0.74)}
        <g data-anim="1" data-delay-factor="-0.5" transform="translate(${f1(hr2.x)},${f1(hr2.yg)}) scale(${f2(hr2.s / PR.sMid)})" style="animation:tr-hurdleRunnerB var(--dur) linear infinite; animation-delay:${f2(tim.durSec * -0.5)}s;">
          ${renderPlayerSvg({ role: 'field', mode: 'hurdle', dir: 1, flipAnim: 'hurdleFlip', delayFactor: -0.5, limbDelayFactor: -0.35, showSpeed: true, faceIdx: 3 })}
        </g>
        <g data-anim="1" transform="translate(${f1(hr1.x)},${f1(hr1.yg)}) scale(${f2(hr1.s / PR.sMid)})" style="animation:tr-hurdleRunnerB var(--dur) linear infinite;">
          ${renderPlayerSvg({ role: 'field', mode: 'hurdle', dir: 1, flipAnim: 'hurdleFlip', showSpeed: true, showSweat: true, faceIdx: 0 })}
        </g>
      `;
      break;
    }

    /* 09. リカバリー・ストレッチ（穏やかな回復・汗非表示） */
    case 'recovery': {
      const s1 = PR.proj(0.24, 0.44), s2 = PR.proj(0.50, 0.39), s3 = PR.proj(0.76, 0.44), s4 = PR.proj(0.52, 0.74);
      const staff = PR.proj(0.16, 0.74), bottleP = PR.proj(0.84, 0.74);
      content = `
        ${renderBackdropB(uid, { bgMode, calm: true })}
        <polygon points="${PR.poly([[-0.12,-0.04],[1.12,-0.04],[1.16,1.12],[-0.16,1.12]])}" fill="#328a5c"/>
        <polygon points="${PR.poly([[0.04,0.14],[0.96,0.14],[0.98,0.92],[0.02,0.92]])}" fill="#3d9e6b" stroke="#dcfce7" stroke-opacity="0.45" stroke-width="1"/>
        ${renderMatProj(0.24, 0.45, 0.085, 0.095, '#38bdf8')}
        ${renderMatProj(0.50, 0.40, 0.085, 0.095, '#86efac')}
        ${renderMatProj(0.76, 0.45, 0.085, 0.095, '#a7f3d0')}
        ${renderMatProj(0.52, 0.75, 0.095, 0.09, '#7dd3fc')}
        <g transform="translate(${f1(s2.x)},${f1(s2.yg)})"><ellipse class="breath-ring" data-anim="1" cx="0" cy="0" rx="18" ry="6.5" fill="none" stroke="#dcfce7" stroke-width="1.3"/></g>
        <g transform="translate(${f1(s4.x)},${f1(s4.yg)})"><ellipse class="breath-ring" data-anim="1" cx="0" cy="0" rx="20" ry="7.2" fill="none" stroke="#bae6fd" stroke-width="1.3"/></g>
        <g transform="translate(${f1(bottleP.x)},${f1(bottleP.yg)})">
          <ellipse cx="0" cy="1" rx="8" ry="2.8" fill="#0d261a" fill-opacity="0.22"/>
          <rect x="-6" y="-2" width="11" height="3.2" rx="1" fill="#ffffff" stroke="#1b2a24" stroke-width="0.6"/>
          <rect x="6" y="-7.5" width="4.2" height="8.5" rx="1" fill="#0ea5e9" stroke="#1b2a24" stroke-width="0.6"/>
          <rect x="6.7" y="-9.2" width="2.8" height="1.8" fill="#f8fafc" stroke="#1b2a24" stroke-width="0.4"/>
        </g>
        <g transform="translate(${f1(s1.x)},${f1(s1.yg)}) scale(${f2(s1.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'stretchSide', dir: 1, limbDelayFactor: 0, extraOverlay: renderSparkleSvg(0), faceIdx: 0 })}</g>
        <g transform="translate(${f1(s2.x)},${f1(s2.yg)}) scale(${f2(s2.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'stretchBow', dir: 1, limbDelayFactor: -0.35, extraOverlay: renderSparkleSvg(-0.25), faceIdx: 1 })}</g>
        <g transform="translate(${f1(s3.x)},${f1(s3.yg)}) scale(${f2(s3.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'stretchSide', dir: -1, limbDelayFactor: -0.6, extraOverlay: renderSparkleSvg(-0.55), faceIdx: 2 })}</g>
        <g transform="translate(${f1(staff.x)},${f1(staff.yg)}) scale(${f2(staff.s / PR.sMid)})">${renderPlayerSvg({ role: 'staff', mode: 'coach', dir: 1, faceIdx: 5 })}</g>
        <g transform="translate(${f1(s4.x)},${f1(s4.yg)}) scale(${f2(s4.s / PR.sMid)})">${renderPlayerSvg({ role: 'bib', mode: 'stretchBow', dir: -1, limbDelayFactor: -0.15, extraOverlay: renderSparkleSvg(-0.75), faceIdx: 3 })}</g>
      `;
      break;
    }

    /* 10. 紅白戦（味方ユニ vs ビブス組の実戦形式・スコアボード付き・6人） */
    case 'scrimmage': {
      const g = renderGoalB('net-ripple-scrim', 'net-impact-scrim', 1.072, 0.46, 12);
      const sbP = PR.proj(0.50, 0.02);
      const atk1 = PR.proj(0.25, 0.56), atk2 = PR.proj(0.44, 0.31);
      const df1 = PR.proj(0.54, 0.64), df2 = PR.proj(0.64, 0.40);
      const gk = PR.proj(0.955, 0.52), coach = PR.proj(0.16, 0.22), ball = PR.proj(0.275, 0.56, 0);
      content = `
        ${renderBackdropB(uid, { bgMode })}${renderPitchB()}
        <!-- 紅白戦スコアボード（青ユニ vs 橙ビブス） -->
        <g transform="translate(${f1(sbP.x)},${f1(sbP.yg)})">
          <rect x="-15" y="-12" width="30" height="10" rx="2" fill="#1e293b" stroke="#fff" stroke-width="0.9"/>
          <rect x="-13" y="-10" width="11" height="6" rx="1" fill="var(--uni-main)"/>
          <rect x="2" y="-10" width="11" height="6" rx="1" fill="var(--uni-bib)"/>
          <circle cx="-7.5" cy="-7" r="1.4" fill="#fff"/>
          <circle cx="7.5" cy="-7" r="1.4" fill="#fff" fill-opacity="0.35"/>
          <line x1="-6" y1="-2" x2="-6" y2="2" stroke="#475569" stroke-width="1.3"/>
          <line x1="6" y1="-2" x2="6" y2="2" stroke="#475569" stroke-width="1.3"/>
        </g>
        <path d="${PR.line(0.44,0.53,0,0.70,0.36,0)}" stroke="#fef08a" stroke-width="1.15" stroke-dasharray="3.5 3" stroke-opacity="0.68" fill="none"/>
        <path d="${PR.line(0.70,0.36,0,1.00,0.46,0)}" stroke="#ffffff" stroke-width="1.15" stroke-dasharray="4 3" stroke-opacity="0.62" fill="none"/>
        ${g.back}
        <g transform="translate(${f1(coach.x)},${f1(coach.yg)}) scale(${f2(coach.s / PR.sMid)})">${renderPlayerSvg({ role: 'coach', mode: 'coach', dir: 1, faceIdx: 4 })}</g>
        <g data-anim="1" transform="translate(${f1(atk2.x)},${f1(atk2.yg)}) scale(${f2(atk2.s / PR.sMid)})" style="animation:tr-scrimAtk2B var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'field', mode: 'run', dir: 1, showSpeed: true, showSweat: true, faceIdx: 1 })}</g>
        <g data-anim="1" transform="translate(${f1(df2.x)},${f1(df2.yg)}) scale(${f2(df2.s / PR.sMid)})" style="animation:tr-scrimDef2B var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'bib', mode: 'defRun', dir: -1, limbDelayFactor: -0.4, faceIdx: 2 })}</g>
        <g data-anim="1" transform="translate(${f1(gk.x)},${f1(gk.yg)}) scale(${f2(gk.s / PR.sMid)})" style="animation:tr-scrimGkB var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'gk', mode: 'gkScrim', dir: -1, faceIdx: 5 })}</g>
        <g data-anim="1" transform="translate(${f1(atk1.x)},${f1(atk1.yg)}) scale(${f2(atk1.s / PR.sMid)})" style="animation:tr-scrimAtk1B var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'field', mode: 'run', dir: 1, showSpeed: true, limbDelayFactor: -0.22, faceIdx: 0 })}</g>
        <g data-anim="1" transform="translate(${f1(df1.x)},${f1(df1.yg)}) scale(${f2(df1.s / PR.sMid)})" style="animation:tr-scrimDef1B var(--dur) ease-in-out infinite;">${renderPlayerSvg({ role: 'bib', mode: 'defRun', dir: -1, showSweat: true, limbDelayFactor: -0.62, faceIdx: 3 })}</g>
        <ellipse data-anim="1" cx="0" cy="0" rx="3.4" ry="1.4" fill="#0d261a" fill-opacity="0.34" transform="translate(${f1(ball.x)},${f1(ball.yg)})" style="animation:tr-scrimShdB var(--dur) linear infinite;"/>
        <g class="scene-ball" data-anim="1" transform="translate(${f1(ball.x)},${f1(ball.y)})" style="animation:tr-scrimBallB var(--dur) linear infinite;">${renderBallSvg(3.2)}</g>
        ${g.front}${renderCornerFlagProj(1, 1)}
      `;
      break;
    }

    /* 11. 合宿（高原合宿所＆テント・シャトル強化ダッシュ・5人） */
    case 'camp': {
      const staff = PR.proj(0.15, 0.27), coach = PR.proj(0.87, 0.27);
      const coolerP = PR.proj(0.80, 0.30), cageP = PR.proj(0.22, 0.29);
      const lanes = [
        { anim: 'campRun1B', v: 0.44, delay: 0,     limb: 0,     role: 'field', sweat: true,  face: 0 },
        { anim: 'campRun2B', v: 0.60, delay: -0.33, limb: -0.35, role: 'field', sweat: true,  face: 1 },
        { anim: 'campRun3B', v: 0.76, delay: -0.66, limb: -0.62, role: 'bib',   sweat: true,  face: 3 }
      ];
      const runners = lanes.map((r) => {
        const p = PR.proj(0.20, r.v, 0);
        return `<g data-anim="1" data-delay-factor="${r.delay}" transform="translate(${f1(p.x)},${f1(p.yg)}) scale(${f2(p.s / PR.sMid)})" style="animation:tr-${r.anim} var(--dur) linear infinite; animation-delay:${f2(tim.durSec * r.delay)}s;">
          ${renderPlayerSvg({ role: r.role, mode: 'run', dir: 1, flipAnim: 'campFlipB', delayFactor: r.delay, limbDelayFactor: r.limb, showSpeed: true, showSweat: r.sweat, faceIdx: r.face })}
        </g>`;
      }).join('');
      content = `
        ${renderBackdropCamp(uid, { bgMode })}
        <polygon points="${PR.poly([[0.05,0.34],[0.95,0.34],[0.97,0.88],[0.03,0.88]])}" fill="#35945e" stroke="#f1f8f3" stroke-opacity="0.55" stroke-width="1.05"/>
        <path d="${PR.line(0.18,0.44,0,0.82,0.44,0)}" stroke="#fef08a" stroke-opacity="0.58" stroke-width="1.1" stroke-dasharray="4 3" fill="none"/>
        <path d="${PR.line(0.18,0.60,0,0.82,0.60,0)}" stroke="#ffffff" stroke-opacity="0.58" stroke-width="1.1" stroke-dasharray="4 3" fill="none"/>
        <path d="${PR.line(0.18,0.76,0,0.82,0.76,0)}" stroke="#fef08a" stroke-opacity="0.58" stroke-width="1.1" stroke-dasharray="4 3" fill="none"/>
        <!-- 合宿の給水ジャグ＆ボール入れ -->
        <g transform="translate(${f1(cageP.x)},${f1(cageP.yg)})">${renderBallSvg(2.7)}<g transform="translate(5.5,0)">${renderBallSvg(2.7)}</g></g>
        <g transform="translate(${f1(coolerP.x)},${f1(coolerP.yg)})">
          <rect x="-5" y="-6.5" width="7" height="6.8" rx="1" fill="#0284c7" stroke="#1b2a24" stroke-width="0.6"/>
          <rect x="-4" y="-8" width="5" height="1.6" fill="#e2e8f0" stroke="#1b2a24" stroke-width="0.4"/>
        </g>
        ${renderGatePoleProj(0.18, 0.37, '#facc15')}${renderGatePoleProj(0.82, 0.37, '#ef4444')}
        <g transform="translate(${f1(staff.x)},${f1(staff.yg)}) scale(${f2(staff.s / PR.sMid)})">${renderPlayerSvg({ role: 'staff', mode: 'coach', dir: 1, faceIdx: 2 })}</g>
        <g transform="translate(${f1(coach.x)},${f1(coach.yg)}) scale(${f2(coach.s / PR.sMid)})">${renderPlayerSvg({ role: 'coach', mode: 'coach', dir: -1, faceIdx: 4 })}</g>
        ${runners}
        ${renderGatePoleProj(0.18, 0.82, '#facc15')}${renderGatePoleProj(0.82, 0.82, '#ef4444')}
      `;
      break;
    }

    /* 12. 年末年始の休養（初日の出・富士山・門松・温かいお茶・汗非表示・4人） */
    case 'newyear': {
      const tableP = PR.proj(0.50, 0.45), ballP = PR.proj(0.68, 0.79);
      const p1 = PR.proj(0.26, 0.60), p2 = PR.proj(0.50, 0.68), p3 = PR.proj(0.74, 0.60);
      const coach = PR.proj(0.15, 0.76);
      const snowSvg = bgMode === 'full' ? `
        <g fill="#ffffff">
          <circle class="snow-drift-a" data-anim="1" cx="46" cy="24" r="1.4"/>
          <circle class="snow-drift-b" data-anim="1" cx="114" cy="18" r="1.2" style="animation-delay:-1.4s;"/>
          <circle class="snow-drift-a" data-anim="1" cx="176" cy="14" r="1.3" style="animation-delay:-2.8s;"/>
          <circle class="snow-drift-b" data-anim="1" cx="248" cy="22" r="1.5" style="animation-delay:-0.9s;"/>
          <circle class="snow-drift-a" data-anim="1" cx="292" cy="16" r="1.2" style="animation-delay:-3.7s;"/>
        </g>
      ` : '';
      content = `
        ${renderBackdropNewYear(uid, { bgMode })}
        ${renderKadomatsuProj(0.22, 0.25)}
        ${renderKadomatsuProj(0.78, 0.25)}
        <!-- お正月の赤い休憩マット -->
        ${renderMatProj(0.26, 0.61, 0.085, 0.085, '#dc2626')}
        ${renderMatProj(0.50, 0.69, 0.095, 0.085, '#f59e0b')}
        ${renderMatProj(0.74, 0.61, 0.085, 0.085, '#dc2626')}
        <!-- 温かいお茶＆みかんの休憩台 -->
        <g transform="translate(${f1(tableP.x)},${f1(tableP.yg)})">
          <ellipse cx="0" cy="4.2" rx="16" ry="3.2" fill="#0d261a" fill-opacity="0.22"/>
          <rect x="-13" y="-2.5" width="26" height="4.2" rx="1" fill="#b47b47" stroke="#1b2a24" stroke-width="0.7"/>
          <line x1="-10" y1="1.7" x2="-10" y2="4.2" stroke="#78350f" stroke-width="1.4"/>
          <line x1="10" y1="1.7" x2="10" y2="4.2" stroke="#78350f" stroke-width="1.4"/>
          <!-- みかん籠 -->
          <ellipse cx="-5" cy="-3.2" rx="4.2" ry="1.8" fill="#92400e" stroke="#1b2a24" stroke-width="0.5"/>
          <circle cx="-6.8" cy="-4.6" r="1.7" fill="#f97316" stroke="#1b2a24" stroke-width="0.4"/>
          <circle cx="-3.6" cy="-4.4" r="1.7" fill="#fb923c" stroke="#1b2a24" stroke-width="0.4"/>
          <circle cx="-5.2" cy="-6.2" r="1.6" fill="#f97316" stroke="#1b2a24" stroke-width="0.4"/>
          <!-- 湯呑み2個と湯気 -->
          <rect x="2.5" y="-6.2" width="3.2" height="3.8" rx="0.6" fill="#f8fafc" stroke="#1b2a24" stroke-width="0.5"/>
          <rect x="7.0" y="-6.2" width="3.2" height="3.8" rx="0.6" fill="#dcfce7" stroke="#1b2a24" stroke-width="0.5"/>
          <path class="steam-rise-1" data-anim="1" d="M4.1,-7.2 Q2.6,-10 4.6,-12.6" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round"/>
          <path class="steam-rise-2" data-anim="1" d="M8.6,-7.2 Q10.1,-10 8.1,-12.6" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round"/>
        </g>
        <!-- 紅白リボン付きのオフ用ボール -->
        <g transform="translate(${f1(ballP.x)},${f1(ballP.yg)})">
          <ellipse cx="0" cy="0.5" rx="4.2" ry="1.4" fill="#0d261a" fill-opacity="0.24"/>
          ${renderBallSvg(3.3)}
          <polygon points="0,-6.6 -3.5,-8.4 -3.2,-5.0" fill="#ef4444" stroke="#1b2a24" stroke-width="0.4"/>
          <polygon points="0,-6.6 3.5,-8.4 3.2,-5.0" fill="#f8fafc" stroke="#1b2a24" stroke-width="0.4"/>
        </g>
        <g transform="translate(${f1(p1.x)},${f1(p1.yg)}) scale(${f2(p1.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'idle', dir: 1, limbDelayFactor: 0, extraOverlay: renderSparkleSvg(0), faceIdx: 0 })}</g>
        <g transform="translate(${f1(p2.x)},${f1(p2.yg)}) scale(${f2(p2.s / PR.sMid)})">${renderPlayerSvg({ role: 'field', mode: 'nod', dir: 1, limbDelayFactor: -0.35, extraOverlay: renderSparkleSvg(-0.3), faceIdx: 1 })}</g>
        <g transform="translate(${f1(p3.x)},${f1(p3.yg)}) scale(${f2(p3.s / PR.sMid)})">${renderPlayerSvg({ role: 'bib', mode: 'stretchSide', dir: -1, limbDelayFactor: -0.58, extraOverlay: renderSparkleSvg(-0.6), faceIdx: 2 })}</g>
        <g transform="translate(${f1(coach.x)},${f1(coach.yg)}) scale(${f2(coach.s / PR.sMid)})">${renderPlayerSvg({ role: 'coach', mode: 'coach', dir: 1, faceIdx: 4 })}</g>
        ${snowSvg}
      `;
      break;
    }
  }

  return content;
}

// art: run shoot pass dribble defense setpiece tactics physical recovery scrimmage camp newyear
// skins: 監督・スタッフ以外の人物に順に当てる肌色（当てた人物は data-face="番号" の顔枠を持つ）
export function buildScene(art, { intensity = 'normal', background = 'full', skins = [], pat = '' } = {}) {
  timing = TIMING[intensity] || TIMING.normal;
  look = { skins, pat };
  figureNo = 0;
  return buildBody(art, background);
}
