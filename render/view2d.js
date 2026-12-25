// 試合の2D描画（上から見た図）。エンジンの内部は見ず、engine/match.js の frame() が返す形だけを受け取る。
import { sweatLevel } from './sweat.js';
import { LOOKS, tierOfVenue, normVenue } from './venueLook.js';
import { lum, grassLike } from '../data/kits.js';
import { HL, HW, GOAL_HW, PA_D, PA_HW, GA_D, GA_HW, PEN_X, CIRCLE_R } from '../engine/consts.js';

const COL = ['#e8453c', '#3b7bf0'];
export const VIEWBOX = `${-HL - 4} ${-HW - 4} ${2 * HL + 8} ${2 * HW + 8}`;

// 選手の丸に柄を重ねる（半径 1）。縦縞＝中央の帯・横縞＝中央の帯（横）・左右半分＝右半分。GKは無地
function patSvg(x, y, k, gk) {
  if (!k || gk || !k.pat || !k.sub) return '';
  const w = 0.34, h = Math.sqrt(1 - w * w), f = (n) => n.toFixed(2);
  if (k.pat === 'v') return `<path d="M${f(x - w)} ${f(y - h)}A1 1 0 0 1 ${f(x + w)} ${f(y - h)}L${f(x + w)} ${f(y + h)}A1 1 0 0 1 ${f(x - w)} ${f(y + h)}Z" fill="${k.sub}"/>`;
  if (k.pat === 'h') return `<path d="M${f(x - h)} ${f(y - w)}L${f(x + h)} ${f(y - w)}A1 1 0 0 1 ${f(x + h)} ${f(y + w)}L${f(x - h)} ${f(y + w)}A1 1 0 0 1 ${f(x - h)} ${f(y - w)}Z" fill="${k.sub}"/>`;
  return `<path d="M${f(x)} ${f(y - 1)}A1 1 0 0 1 ${f(x)} ${f(y + 1)}Z" fill="${k.sub}"/>`;
}
// 会場の格（3D と同じ色）。ピッチの外の余白 4m のうち外側に、観客席・ネット・看板を簡単に描く。
// 毎フレーム作り直される中に入るので、要素は少なくする（観客は破線1本で点にする）
function tierSvg(tier) {
  const P = LOOKS[tier], L = 2 * HL, W = 2 * HW;
  const rect = (x, y, w, h, fill, op) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${op ? ` opacity="${op}"` : ''}/>`;
  const line = (x1, y1, x2, y2, col, width, dash, off = 0) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}" stroke-dashoffset="${off}"` : ''}/>`;
  let s = rect(-HL - 4, -HW - 4, L + 8, W + 8, P.edge || P.apron);
  if (P.stripes) {
    const bw = L / P.stripes;
    s += rect(-HL - 2.2, -HW - 2, L + 4.4, W + 4, P.apron) + rect(-HL, -HW, L, W, P.base);
    for (let i = 0; i < P.stripes; i += 2) s += rect((-HL + i * bw).toFixed(3), -HW, bw.toFixed(3), W, P.alt);
    if (tier === 'pro') for (let i = 0; i < 12; i += 2) s += rect(-HL, (-HW + i * W / 12).toFixed(3), L, (W / 12).toFixed(3), '#0f3b1d', 0.09);
  } else {
    s += rect(-HL - 2.2, -HW - 2, L + 4.4, W + 4, P.base);
    for (const e of [-1, 1]) s += `<ellipse cx="${e * (HL - 5)}" cy="0" rx="${tier === 'yard' ? 9 : 6}" ry="${tier === 'yard' ? 11 : 8}" fill="${P.worn}" opacity="0.6"/>`;
    s += `<circle cx="0" cy="0" r="${tier === 'yard' ? 8 : 5}" fill="${P.worn}" opacity="0.45"/>`;
    if (tier === 'yard') for (const [x, y, rx, ry] of [[-30, -18, 6, 3], [22, 14, 7, 4], [8, -23, 4, 2.5], [-14, 22, 5, 3], [36, -12, 3, 4]]) s += `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${P.worn}" opacity="0.35"/>`;
  }
  // 観客の列: 席の帯と、色違いの点
  const crowd = (x1, y1, x2, y2, gap) => line(x1, y1, x2, y2, P.crowdBg, 1.5) + line(x1, y1, x2, y2, '#c9d2d8', 0.8, `0.8 ${gap}`) + line(x1, y1, x2, y2, '#e0b64a', 0.8, `0.8 ${gap * 2 + 0.8}`, gap / 2);
  const long = (half, gap) => [-1, 1].map((e) => crowd(-half, e * (HW + 3.1), half, e * (HW + 3.1), gap)).join('');
  const ends = (half, gap) => [-1, 1].map((e) => crowd(e * (HL + 3.2), -half, e * (HL + 3.2), half, gap)).join('');
  if (tier === 'yard') { // 奥に校舎、ゴール裏に防球ネット
    s += rect(-30, -HW - 4, 52, 1.8, '#d9d2c0') + line(-28, -HW - 3.1, 20, -HW - 3.1, '#5d7f96', 0.9, '1.6 1.4') + crowd(-12, HW + 3.1, 12, HW + 3.1, 2.6);
    for (const e of [-1, 1]) s += line(e * (HL + 3), -14, e * (HL + 3), 14, '#2c3336', 0.5) + line(e * (HL + 3), -14, e * (HL + 3), 14, '#2c3336', 1.4, '0.4 4.2');
  } else if (tier === 'dirt') s += long(26, 2.2);
  else if (tier === 'turf') s += long(34, 1.2) + ends(22, 2.4);
  else {
    s += long(HL, tier === 'pro' ? 0.25 : 0.6) + ends(HW - 4, tier === 'pro' ? 0.25 : 0.6);
    for (const [c, off] of [['#e8e9e4', 0], [tier === 'pro' ? '#b53338' : '#c7a94e', 6]]) { // 看板（模様だけ）
      for (const e of [-1, 1]) s += line(-HL, e * (HW + 2.1), HL, e * (HW + 2.1), c, 0.45, '5 7', off) + line(e * (HL + 2.35), -HW, e * (HL + 2.35), HW, c, 0.3, '5 7', off);
    }
    if (tier === 'pro') for (const x of [-HL - 2.8, HL + 2.8]) for (const y of [-HW - 2.8, HW + 2.8]) s += `<circle cx="${x}" cy="${y}" r="1.1" fill="#fff6c8" stroke="#3a434a" stroke-width="0.4"/>`;
  }
  return s;
}

