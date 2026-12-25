// 引退の日のアニメーションの絵（docs/design/gemini/15_引退の日アニメーション_v1.html から移したもの）。SVG を直接組み立てる。
// 変えたのは、顔（ゲームの Face）・ユニフォーム（自校の色と柄）・立ち位置（targetY）だけ。
import { html, render } from './vendor/preact-htm.js';
import { FACE_SKIN, hairColor } from '../data/faceparts.js';
import { SHAPE_SPEC, eyeY } from '../data/faceart2d.js';
import { Face } from './portrait.js';

export const DURATION_MS = 6000;
export const HORIZON_Y = 232;
export const ROW_END_Y = 326;
export const CAPTAIN_STEP_Y = 18;
const WALK_DEPTH = 48;
const HEAD_SX = 1.25, HEAD_SY = 1.08;
const SVG_NS = 'http://www.w3.org/2000/svg';
const OUTLINE_COLOR = '#151d2b';

export function svgEl(tag, attrs, parent) {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const key in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, key)) {
        el.setAttribute(key, String(attrs[key]));
      }
    }
  }
  if (parent) {
    parent.appendChild(el);
  }
  return el;
}

/* =========================================================================
 * 2. Color & Easing Utilities
 * ========================================================================= */
function parseHex(hex) {
  if (typeof hex !== 'string') return { r: 29, g: 85, b: 209 };
  let clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  if (clean.length !== 6) return { r: 29, g: 85, b: 209 };
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return { r: 29, g: 85, b: 209 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function toHex(r, g, b) {
  const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const h = (v) => clampByte(v).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}

/**
 * Darkens (amount < 0) or lightens (amount > 0) a hex color.
 */
function shadeColor(hex, amount) {
  const c = parseHex(hex);
  if (amount >= 0) {
    return toHex(
      c.r + (255 - c.r) * amount,
      c.g + (255 - c.g) * amount,
      c.b + (255 - c.b) * amount
    );
  }
  const f = 1 + amount;
  return toHex(c.r * f, c.g * f, c.b * f);
}

function relativeLuminance(hex) {
  const c = parseHex(hex);
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function progress(t, start, end) {
  if (end <= start) return t >= end ? 1 : 0;
  return clamp01((t - start) / (end - start));
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutQuad(x) {
  return 1 - (1 - x) * (1 - x);
}

function lerp(a, b, x) {
  return a + (b - a) * x;
}

// 選手1人の全身。原点はスパイクの裏の中央。
export function createPlayerSVG(params) {
  const features = params.features;
  const skinColor = FACE_SKIN[features.skin];
  const hair = hairColor(features);
  const bald = features.hair === 15;
  const hairFill = bald ? skinColor : hair;
  const jerseyNumber = (params.number === 0 || params.number) ? String(params.number) : '';
  const primaryColor = params.shirt;
  const secondaryColor = params.alt;
  const patternColor = params.sub;
  const pattern = params.pattern || '';
  const isCaptain = Boolean(params.isCaptain);
  const shortsColor = params.shorts;
  const socksColor = params.socks;
  const finalEmotion = params.finalEmotion || 'smile';
  const uid = String(params.id);

  const kneeShade = shadeColor(skinColor, -0.14);
  const neckShade = shadeColor(skinColor, -0.16);
  const hairHighlight = shadeColor(hairFill, 0.34);
  const hairShadow = shadeColor(hairFill, -0.22);

  const group = svgEl('g', { class: 'player-root' });
  const defs = svgEl('defs', null, group);

  // Unique clipPath for the jersey torso pattern (solid / vertical stripe / chest band)
  const torsoShapeD = 'M -16 -34 Q 0 -35.5 16 -34 L 14.5 2 Q 0 3.5 -14.5 2 Z';
  const torsoClipId = 'torso-clip-' + uid;
  const torsoClip = svgEl('clipPath', { id: torsoClipId }, defs);
  svgEl('path', { d: torsoShapeD }, torsoClip);

  // --- LEGS (hip pivots at y = -45; cleats rest flush at y = 0) ---
  const legsGroup = svgEl('g', { class: 'player-legs' }, group);

  function buildLeg(side) {
    const isLeft = side < 0;
    const hipX = side * 7.6;
    const legPivot = svgEl('g', { transform: `translate(${hipX}, -45)` }, legsGroup);
    const legSwing = svgEl('g', null, legPivot);

    // Thigh (skin)
    svgEl('rect', {
      x: -4.6, y: -1, width: 9.2, height: 22, rx: 3,
      fill: skinColor, stroke: OUTLINE_COLOR, 'stroke-width': 2.3
    }, legSwing);

    // Rosy oval knee cap accent matching reference character art
    svgEl('ellipse', {
      cx: 0, cy: 15.5, rx: 3.1, ry: 2.6,
      fill: kneeShade, opacity: 0.72
    }, legSwing);

    // Knee-high soccer sock
    svgEl('rect', {
      x: -4.9, y: 18.5, width: 9.8, height: 21, rx: 2,
      fill: socksColor, stroke: OUTLINE_COLOR, 'stroke-width': 2.3
    }, legSwing);

    // Double horizontal cuff stripes near sock top
    svgEl('rect', {
      x: -3.9, y: 21.3, width: 7.8, height: 2.1,
      fill: secondaryColor
    }, legSwing);
    svgEl('rect', {
      x: -3.9, y: 24.8, width: 7.8, height: 2.1,
      fill: secondaryColor
    }, legSwing);

    // Slight leg shading stripe on side
    svgEl('rect', {
      x: 1.5, y: 28, width: 2.2, height: 10,
      fill: '#0b1322', opacity: 0.16
    }, legSwing);

    // Soccer cleat (extends slightly outward on each foot)
    const shoeX = isLeft ? -7.2 : -4.4;
    svgEl('rect', {
      x: shoeX, y: 37, width: 11.6, height: 8, rx: 3.6,
      fill: '#182235', stroke: '#0c121e', 'stroke-width': 2.2
    }, legSwing);

    // White sole cleats/studs
    const studBase = shoeX + 2.2;
    svgEl('rect', { x: studBase, y: 42.4, width: 1.8, height: 1.9, rx: 0.4, fill: '#f1f5f9' }, legSwing);
    svgEl('rect', { x: studBase + 3.0, y: 42.4, width: 1.8, height: 1.9, rx: 0.4, fill: '#f1f5f9' }, legSwing);
    svgEl('rect', { x: studBase + 6.0, y: 42.4, width: 1.8, height: 1.9, rx: 0.4, fill: '#f1f5f9' }, legSwing);

    return legSwing;
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // --- SHORTS (unified crisp shape bridging waist & upper thighs) ---
  const shortsGroup = svgEl('g', { class: 'player-shorts' }, group);
  svgEl('path', {
    d: 'M -14.8 -57.5 L 14.8 -57.5 L 15.2 -41.5 Q 15.2 -39.5 13 -39.5 L 2.2 -39.5 Q 1 -39.5 0.6 -41.5 L 0 -46 L -0.6 -41.5 Q -1 -39.5 -2.2 -39.5 L -13 -39.5 Q -15.2 -39.5 -15.2 -41.5 Z',
    fill: shortsColor,
    stroke: OUTLINE_COLOR,
    'stroke-width': 2.4,
    'stroke-linejoin': 'round'
  }, shortsGroup);
  // Subtle waistband & center hem line
  svgEl('path', {
    d: 'M -13.5 -52 L 13.5 -52',
    fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 1.5, opacity: 0.45
  }, shortsGroup);

  // --- UPPER BODY (pivots cleanly at the waist: world y = -56) ---
  const upperPivot = svgEl('g', { transform: 'translate(0, -56)' }, group);
  const upperBody = svgEl('g', { class: 'player-upper' }, upperPivot);

  // --- ARMS (anchored deep inside shoulders, continuous rounded shapes) ---
  function buildArm(side) {
    const isAnatomicalLeft = side > 0; // Players face camera
    const shoulderX = side * 16.5;
    const armPivot = svgEl('g', { transform: `translate(${shoulderX}, -29.5)` }, upperBody);
    const armSwing = svgEl('g', null, armPivot);

    // Forearm / skin extending firmly out of short sleeve
    svgEl('rect', {
      x: -3.2, y: 7, width: 6.4, height: 22.5, rx: 3.1,
      fill: skinColor, stroke: OUTLINE_COLOR, 'stroke-width': 2.3
    }, armSwing);

    // Simple rounded fist/hand matching reference style
    svgEl('circle', {
      cx: 0, cy: 30, r: 4.5,
      fill: skinColor, stroke: OUTLINE_COLOR, 'stroke-width': 2.3
    }, armSwing);

    // Short sleeve cap attached solidly to shoulder
    const sleeveD = side < 0
      ? 'M -1 -4.5 Q -4.8 -3 -5 1 L -4.4 10.5 L 3.8 10.5 L 3.8 -3.5 Z'
      : 'M 1 -4.5 Q 4.8 -3 5 1 L 4.4 10.5 L -3.8 10.5 L -3.8 -3.5 Z';

    svgEl('path', {
      d: sleeveD,
      fill: primaryColor, stroke: OUTLINE_COLOR, 'stroke-width': 2.3, 'stroke-linejoin': 'round'
    }, armSwing);

    // Sleeve cuff accent band
    svgEl('rect', {
      x: side < 0 ? -3.4 : -2.8, y: 7.4, width: 6.2, height: 2.4,
      fill: secondaryColor
    }, armSwing);

    // Captain armband on anatomical left sleeve
    if (isCaptain && isAnatomicalLeft) {
      svgEl('rect', {
        x: -3.9, y: 1.5, width: 8.6, height: 4.5, rx: 1,
        fill: '#f7c93e', stroke: OUTLINE_COLOR, 'stroke-width': 1.5
      }, armSwing);
      svgEl('rect', {
        x: -3.0, y: 3.1, width: 6.8, height: 1.3,
        fill: '#d94832'
      }, armSwing);
    }

    return armSwing;
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // --- TORSO & UNIFORM PATTERN ---
  const torsoGroup = svgEl('g', { class: 'player-torso' }, upperBody);

  // Solid back neck rim behind collar so torso always reads 3D when bowing
  svgEl('path', {
    d: 'M -8.5 -33.5 Q 0 -36.5 8.5 -33.5 L 8 -28 L -8 -28 Z',
    fill: shadeColor(primaryColor, -0.35),
    stroke: OUTLINE_COLOR,
    'stroke-width': 2.0
  }, torsoGroup);

  // Clipped jersey base + pattern
  const torsoFillGroup = svgEl('g', { 'clip-path': `url(#${torsoClipId})` }, torsoGroup);
  svgEl('rect', { x: -20, y: -38, width: 40, height: 44, fill: primaryColor }, torsoFillGroup);

  // 自校のユニフォームの柄（data/kits.js の v・h・half）
  if (pattern === 'v') {
    for (let sx = -13.5; sx <= 13.5; sx += 10.8) svgEl('rect', { x: sx - 2.7, y: -38, width: 5.4, height: 44, fill: patternColor }, torsoFillGroup);
  } else if (pattern === 'h') {
    for (let sy = -28; sy <= 0; sy += 11) svgEl('rect', { x: -20, y: sy, width: 40, height: 5.2, fill: patternColor }, torsoFillGroup);
  } else if (pattern === 'half') {
    svgEl('rect', { x: 0, y: -38, width: 20, height: 44, fill: patternColor }, torsoFillGroup);
  }

  // Subtle side shading on jersey for crisp volume (flat translucent, zero blur)
  svgEl('rect', { x: 8.5, y: -38, width: 12, height: 44, fill: '#0b1424', opacity: 0.14 }, torsoFillGroup);

  // Outer jersey thick outline
  svgEl('path', {
    d: torsoShapeD,
    fill: 'none',
    stroke: OUTLINE_COLOR,
    'stroke-width': 2.5,
    'stroke-linejoin': 'round'
  }, torsoGroup);

  // V-neck collar cutout base (skin) so neck rises seamlessly inside collar
  svgEl('path', {
    d: 'M -8 -34.2 L 0 -24.2 L 8 -34.2 Z',
    fill: skinColor
  }, torsoGroup);

  // Jersey number (explicitly requested parameter of player function)
  const numberGroup = svgEl('g', { class: 'player-number' }, torsoGroup);
  if (jerseyNumber) {
    // 背番号は地の色で白か濃紺。柄があるときは縁を太くする
    const numFill = !pattern && relativeLuminance(primaryColor) > 0.35 ? '#151d2b' : '#ffffff';
    const numStroke = numFill === '#ffffff' ? '#151d2b' : '#ffffff';
    const numStrokeW = pattern ? 2.9 : 2.0;
    const numY = -9.5;

    const numText = svgEl('text', {
      x: 0,
      y: numY,
      'text-anchor': 'middle',
      'font-size': jerseyNumber.length >= 2 ? 12.2 : 13.5,
      'font-weight': '900',
      'font-family': 'system-ui, -apple-system, Arial, sans-serif',
      fill: numFill,
      stroke: numStroke,
      'stroke-width': numStrokeW,
      'paint-order': 'stroke',
      'letter-spacing': '-0.5'
    }, numberGroup);
    numText.textContent = jerseyNumber;
  }

  // --- STURDY CONNECTED NECK (bridges deep inside torso collar to deep inside head) ---
  const neckGroup = svgEl('g', { class: 'player-neck' }, upperBody);
  svgEl('rect', {
    x: -6.4, y: -48, width: 12.8, height: 22.5, rx: 3,
    fill: skinColor,
    stroke: 'none'
  }, neckGroup);
  // Side outlines for neck connecting neatly from chin down to collar
  svgEl('line', { x1: -6.4, y1: -44, x2: -6.4, y2: -32.2, stroke: OUTLINE_COLOR, 'stroke-width': 2.2 }, neckGroup);
  svgEl('line', { x1: 6.4, y1: -44, x2: 6.4, y2: -32.2, stroke: OUTLINE_COLOR, 'stroke-width': 2.2 }, neckGroup);
  // Soft chin contact shadow under jaw (flat shape, zero blur)
  svgEl('ellipse', {
    cx: 0, cy: -36.5, rx: 6.6, ry: 3.4,
    fill: neckShade, opacity: 0.65
  }, neckGroup);

  // V-collar crisp accent trim drawn ON TOP of neck/torso seam so junction is razor clean
  svgEl('path', {
    d: 'M -8.6 -34.2 L 0 -24 L 8.6 -34.2',
    fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 4.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'
  }, upperBody);
  svgEl('path', {
    d: 'M -8.6 -34.2 L 0 -24 L 8.6 -34.2',
    fill: 'none', stroke: secondaryColor, 'stroke-width': 2.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'
  }, upperBody);

  // --- HEAD GROUP (anchored cleanly at chin-neck junction y = -37) ---
  const headPivot = svgEl('g', { transform: 'translate(0, -37)' }, upperBody);
  const headGroup = svgEl('g', { class: 'player-head' }, headPivot);

  // 顔はゲームの顔（ui/portrait.js の Face）をちびキャラの頭の大きさに合わせる
  const chin = SHAPE_SPEC[features.shape].chin;
  const fit = `scale(${HEAD_SX}, ${HEAD_SY}) translate(-24, ${-chin})`;
  render(html`<${Face} features=${features} smile=${0} hair=${hair} part="base"/>`, svgEl('g', { transform: fit }, headGroup));

  const faceFeatures = svgEl('g', { class: 'player-face-features' }, headGroup);
  // 目の高さは顔の形で違うので、表情は実際の目の位置へ寄せる
  const eyeShift = ((eyeY(features.shape) - chin) * HEAD_SY + 18.5) * 0.7;
  const faceExpr = svgEl('g', { transform: `translate(0, ${eyeShift.toFixed(2)})` }, faceFeatures);

  // Rosy cheek blush (flat translucent ovals - zero blur)
  const cheeks = svgEl('g', { opacity: 0.45 }, faceExpr);
  svgEl('ellipse', { cx: -12.5, cy: -13, rx: 4.8, ry: 2.8, fill: '#ea8676' }, cheeks);
  svgEl('ellipse', { cx: 12.5, cy: -13, rx: 4.8, ry: 2.8, fill: '#ea8676' }, cheeks);

  // Expression layer: NEUTRAL（ゲームの目・眉・鼻・口そのもの）
  const exprNeutral = svgEl('g', { class: 'expr-neutral' }, faceFeatures);
  render(html`<${Face} features=${features} smile=${0} hair=${hair} part="features"/>`, svgEl('g', { transform: fit }, exprNeutral));

  // Expression layer: BOW (calm closed eyes during transition into bow)
  const exprBow = svgEl('g', { class: 'expr-bow', opacity: 0 }, faceExpr);
  svgEl('path', { d: 'M -13 -18 Q -8.8 -14.8 -4.8 -18', fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, exprBow);
  svgEl('path', { d: 'M 4.8 -18 Q 8.8 -14.8 13 -18', fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, exprBow);
  svgEl('path', { d: 'M -3.6 -8.4 Q 0 -7.2 3.6 -8.4', fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 1.8, 'stroke-linecap': 'round' }, exprBow);

  // Expression layer: CRY (matching Image 1's glossy emotional teary eyes + sliding tears)
  const exprCry = svgEl('g', { class: 'expr-cry', opacity: 0 }, faceExpr);
  // Emotional upturned eyebrows
  svgEl('path', { d: 'M -13.5 -23 Q -9 -26.5 -4.8 -25.2', fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, exprCry);
  svgEl('path', { d: 'M 4.8 -25.2 Q 9 -26.5 13.5 -23', fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, exprCry);
  // Big glistening watery eyes
  svgEl('ellipse', { cx: -8.6, cy: -18.2, rx: 4.3, ry: 4.2, fill: '#1f4485', stroke: OUTLINE_COLOR, 'stroke-width': 1.8 }, exprCry);
  svgEl('ellipse', { cx: -8.6, cy: -16.8, rx: 3.1, ry: 2.0, fill: '#64b5f6' }, exprCry);
  svgEl('circle', { cx: -7.1, cy: -20, r: 1.6, fill: '#ffffff' }, exprCry);
  svgEl('circle', { cx: -10.1, cy: -16.6, r: 0.9, fill: '#ffffff' }, exprCry);
  svgEl('ellipse', { cx: 8.6, cy: -18.2, rx: 4.3, ry: 4.2, fill: '#1f4485', stroke: OUTLINE_COLOR, 'stroke-width': 1.8 }, exprCry);
  svgEl('ellipse', { cx: 8.6, cy: -16.8, rx: 3.1, ry: 2.0, fill: '#64b5f6' }, exprCry);
  svgEl('circle', { cx: 10.1, cy: -20, r: 1.6, fill: '#ffffff' }, exprCry);
  svgEl('circle', { cx: 7.1, cy: -16.6, r: 0.9, fill: '#ffffff' }, exprCry);
  // Emotional trembling sad-warm mouth
  svgEl('path', { d: 'M -5.2 -6.8 Q 0 -10.6 5.2 -6.8', fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 2.1, 'stroke-linecap': 'round' }, exprCry);
  // Animated teardrops
  const tearL = svgEl('path', {
    d: 'M -11 -14.5 C -13.3 -10.5 -13.4 -7.5 -11 -7.5 C -8.6 -7.5 -8.7 -10.5 -11 -14.5 Z',
    fill: '#9de0ff', stroke: '#2c6da4', 'stroke-width': 1.1
  }, exprCry);
  const tearR = svgEl('path', {
    d: 'M 10.8 -14 C 8.7 -10.5 8.6 -7.8 10.8 -7.8 C 13 -7.8 12.9 -10.5 10.8 -14 Z',
    fill: '#9de0ff', stroke: '#2c6da4', 'stroke-width': 1.1
  }, exprCry);

  // Expression layer: SMILE (proud grateful joyful smile)
  const exprSmile = svgEl('g', { class: 'expr-smile', opacity: 0 }, faceExpr);
  svgEl('path', { d: 'M -13.5 -24.5 Q -9 -27 -4.8 -24.5', fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 2.1, 'stroke-linecap': 'round' }, exprSmile);
  svgEl('path', { d: 'M 4.8 -24.5 Q 9 -27 13.5 -24.5', fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 2.1, 'stroke-linecap': 'round' }, exprSmile);
  // Happy arched crescent eyes
  svgEl('path', { d: 'M -12.8 -17.5 Q -8.8 -22.2 -4.8 -17.5', fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 2.6, 'stroke-linecap': 'round' }, exprSmile);
  svgEl('path', { d: 'M 4.8 -17.5 Q 8.8 -22.2 12.8 -17.5', fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 2.6, 'stroke-linecap': 'round' }, exprSmile);
  // Warm wide beaming mouth
  svgEl('path', {
    d: 'M -6.8 -10.6 Q 0 -10.4 6.8 -10.6 Q 5.8 -4.0 0 -4.0 Q -5.8 -4.0 -6.8 -10.6 Z',
    fill: '#9e3841', stroke: OUTLINE_COLOR, 'stroke-width': 1.9, 'stroke-linejoin': 'round'
  }, exprSmile);
  svgEl('path', {
    d: 'M -4.2 -5.8 Q 0 -7.6 4.2 -5.8 Q 2.6 -4.3 0 -4.3 Q -2.6 -4.3 -4.2 -5.8 Z',
    fill: '#f1858d'
  }, exprSmile);

  // Expression layer: CRY-SMILE (smiling proudly with glistening tears)
  const exprCrySmile = svgEl('g', { class: 'expr-crysmile', opacity: 0 }, faceExpr);
  svgEl('path', { d: 'M -13.5 -23.5 Q -9 -26.8 -4.8 -25.4', fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 2.1, 'stroke-linecap': 'round' }, exprCrySmile);
  svgEl('path', { d: 'M 4.8 -25.4 Q 9 -26.8 13.5 -23.5', fill: 'none', stroke: OUTLINE_COLOR, 'stroke-width': 2.1, 'stroke-linecap': 'round' }, exprCrySmile);
  svgEl('ellipse', { cx: -8.6, cy: -18.2, rx: 4.1, ry: 3.9, fill: '#1f4485', stroke: OUTLINE_COLOR, 'stroke-width': 1.8 }, exprCrySmile);
  svgEl('ellipse', { cx: -8.6, cy: -16.9, rx: 2.9, ry: 1.8, fill: '#64b5f6' }, exprCrySmile);
  svgEl('circle', { cx: -7.2, cy: -19.8, r: 1.5, fill: '#ffffff' }, exprCrySmile);
  svgEl('ellipse', { cx: 8.6, cy: -18.2, rx: 4.1, ry: 3.9, fill: '#1f4485', stroke: OUTLINE_COLOR, 'stroke-width': 1.8 }, exprCrySmile);
  svgEl('ellipse', { cx: 8.6, cy: -16.9, rx: 2.9, ry: 1.8, fill: '#64b5f6' }, exprCrySmile);
  svgEl('circle', { cx: 10.0, cy: -19.8, r: 1.5, fill: '#ffffff' }, exprCrySmile);
  // Gentle open happy grin
  svgEl('path', {
    d: 'M -6.2 -10.4 Q 0 -10.2 6.2 -10.4 Q 5.2 -4.8 0 -4.8 Q -5.2 -4.8 -6.2 -10.4 Z',
    fill: '#9e3841', stroke: OUTLINE_COLOR, 'stroke-width': 1.9, 'stroke-linejoin': 'round'
  }, exprCrySmile);
  svgEl('path', {
    d: 'M -3.8 -6.2 Q 0 -7.6 3.8 -6.2 Q 2.2 -5.0 0 -5.0 Q -2.2 -5.0 -3.8 -6.2 Z',
    fill: '#f1858d'
  }, exprCrySmile);
  // Single bright tear rolling down right cheek
  const tearSmileR = svgEl('path', {
    d: 'M 10.8 -14.2 C 8.6 -10.5 8.5 -7.5 10.8 -7.5 C 13.1 -7.5 13 -10.5 10.8 -14.2 Z',
    fill: '#9de0ff', stroke: '#2c6da4', 'stroke-width': 1.1
  }, exprCrySmile);

  // --- BOW CROWN DOME (rotates/lowers smoothly over face to read clearly as deep bow) ---
  const crownCap = svgEl('g', { class: 'player-crown', opacity: 0 }, headGroup);
  svgEl('path', {
    d: 'M -23.2 -14 C -24.5 -32 -14.5 -43 0 -43 C 14.5 -43 24.5 -32 23.2 -14 C 14 -6.5 -14 -6.5 -23.2 -14 Z',
    fill: hairFill, stroke: OUTLINE_COLOR, 'stroke-width': 2.6, 'stroke-linejoin': 'round'
  }, crownCap);
  // Glossy top arc on bowing head crown
  svgEl('path', {
    d: 'M -13 -28 Q 0 -36 13 -28',
    fill: 'none', stroke: hairHighlight, 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: 0.72
  }, crownCap);
  // Subtle whorl accent
  svgEl('path', {
    d: 'M -2 -22 Q 1 -25 3.5 -21.5',
    fill: 'none', stroke: hairShadow, 'stroke-width': 1.8, 'stroke-linecap': 'round'
  }, crownCap);

  return {
    group,
    parts: {
      leftLeg,
      rightLeg,
      upperBody,
      leftArm,
      rightArm,
      numberGroup,
      headGroup,
      faceFeatures,
      crownCap,
      exprNeutral,
      exprBow,
      exprCry,
      exprSmile,
      exprCrySmile,
      tearL,
      tearR,
      tearSmileR,
      finalEmotion
    }
  };
}

/**
 * Helper drawing the 6 distinct hair silhouettes with thick outline and glossy arc highlight.

/* =========================================================================
 * 4. Evening School Ground Background Builder (Wide-safe, no blur, no text)
 * ========================================================================= */
// 背景（夕方の校庭）。波打つ旗と、ただよう光の粒を返す。
export function buildBackground(layers, flagFill, flagStripe) {
  let moteNodes = [];
  const defs = layers.defs;
  const layerSky = layers.sky;
  const layerHills = layers.hills;
  const layerBuildings = layers.buildings;
  const layerTrees = layers.trees;
  const layerFlag = layers.flag;
  const layerFence = layers.fence;
  const layerGround = layers.ground;
  const layerForeground = layers.foreground;
  const layerAtmosphere = layers.atmosphere;

  // Sunset Sky Gradient (deep calm dusk indigo at top 0..60 for overlaid UI text, warm apricot at horizon)
  const skyGrad = svgEl('linearGradient', {
    id: 'sunset-sky-grad', x1: '0', y1: '-260', x2: '0', y2: String(HORIZON_Y),
    gradientUnits: 'userSpaceOnUse'
  }, defs);
  svgEl('stop', { offset: '0%', 'stop-color': '#1d2747' }, skyGrad);
  svgEl('stop', { offset: '48%', 'stop-color': '#2b365e' }, skyGrad);
  svgEl('stop', { offset: '66%', 'stop-color': '#65466d' }, skyGrad);
  svgEl('stop', { offset: '82%', 'stop-color': '#c7644f' }, skyGrad);
  svgEl('stop', { offset: '93%', 'stop-color': '#ee994d' }, skyGrad);
  svgEl('stop', { offset: '100%', 'stop-color': '#f9cc72' }, skyGrad);

  // Deep extended sky rect covering ultra-wide & tall 390x844 viewports
  svgEl('rect', {
    x: -1600, y: -2200, width: 4044, height: 2450,
    fill: 'url(#sunset-sky-grad)'
  }, layerSky);

  // Flat crisp sunset sun disk + concentric flat halo rings (no blur!)
  const sunX = 444;
  const sunY = 204;
  svgEl('circle', { cx: sunX, cy: sunY, r: 108, fill: '#f8b962', opacity: 0.12 }, layerSky);
  svgEl('circle', { cx: sunX, cy: sunY, r: 72, fill: '#f9ca6e', opacity: 0.18 }, layerSky);
  svgEl('circle', { cx: sunX, cy: sunY, r: 46, fill: '#ffe08b', opacity: 0.28 }, layerSky);
  svgEl('circle', { cx: sunX, cy: sunY, r: 28, fill: '#fff1bd', opacity: 0.92 }, layerSky);

  // Stylized crisp evening clouds kept strictly BELOW y = 72 so top 60px stays clean
  function addCloud(cx, cy, w, h, color, op) {
    const g = svgEl('g', { opacity: op }, layerSky);
    svgEl('ellipse', { cx: cx, cy: cy, rx: w * 0.5, ry: h * 0.5, fill: color }, g);
    svgEl('ellipse', { cx: cx - w * 0.24, cy: cy + h * 0.08, rx: w * 0.34, ry: h * 0.36, fill: color }, g);
    svgEl('ellipse', { cx: cx + w * 0.26, cy: cy + h * 0.1, rx: w * 0.32, ry: h * 0.32, fill: color }, g);
  }
  addCloud(140, 86, 128, 19, '#e7a078', 0.48);
  addCloud(690, 92, 146, 20, '#df9374', 0.44);
  addCloud(320, 108, 106, 14, '#f7c482', 0.38);
  addCloud(565, 118, 92, 12, '#f9cc86', 0.38);
  addCloud(-80, 106, 130, 16, '#cc8473', 0.36);
  addCloud(930, 102, 136, 18, '#cc8473', 0.36);
  // Subtle tiny far evening crescent moon? Keep sky clean & minimal for text!

  // Distant hills matching Image 2's soft rolling ridges bathed in sunset shadow
  svgEl('path', {
    d: 'M -1600 236 L -1600 186 Q -1100 154 -720 188 Q -320 212 -40 176 Q 210 150 420 186 Q 640 148 920 178 Q 1300 210 2444 176 L 2444 236 Z',
    fill: '#5c4b62'
  }, layerHills);
  svgEl('path', {
    d: 'M -1600 236 L -1600 204 Q -1050 184 -660 206 Q -240 220 40 198 Q 280 184 520 208 Q 760 184 1080 204 Q 1550 222 2444 198 L 2444 236 Z',
    fill: '#464d56'
  }, layerHills);

  // --- SCHOOL BUILDING (Left, matching Image 1 & 2 layout + rooftop clock) ---
  const schoolG = svgEl('g', { class: 'school-building' }, layerBuildings);
  // Penthouse stairwell box with iconic round clock (no digits, crisp hands at ~4:50 PM)
  svgEl('rect', {
    x: 240, y: 100, width: 46, height: 28,
    fill: '#d1b59d', stroke: '#1f2534', 'stroke-width': 2.2, 'stroke-linejoin': 'round'
  }, schoolG);
  svgEl('rect', { x: 237, y: 98, width: 52, height: 5, fill: '#887475', stroke: '#1f2534', 'stroke-width': 1.8 }, schoolG);
  // Clock housing & hands
  svgEl('circle', { cx: 263, cy: 114, r: 8.6, fill: '#f6efe4', stroke: '#1f2534', 'stroke-width': 1.9 }, schoolG);
  svgEl('line', { x1: 263, y1: 107.2, x2: 263, y2: 108.8, stroke: '#1f2534', 'stroke-width': 1.3 }, schoolG);
  svgEl('line', { x1: 263, y1: 119.2, x2: 263, y2: 120.8, stroke: '#1f2534', 'stroke-width': 1.3 }, schoolG);
  svgEl('line', { x1: 256.2, y1: 114, x2: 257.8, y2: 114, stroke: '#1f2534', 'stroke-width': 1.3 }, schoolG);
  svgEl('line', { x1: 268.2, y1: 114, x2: 269.8, y2: 114, stroke: '#1f2534', 'stroke-width': 1.3 }, schoolG);
  // Hands (~4:50 PM)
  svgEl('line', { x1: 263, y1: 114, x2: 266.2, y2: 117.4, stroke: '#1f2534', 'stroke-width': 1.8, 'stroke-linecap': 'round' }, schoolG);
  svgEl('line', { x1: 263, y1: 114, x2: 258.5, y2: 111.5, stroke: '#1f2534', 'stroke-width': 1.4, 'stroke-linecap': 'round' }, schoolG);
  svgEl('circle', { cx: 263, cy: 114, r: 1.1, fill: '#b83c35' }, schoolG);

  // Main 3-story cream facade bathed in golden evening hue
  svgEl('rect', {
    x: 64, y: 128, width: 268, height: 104,
    fill: '#d6baa2', stroke: '#1f2534', 'stroke-width': 2.2
  }, schoolG);
  // Warm sunset right-edge highlight facing the setting sun
  svgEl('rect', { x: 323, y: 130, width: 7.5, height: 100, fill: '#f2ba84', opacity: 0.55 }, schoolG);
  // Roof parapet ledge + underside shadow
  svgEl('rect', {
    x: 59, y: 124, width: 278, height: 7,
    fill: '#8e7c7b', stroke: '#1f2534', 'stroke-width': 2.0
  }, schoolG);
  svgEl('rect', { x: 65, y: 131, width: 266, height: 4, fill: '#7f696d', opacity: 0.45 }, schoolG);

  // 6 columns x 3 rows of windows catching warm sunset reflections
  const winStartX = 82;
  const winGapX = 40;
  const winW = 29;
  const winH = 16.5;
  const winRows = [142, 169, 196];
  for (let r = 0; r < winRows.length; r++) {
    for (let c = 0; c < 6; c++) {
      const wx = winStartX + c * winGapX;
      const wy = winRows[r];
      const glassColor = r === 0 ? '#5b677f' : (r === 1 ? '#4d5870' : '#3d475e');
      svgEl('rect', {
        x: wx, y: wy, width: winW, height: winH, rx: 1,
        fill: glassColor, stroke: '#1f2534', 'stroke-width': 1.5
      }, schoolG);
      // Warm sunset diagonal pane highlight
      if (r < 2) {
        svgEl('path', {
          d: `M ${wx + winW - 10} ${wy + 1} L ${wx + winW - 1} ${wy + 1} L ${wx + winW - 1} ${wy + 9} Z`,
          fill: '#f5a96b', opacity: r === 0 ? 0.52 : 0.34
        }, schoolG);
      }
      // Center mullion
      svgEl('line', {
        x1: wx + winW / 2, y1: wy, x2: wx + winW / 2, y2: wy + winH,
        stroke: '#273145', 'stroke-width': 1.2
      }, schoolG);
    }
  }
  // Subtle floor trim bands
  svgEl('line', { x1: 65, y1: 163, x2: 331, y2: 163, stroke: '#a88f7e', 'stroke-width': 1.2 }, schoolG);
  svgEl('line', { x1: 65, y1: 190, x2: 331, y2: 190, stroke: '#a88f7e', 'stroke-width': 1.2 }, schoolG);

  // --- GYMNASIUM (Right, matching Image 1 & 2 layout) ---
  const gymG = svgEl('g', { class: 'gymnasium' }, layerBuildings);
  // Main body
  svgEl('rect', {
    x: 560, y: 150, width: 220, height: 82,
    fill: '#cbb5ad', stroke: '#1f2534', 'stroke-width': 2.2
  }, gymG);
  // Sunset rim light along left wall facing sun
  svgEl('rect', { x: 561, y: 152, width: 8, height: 78, fill: '#f2be89', opacity: 0.58 }, gymG);
  // Curved arched roof
  svgEl('path', {
    d: 'M 548 152 Q 670 112 792 152 Z',
    fill: '#666b80', stroke: '#1f2534', 'stroke-width': 2.3, 'stroke-linejoin': 'round'
  }, gymG);
  // Warm sunset sheen on left slope of arched roof
  svgEl('path', {
    d: 'M 556 150 Q 618 128 670 132 Q 618 136 566 151 Z',
    fill: '#e39b6d', opacity: 0.28
  }, gymG);
  // Horizontal eaves shadow
  svgEl('rect', { x: 561, y: 152, width: 218, height: 5, fill: '#6c5a60', opacity: 0.42 }, gymG);
  // Long horizontal clerestory window band
  svgEl('rect', {
    x: 582, y: 168, width: 176, height: 18, rx: 1,
    fill: '#4c5b75', stroke: '#1f2534', 'stroke-width': 1.6
  }, gymG);
  svgEl('rect', { x: 583, y: 169, width: 70, height: 7, fill: '#f2ab6e', opacity: 0.34 }, gymG);
  for (let mx = 610; mx < 756; mx += 29) {
    svgEl('line', { x1: mx, y1: 168, x2: mx, y2: 186, stroke: '#252d3e', 'stroke-width': 1.4 }, gymG);
  }
  // Double entrance doors centered
  svgEl('rect', {
    x: 647, y: 199, width: 46, height: 33,
    fill: '#3c4357', stroke: '#1f2534', 'stroke-width': 1.8
  }, gymG);
  svgEl('line', { x1: 670, y1: 199, x2: 670, y2: 232, stroke: '#1f2534', 'stroke-width': 1.5 }, gymG);

  // --- SMALL WOODEN BENCH near baseline (subtle nostalgic detail matching Image 2) ---
  svgEl('rect', { x: 374, y: 221, width: 32, height: 4, rx: 1, fill: '#7f543b', stroke: '#1f2534', 'stroke-width': 1.4 }, layerBuildings);
  svgEl('line', { x1: 379, y1: 225, x2: 379, y2: 232, stroke: '#2a303f', 'stroke-width': 2 }, layerBuildings);
  svgEl('line', { x1: 401, y1: 225, x2: 401, y2: 232, stroke: '#2a303f', 'stroke-width': 2 }, layerBuildings);

  // --- TREES & BUSHES (layered domes matching Image 2, tinted for sunset) ---
  function addTree(cx, cy, r, sunDir) {
    const g = svgEl('g', null, layerTrees);
    svgEl('circle', { cx: cx, cy: cy, r: r, fill: '#2e4a3d', stroke: '#1c262b', 'stroke-width': 2.0 }, g);
    svgEl('circle', { cx: cx + sunDir * r * 0.16, cy: cy - r * 0.14, r: r * 0.72, fill: '#3f6246' }, g);
    svgEl('circle', { cx: cx + sunDir * r * 0.34, cy: cy - r * 0.28, r: r * 0.38, fill: '#7f8449', opacity: 0.7 }, g);
  }
  // Far left / right extensions for wide screens
  addTree(-140, 212, 34, 1);
  addTree(-92, 206, 40, 1);
  addTree(-20, 214, 34, 1);
  addTree(24, 202, 42, 1);
  // Between school and gym
  addTree(356, 206, 33, 1);
  addTree(398, 216, 26, 1);
  addTree(514, 214, 28, -1);
  addTree(546, 206, 32, -1);
  // Right of gym + wide extension
  addTree(812, 204, 42, -1);
  addTree(862, 214, 34, -1);
  addTree(930, 206, 38, -1);
  addTree(996, 214, 32, -1);

  // --- CLUB FLAG (between school and gym, cleanly framed against glowing sunset sky) ---
  const poleX = 476;
  // Pole shadow & metal pole
  svgEl('line', {
    x1: poleX, y1: 232, x2: poleX, y2: 100,
    stroke: '#1e2432', 'stroke-width': 5.2, 'stroke-linecap': 'round'
  }, layerFlag);
  svgEl('line', {
    x1: poleX, y1: 232, x2: poleX, y2: 100,
    stroke: '#b5bec9', 'stroke-width': 2.5, 'stroke-linecap': 'round'
  }, layerFlag);
  svgEl('circle', {
    cx: poleX, cy: 99, r: 3.4,
    fill: '#e3b95d', stroke: '#1e2432', 'stroke-width': 1.4
  }, layerFlag);

  // Dynamic waving flag path + central stripe (colored to match team)
  const flagPathEl = svgEl('path', {
    fill: flagFill, stroke: '#151d2b', 'stroke-width': 2.0, 'stroke-linejoin': 'round'
  }, layerFlag);
  const flagStripeEl = svgEl('path', {
    fill: 'none', stroke: flagStripe, 'stroke-width': 5.6, 'stroke-linecap': 'butt'
  }, layerFlag);
  const wave = (phase) => updateFlagWave(flagPathEl, flagStripeEl, phase);
  wave(0.8);

  // --- HIGH BALL-STOP FENCE (防球ネット stretching across full width) ---
  const fenceTop = 122;
  const fenceBottom = 226;
  // Fine horizontal wires
  for (let fy = fenceTop + 4; fy < fenceBottom; fy += 18) {
    svgEl('line', {
      x1: -1600, y1: fy, x2: 2444, y2: fy,
      stroke: '#252d3d', 'stroke-width': 0.9, opacity: 0.44
    }, layerFence);
  }
  // Fine vertical mesh wires
  for (let fx = -600; fx <= 1460; fx += 24) {
    svgEl('line', {
      x1: fx, y1: fenceTop, x2: fx, y2: fenceBottom,
      stroke: '#252d3d', 'stroke-width': 0.7, opacity: 0.25
    }, layerFence);
  }
  // Top rail bar
  svgEl('line', {
    x1: -1600, y1: fenceTop, x2: 2444, y2: fenceTop,
    stroke: '#263042', 'stroke-width': 2.1
  }, layerFence);
  // Sturdy main fence poles
  for (let px = -580; px <= 1460; px += 102) {
    svgEl('rect', {
      x: px - 2.2, y: fenceTop - 2, width: 4.4, height: fenceBottom - fenceTop + 6,
      fill: '#2d3548', stroke: '#19202e', 'stroke-width': 1.1
    }, layerFence);
    // Warm sunset side glint on pole
    svgEl('line', {
      x1: px + (px < 444 ? 1.2 : -1.2), y1: fenceTop, x2: px + (px < 444 ? 1.2 : -1.2), y2: fenceBottom,
      stroke: '#e3a572', 'stroke-width': 0.8, opacity: 0.35
    }, layerFence);
  }
  // Low concrete curb wall along base of fence
  svgEl('rect', {
    x: -1600, y: 223, width: 4044, height: 11,
    fill: '#3a414c', stroke: '#1d2430', 'stroke-width': 1.5
  }, layerFence);

  // --- EVENING SOCCER PITCH (warm golden-olive mowed stripes + chalk lines) ---
  const pitchGrad = svgEl('linearGradient', {
    id: 'pitch-sunset-grad', x1: '0', y1: String(HORIZON_Y), x2: '0', y2: '540',
    gradientUnits: 'userSpaceOnUse'
  }, defs);
  svgEl('stop', { offset: '0%', 'stop-color': '#787141' }, pitchGrad);
  svgEl('stop', { offset: '22%', 'stop-color': '#556035' }, pitchGrad);
  svgEl('stop', { offset: '62%', 'stop-color': '#3f4d2d' }, pitchGrad);
  svgEl('stop', { offset: '100%', 'stop-color': '#2b3622' }, pitchGrad);

  svgEl('rect', {
    x: -1600, y: HORIZON_Y, width: 4044, height: 2200,
    fill: 'url(#pitch-sunset-grad)'
  }, layerGround);

  // Perspective alternating mowed turf bands matching Image 2
  const bandColors = ['#8c7740', '#696839', '#536034', '#46542f', '#384628'];
  const bandHeights = [18, 28, 42, 62, 120];
  let by = HORIZON_Y + 4;
  for (let i = 0; i < bandHeights.length; i++) {
    svgEl('rect', {
      x: -1600, y: by, width: 4044, height: bandHeights[i] * 0.48,
      fill: bandColors[i], opacity: 0.28
    }, layerGround);
    by += bandHeights[i];
  }

  // Subtle sunlit horizon sheen reflecting the low sun
  svgEl('ellipse', {
    cx: sunX, cy: HORIZON_Y + 14, rx: 190, ry: 18,
    fill: '#f0b868', opacity: 0.16
  }, layerGround);

  // White chalk pitch lines in crisp perspective (matching Image 1)
  const chalkAttrs = { fill: 'none', stroke: '#f0e7d1', 'stroke-linecap': 'round', opacity: 0.72 };
  // Far touchline
  svgEl('line', Object.assign({ x1: -1400, y1: 244, x2: 2244, y2: 244, 'stroke-width': 2.2 }, chalkAttrs), layerGround);
  // Far penalty box trapezoid
  svgEl('path', Object.assign({ d: 'M 210 244 L 180 268 L 664 268 L 634 244', 'stroke-width': 2.4 }, chalkAttrs), layerGround);
  // Center halfway line
  svgEl('line', Object.assign({ x1: -1400, y1: 318, x2: 2244, y2: 318, 'stroke-width': 2.8 }, chalkAttrs), layerGround);
  // Perspective center circle ellipse under the players
  svgEl('ellipse', Object.assign({ cx: 422, cy: 318, rx: 170, ry: 27, 'stroke-width': 2.8 }, chalkAttrs), layerGround);
  // Subtle foreground penalty arc suggestion (clean below frame for portrait)
  svgEl('path', Object.assign({ d: 'M 140 390 L 70 480 L 774 480 L 704 390', 'stroke-width': 2.8, opacity: 0.42 }, chalkAttrs), layerGround);
  // Center spot
  svgEl('ellipse', { cx: 422, cy: 318, rx: 5, ry: 2.1, fill: '#f0e7d1', opacity: 0.78 }, layerGround);

  // --- FOREGROUND: Lone Soccer Ball resting gently near center-front ---
  const ballG = svgEl('g', { transform: 'translate(384, 366)' }, layerForeground);
  svgEl('ellipse', { cx: 2, cy: 10.5, rx: 13.5, ry: 4, fill: '#151c16', opacity: 0.48 }, ballG);
  svgEl('circle', { cx: 0, cy: 0, r: 11.2, fill: '#f3f1eb', stroke: OUTLINE_COLOR, 'stroke-width': 2.2 }, ballG);
  // Classic pentagon soccer panels
  svgEl('polygon', { points: '0,-4.4 4.2,-1.3 2.6,3.6 -2.6,3.6 -4.2,-1.3', fill: '#1d2638' }, ballG);
  svgEl('path', { d: 'M 0,-4.4 L 0,-9.5 L -4.2,-10.2 L -7.6,-6.2 L -4.2,-1.3 Z', fill: 'none', stroke: '#1d2638', 'stroke-width': 1.2 }, ballG);
  svgEl('polygon', { points: '-8.2,-4.6 -5.5,-7.6 -1.5,-9.8 -3,-10.8 -7.8,-8.4 -10.5,-3.6', fill: '#1d2638', opacity: 0.9 }, ballG);
  svgEl('polygon', { points: '8.2,-4.6 10.5,-3.6 7.8,-8.4 3.5,-10.6 2,-9.6 5.6,-7.6', fill: '#1d2638', opacity: 0.9 }, ballG);
  svgEl('polygon', { points: '3.6,6.8 8.0,5.2 9.2,8.4 4.4,10.2', fill: '#1d2638', opacity: 0.9 }, ballG);
  svgEl('polygon', { points: '-3.6,6.8 -8.0,5.2 -9.2,8.4 -4.4,10.2', fill: '#1d2638', opacity: 0.9 }, ballG);
  // Subtle evening shadow crescent across bottom of ball
  svgEl('path', { d: 'M -10.5 3.2 Q 0 10.8 10.5 3.2 Q 8 11 0 11 Q -8 11 -10.5 3.2 Z', fill: '#151c2e', opacity: 0.28 }, ballG);

  // --- ATMOSPHERE: Tiny crisp sunset dust motes (zero blur) ---
  moteNodes = [];
  const moteSpecs = [
    { x: 112, y: 200, r: 1.5, speed: 9, amp: 14, ph: 0.4 },
    { x: 256, y: 248, r: 1.2, speed: 12, amp: 11, ph: 1.7 },
    { x: 412, y: 184, r: 1.8, speed: 8, amp: 18, ph: 2.5 },
    { x: 528, y: 224, r: 1.4, speed: 10, amp: 12, ph: 3.1 },
    { x: 646, y: 266, r: 1.5, speed: 11, amp: 15, ph: 4.3 },
    { x: 758, y: 196, r: 1.3, speed: 9, amp: 13, ph: 5.0 },
    { x: 318, y: 290, r: 1.1, speed: 13, amp: 9, ph: 0.9 },
    { x: 576, y: 296, r: 1.4, speed: 10, amp: 10, ph: 2.0 }
  ];
  moteSpecs.forEach((m) => {
    const el = svgEl('circle', {
      cx: m.x, cy: m.y, r: m.r,
      fill: '#ffe69f', opacity: 0.45
    }, layerAtmosphere);
    moteNodes.push({ el, spec: m });
  });
  return { wave, motes: moteNodes };
}

/**
 * Smoothly ripples the club flag shape in the evening breeze.
 */
function updateFlagWave(flagPathEl, flagStripeEl, phase) {
  const x0 = 478;
  const w = 58;
  const yTop = 104;
  const yBot = 136;
  const midY = (yTop + yBot) / 2;

  const w1 = Math.sin(phase) * 3.2;
  const w2 = Math.sin(phase - 1.3) * 4.5;
  const w3 = Math.sin(phase - 2.3) * 3.8;

  const d = `M ${x0} ${yTop}
    C ${x0 + w * 0.35} ${yTop + w1} ${x0 + w * 0.68} ${yTop + w2} ${x0 + w} ${yTop + w3}
    L ${x0 + w - 2} ${yBot + w3}
    C ${x0 + w * 0.68} ${yBot + w2} ${x0 + w * 0.35} ${yBot + w1} ${x0} ${yBot} Z`;
  flagPathEl.setAttribute('d', d);

  const s = `M ${x0 + 1} ${midY}
    C ${x0 + w * 0.35} ${midY + w1} ${x0 + w * 0.68} ${midY + w2} ${x0 + w - 1} ${midY + w3}`;
  flagStripeEl.setAttribute('d', s);
}

export function renderFrame(scene, instances, ms) {
  const t = Math.max(0, Math.min(DURATION_MS, ms)) / 1000;
  // Ambient flag wave slows softly into an iconic poised wave on final frame
  const waveActivity = 1 - easeOutCubic(progress(t, 5.2, 6.0)) * 0.85;
  const flagPhase = 0.6 + t * 3.1 * (0.3 + 0.7 * waveActivity);
  scene.wave(flagPhase);

  // Floating golden evening motes (calm down into stillness on final frame)
  for (let i = 0; i < scene.motes.length; i++) {
    const m = scene.motes[i];
    const s = m.spec;
    const drift = Math.sin(t * 1.1 + s.ph) * s.amp;
    const rise = t * s.speed;
    m.el.setAttribute('cx', (s.x + drift).toFixed(1));
    m.el.setAttribute('cy', (s.y - rise).toFixed(1));
    const fadeOut = 1 - progress(t, 5.3, 6.0) * 0.35;
    m.el.setAttribute('opacity', ((0.28 + 0.25 * Math.sin(t * 2 + s.ph)) * fadeOut).toFixed(2));
  }

  for (let i = 0; i < instances.length; i++) {
    const inst = instances[i];
    const { entry, shadowG, longShadow, contactShadow, group, parts } = inst;
    const isCap = entry.data.isCaptain;

    // --- Phase 1: Walk forward into formation (0.00 - 2.10s) ---
    const wStart = entry.walkDelay;
    const wEnd = Math.min(2.08, 1.82 + entry.walkDelay);
    const walkProgRaw = progress(t, wStart, wEnd);
    const walkProg = easeOutCubic(walkProgRaw);

    const startY = entry.targetY - WALK_DEPTH + entry.startOffsetY;
    let y = lerp(startY, entry.targetY, walkProg);
    let depthScale = lerp(0.84, 1.0, walkProg);

    // Footstep swing amplitude tapers smoothly as each player halts
    const walkingEnv = walkProgRaw > 0 && walkProgRaw < 1 ? Math.sin(Math.min(1, (1 - walkProgRaw) * 4.5) * Math.PI * 0.5) : 0;
    const stepAngle = walkProgRaw * Math.PI * 6.5 + entry.walkPhase;
    let legL = Math.sin(stepAngle) * 14 * walkingEnv;
    let legR = -Math.sin(stepAngle) * 14 * walkingEnv;
    let armL = -Math.sin(stepAngle) * 16 * walkingEnv;
    let armR = Math.sin(stepAngle) * 16 * walkingEnv;
    let bodyBob = -Math.abs(Math.sin(stepAngle)) * 3.8 * walkingEnv;
    let bodyTilt = Math.sin(stepAngle) * 2.4 * walkingEnv;

    // --- Phase 2: Captain steps one pace forward (2.22 - 2.86s) ---
    if (isCap && t > 2.2) {
      const capRaw = progress(t, 2.24, 2.84);
      const capProg = easeInOutCubic(capRaw);
      y += CAPTAIN_STEP_Y * capProg;
      depthScale *= lerp(1.0, 1.055, capProg);

      if (capRaw > 0 && capRaw < 1) {
        const capEnv = Math.sin(capRaw * Math.PI);
        const capStep = capRaw * Math.PI * 2.5;
        legL += Math.sin(capStep) * 12 * capEnv;
        legR -= Math.sin(capStep) * 12 * capEnv;
        armL -= Math.sin(capStep) * 11 * capEnv;
        armR += Math.sin(capStep) * 11 * capEnv;
        bodyBob -= Math.abs(Math.sin(capStep)) * 2.8 * capEnv;
      }
    }

    // --- Phase 3 & 4: Everyone bows deeply to the ground, holds, then rises ---
    // Slight natural leader delay: captain bows a tiny fraction ahead of teammates
    const bowLag = isCap ? 0 : 0.05;
    const bowDown = easeInOutCubic(progress(t, 3.06 + bowLag, 3.64 + bowLag));
    const bowUp = easeOutCubic(progress(t, 4.30 + bowLag, 4.94 + bowLag));
    const bowAmount = Math.max(0, bowDown - bowUp);

    // Tiny respectful anticipation pause breath right before bowing
    const preBreath = t > 2.90 && t < 3.12 ? Math.sin(progress(t, 2.90, 3.12) * Math.PI) * 1.6 : 0;

    // Upper body compression & forward tilt simulation (front-view perspective bow)
    const torsoScaleY = 1 - bowAmount * 0.24;
    const torsoScaleX = 1 + bowAmount * 0.06;
    const torsoDropY = bowAmount * 11.5 - preBreath;

    // Arms hang closer inward & drop gently downward as shoulders pitch forward
    const bowArmInward = bowAmount * 5.5;
    const bowArmY = bowAmount * 1.8;

    // Head drops solidly down onto shoulders (neck stays fully tucked inside jaw/collar!)
    const headDropY = bowAmount * 21;
    const headScale = 1 + bowAmount * 0.065;

    // Emotional reveal shoulder heave for crying teammates (4.85 - 5.55s)
    let cryShoulderBob = 0;
    if ((parts.finalEmotion === 'cry' || parts.finalEmotion === 'crySmile') && t > 4.78 && t < 5.75) {
      const cEnv = Math.sin(progress(t, 4.78, 5.75) * Math.PI);
      cryShoulderBob = Math.sin((t - 4.78) * Math.PI * 5.0) * 1.6 * cEnv;
    }

    // Smooth fade-out of jersey chest number when torso pitches toward ground
    const numOpacity = clamp01(1 - (bowAmount - 0.15) * 1.6);

    // --- Facial expressions & bow crown cap transition ---
    const hasRisen = t >= 4.45;
    let neutralOp = 0;
    let bowOp = 0;
    let finalOp = 0;

    if (!hasRisen) {
      // Going into bow: neutral -> calm closed eyes -> covered by top of head crown
      bowOp = clamp01(progress(bowAmount, 0.08, 0.35));
      neutralOp = 1 - bowOp;
    } else {
      // Rising from bow: crown lifts away to reveal tears & proud smiles
      finalOp = clamp01(progress(1 - bowAmount, 0.22, 0.65));
      bowOp = 1 - finalOp;
    }

    const crownOp = clamp01(progress(bowAmount, 0.28, 0.68));
    const faceOp = clamp01(1 - progress(bowAmount, 0.42, 0.72));

    // Apply transforms cleanly
    const totalScale = entry.targetScale * depthScale;
    group.setAttribute('transform', `translate(${entry.targetX.toFixed(2)}, ${y.toFixed(2)}) scale(${totalScale.toFixed(4)})`);

    // Ground shadow tracks player X/Y, slightly extends toward viewer-right away from sunset sun
    shadowG.setAttribute('transform', `translate(${entry.targetX.toFixed(2)}, ${(y + 0.5).toFixed(2)}) scale(${totalScale.toFixed(4)})`);
    const shadowLen = 1 + bowAmount * 0.15;
    longShadow.setAttribute('transform', `translate(${(6 + (entry.targetX - 444) * 0.025).toFixed(1)}, 3.5) rotate(${((entry.targetX - 444) * 0.025).toFixed(1)}) scale(${shadowLen.toFixed(3)}, 1)`);
    contactShadow.setAttribute('rx', (19.5 + bowAmount * 2.5).toFixed(1));

    // Legs
    parts.leftLeg.setAttribute('transform', `rotate(${legL.toFixed(2)})`);
    parts.rightLeg.setAttribute('transform', `rotate(${legR.toFixed(2)})`);

    // Torso & neck & shoulders
    parts.upperBody.setAttribute(
      'transform',
      `translate(0, ${(bodyBob + torsoDropY + cryShoulderBob).toFixed(2)}) rotate(${bodyTilt.toFixed(2)}) scale(${torsoScaleX.toFixed(3)}, ${torsoScaleY.toFixed(3)})`
    );

    // Arms
    parts.leftArm.setAttribute('transform', `translate(${bowArmInward.toFixed(2)}, ${bowArmY.toFixed(2)}) rotate(${(armL - bowAmount * 6).toFixed(2)})`);
    parts.rightArm.setAttribute('transform', `translate(${(-bowArmInward).toFixed(2)}, ${bowArmY.toFixed(2)}) rotate(${(armR + bowAmount * 6).toFixed(2)})`);

    // Jersey number fade during deep bow
    parts.numberGroup.setAttribute('opacity', numOpacity.toFixed(2));

    // Head (counter-scales slightly against torso squash so head never looks flattened!)
    const invHeadScaleY = (1 / torsoScaleY) * headScale;
    const invHeadScaleX = (1 / torsoScaleX) * headScale;
    const headTilt = t > 4.8 && parts.finalEmotion === 'smile' ? -1.2 * Math.sin(progress(t, 4.8, 5.4) * Math.PI * 0.5) : 0;
    parts.headGroup.setAttribute(
      'transform',
      `translate(0, ${(headDropY / torsoScaleY).toFixed(2)}) rotate(${headTilt.toFixed(2)}) scale(${invHeadScaleX.toFixed(3)}, ${invHeadScaleY.toFixed(3)})`
    );

    // Face / Hair crown bow layers
    parts.faceFeatures.setAttribute('opacity', faceOp.toFixed(2));
    parts.faceFeatures.setAttribute('transform', `translate(0, ${(bowAmount * 6.5).toFixed(2)})`);
    parts.crownCap.setAttribute('opacity', crownOp.toFixed(2));
    parts.crownCap.setAttribute('transform', `translate(0, ${(lerp(-5, 3, bowAmount)).toFixed(2)})`);

    // Expressive faces
    parts.exprNeutral.setAttribute('opacity', neutralOp.toFixed(2));
    parts.exprBow.setAttribute('opacity', bowOp.toFixed(2));
    parts.exprCry.setAttribute('opacity', parts.finalEmotion === 'cry' ? finalOp.toFixed(2) : '0');
    parts.exprSmile.setAttribute('opacity', parts.finalEmotion === 'smile' ? finalOp.toFixed(2) : '0');
    parts.exprCrySmile.setAttribute('opacity', parts.finalEmotion === 'crySmile' ? finalOp.toFixed(2) : '0');

    // Gentle falling tear motion once face lifts up (stops cleanly on cheek at 6.0s)
    const tearFall = easeOutQuad(progress(t, 4.72, 5.65)) * 3.8;
    parts.tearL.setAttribute('transform', `translate(0, ${tearFall.toFixed(2)})`);
    parts.tearR.setAttribute('transform', `translate(0, ${(tearFall * 0.85).toFixed(2)})`);
    parts.tearSmileR.setAttribute('transform', `translate(0, ${(tearFall * 0.92).toFixed(2)})`);
  }
}