const pitches = new Map();
// venue: 会場の id（sim/venue.js）。省略すると、戦術の図などで使う従来の芝
export function pitchSvg(venue) {
  const tier = venue ? tierOfVenue(normVenue(venue)) : '';
  let pitch = pitches.get(tier);
  if (pitch) return pitch;
  const L = 2 * HL, W = 2 * HW, bw = L / 14;
  let s = tier ? tierSvg(tier) : `<rect x="${-HL - 4}" y="${-HW - 4}" width="${L + 8}" height="${W + 8}" fill="#2e7d32"/>`;
  if (!tier) for (let i = 0; i < 14; i += 2) s += `<rect x="${-HL + i * bw}" y="${-HW}" width="${bw}" height="${W}" fill="#348a35"/>`;
  const line = tier ? LOOKS[tier].line : '#fff';
  s += `<g fill="none" stroke="${line}" stroke-width="0.25">`
    + `<rect x="${-HL}" y="${-HW}" width="${L}" height="${W}"/>`
    + `<line x1="0" y1="${-HW}" x2="0" y2="${HW}"/><circle cx="0" cy="0" r="${CIRCLE_R}"/>`
    + `<rect x="${-HL}" y="${-PA_HW}" width="${PA_D}" height="${2 * PA_HW}"/><rect x="${HL - PA_D}" y="${-PA_HW}" width="${PA_D}" height="${2 * PA_HW}"/>`
    + `<rect x="${-HL}" y="${-GA_HW}" width="${GA_D}" height="${2 * GA_HW}"/><rect x="${HL - GA_D}" y="${-GA_HW}" width="${GA_D}" height="${2 * GA_HW}"/>`
    + `<rect x="${-HL - 2}" y="${-GOAL_HW}" width="2" height="${2 * GOAL_HW}"/><rect x="${HL}" y="${-GOAL_HW}" width="2" height="${2 * GOAL_HW}"/>`
    + '</g>'
    + `<circle cx="${-HL + PEN_X}" cy="0" r="0.3" fill="${line}"/><circle cx="${HL - PEN_X}" cy="0" r="0.3" fill="${line}"/>`;
  pitches.set(tier, s);
  return s;
}

// 役割（ACT の番号順）ごとの輪の色。0=持ち場 1=保持 2=プレス 3=カバー 4=マーク 5=サポート 6=裏抜け 7=受ける 8=関わり続ける 9=ボールを追う 10=隣に合わせて動く
export const ROLE_COL = ['#ffffff', '#ffe600', '#ff7800', '#ffaa3c', '#b45cf0', '#28d25e', '#00e0e0', '#ff40d0', '#9be29b', '#ff5050', '#6ea8ff'];
export const ROLE_LEGEND = '輪の色: 黄=保持 橙=プレス/カバー 紫=マーク 緑=サポート 水=裏抜け 桃=受ける 赤=追う 青=隣に合わせて動く 白=持ち場';

// 向き a・半角 h の扇（視野の図）。半径 r は図のための長さで、エンジンの視野に距離の限りはない
const R_VIEW = 24, SOFT = 0.5236; // 視野の端から 30° は、端へ向かって見えにくくなる（engine/percept.js）
const wedge = (x, y, a, h, r) => {
  const c = Math.cos, s = Math.sin, p = (v) => v.toFixed(2);
  return `M${p(x)} ${p(y)}L${p(x + r * c(a - h))} ${p(y + r * s(a - h))}A${r} ${r} 0 ${h > Math.PI / 2 ? 1 : 0} 1 ${p(x + r * c(a + h))} ${p(y + r * s(a + h))}Z`;
};

const DOT = 1.5; // 選手の丸・番号の倍率（小さくて両チームが見分けにくい。B129）

// opt.view: 認知の表示（0=なし 1=向きと、一人の選手（f.seeBy）の視野と見え方 2=向きと、全員の視野）。f.face がなければ（認知なし）何も出さない
export function actorsSvg(f, roles = false, opt = {}) {
  const view = f.face ? opt.view | 0 : 0, sb = f.seeBy ?? -1, kc = opt.colors; // kc: data/kits.js の matchKits の結果（無ければ赤・青）
  const shirtOf = (i) => { const k = kc?.[i < 11 ? 0 : 1]; return (k && (i % 11 === 0 && k.gk ? k.gk : k).shirt) || COL[i < 11 ? 0 : 1]; };
  let s = '';
  if (view) {
    const who = view === 2 ? Array.from({ length: 22 }, (_, i) => i) : sb >= 0 ? [sb] : [];
    for (const i of who) {
      const x = f.xy[2 * i], y = f.xy[2 * i + 1], col = view === 2 ? shirtOf(i) : '#ffe600', h = f.fov[i];
      s += `<path d="${wedge(x, y, f.face[i], h, R_VIEW)}" fill="${col}" opacity="0.09"/>`
        + `<path d="${wedge(x, y, f.face[i], Math.max(0.1, h - SOFT), R_VIEW)}" fill="${col}" opacity="0.12"/>`;
    }
    if (view === 1 && sb >= 0) { // すぐそば（気配で分かる範囲）の輪と、視点の選手の印
      const x = f.xy[2 * sb].toFixed(2), y = f.xy[2 * sb + 1].toFixed(2);
      s += `<circle cx="${x}" cy="${y}" r="6" fill="none" stroke="#ffe600" stroke-width="0.12" stroke-dasharray="0.6 0.6" opacity="0.5"/>` // 相手の気配が分かる範囲
        + `<circle cx="${x}" cy="${y}" r="10" fill="none" stroke="#7ec8ff" stroke-width="0.12" stroke-dasharray="0.6 0.6" opacity="0.5"/>` // 味方の気配が分かる範囲
        + (f.own === sb ? '' : `<circle cx="${x}" cy="${y}" r="2.4" fill="none" stroke="#ffe600" stroke-width="0.25" stroke-dasharray="0.5 0.4"/>`);
    }
  }
  for (let i = 0; i < 22; i++) {
    const x = f.xy[2 * i].toFixed(2), y = f.xy[2 * i + 1].toFixed(2), gk = i % 11 === 0;
    const rc = roles && f.act ? ROLE_COL[f.act[i]] || '#fff' : gk ? '#ffd60a' : '#fff';
    if (f.own === i) s += `<circle cx="${x}" cy="${y}" r="2.7" fill="none" stroke="#ffe600" stroke-width="0.4" opacity="0.9"/>`;
    const dim = view === 1 && f.see && i !== sb ? 0.25 + 0.75 * f.see[i] : 1; // 視点の選手に分かっていない選手は薄く
    if (view === 1 && f.see && f.vis && sb >= 0 && i !== sb && (i < 11) === (sb < 11) && f.vis[i] < 0.5 && f.see[i] >= 0.25) { // いま視野の外だが、直前に見て覚えている味方
      s += `<circle cx="${x}" cy="${y}" r="3.1" fill="none" stroke="#ffe600" stroke-width="0.22" stroke-dasharray="0.35 0.35" opacity="0.9"/>`;
    }
    const edge = grassLike(shirtOf(i)); // 芝に紛れる色（緑・黄緑）は、輪を太くして外側に黒い縁を足す
    s += `<g opacity="${dim.toFixed(2)}" transform="translate(${x} ${y}) scale(${DOT}) translate(${-x} ${-y})">` + (edge ? `<circle cx="${x}" cy="${y}" r="${roles ? 1.32 : 1.27}" fill="none" stroke="#111" stroke-width="0.24"/>` : '')
      + `<circle cx="${x}" cy="${y}" r="1" fill="${shirtOf(i)}" stroke="${!roles && lum(shirtOf(i)) > 0.85 && !gk && !edge ? '#555' : rc}" stroke-width="${roles ? 0.4 : edge ? 0.3 : 0.2}"/>`
 + patSvg(+x, +y, kc?.[i < 11 ? 0 : 1], gk)
      + `<text x="${x}" y="${y}" dy="0.5" font-size="1.3" fill="${lum(shirtOf(i)) > 0.6 ? '#111' : '#fff'}"${kc?.[i < 11 ? 0 : 1]?.pat && !gk ? ' stroke="#111" stroke-width="0.2" paint-order="stroke"' : ''} text-anchor="middle" font-family="sans-serif">${(i % 11) + 1}</text>`;
    if (f.sta && opt.sweat !== false) { // 体力の消耗＝円の右上のしずく（1〜3つ。多いほど消耗）
      const n = Math.ceil(sweatLevel(f.sta[i]) * 3);
      for (let d = 0; d < n; d++) { const dx = +x + 1.05 + 0.55 * d, dy = +y - 1.0 - 0.25 * (d % 2); s += `<path d="M${dx.toFixed(2)} ${(dy - 0.55).toFixed(2)}Q${(dx + 0.38).toFixed(2)} ${dy.toFixed(2)} ${dx.toFixed(2)} ${(dy + 0.3).toFixed(2)}Q${(dx - 0.38).toFixed(2)} ${dy.toFixed(2)} ${dx.toFixed(2)} ${(dy - 0.55).toFixed(2)}Z" fill="#4fb8ff" stroke="#fff" stroke-width="0.1"/>`; }
    }
    if (view) { // 体の向き（円の縁から出る短い線）
      const a = f.face[i], c = Math.cos(a), sn = Math.sin(a);
      s += `<line x1="${(+x + 1.05 * c).toFixed(2)}" y1="${(+y + 1.05 * sn).toFixed(2)}" x2="${(+x + 1.95 * c).toFixed(2)}" y2="${(+y + 1.95 * sn).toFixed(2)}" stroke="#fff" stroke-width="0.35" stroke-linecap="round"/>`;
    }
    s += '</g>';
  }
  const bx = f.ball[0].toFixed(2), by = f.ball[1].toFixed(2);
  s += `<circle cx="${bx}" cy="${by}" r="0.4" fill="#000" opacity="0.35"/>`
    + `<circle cx="${bx}" cy="${(f.ball[1] - f.ball[2] * 0.6).toFixed(2)}" r="0.55" fill="#fff" stroke="#111" stroke-width="0.12"/>`;
  return s;
}

export function sceneSvg(f) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEWBOX}" width="1050" height="680">${pitchSvg()}${actorsSvg(f)}</svg>`;
}

// 2つのコマの間を補間する（20Hzの試合を60fpsで滑らかに見せる）
export function lerpFrame(a, b, u) {
  const xy = new Float32Array(a.xy.length), ball = new Float32Array(3);
  for (let i = 0; i < xy.length; i++) xy[i] = a.xy[i] + (b.xy[i] - a.xy[i]) * u;
  for (let i = 0; i < 3; i++) ball[i] = a.ball[i] + (b.ball[i] - a.ball[i]) * u;
  let face = null;
  if (a.face && b.face) { // 向きは、角度の近いほうへ回して補間する
    face = new Float32Array(a.face.length);
    const T = 2 * Math.PI;
    for (let i = 0; i < face.length; i++) { const d = b.face[i] - a.face[i]; face[i] = a.face[i] + (d - T * Math.round(d / T)) * u; }
  }
  return { t: b.t, xy, ball, score: b.score, phase: b.phase, half: b.half, own: b.own, act: b.act, face, fov: b.fov, scn: b.scn, see: b.see, vis: b.vis, seeBy: b.seeBy };
}
