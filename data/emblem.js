// 自校の校章（表示だけ）。形と印は校IDから、色はユニフォームから決まる。保存はしない。他校には付けない。
// 32×32 の座標。ui/emblem.js（SVG）と render/looks.js（3Dの胸）が同じ道を使う。
import { hashStr } from '../engine/core/rng.js';
import { schoolKit } from './kits.js';

export const EMBLEM_SHAPES = [
  'M4 4H28V17Q28 26 16 30Q4 26 4 17Z', // 盾
  'M2 16a14 14 0 1 0 28 0a14 14 0 1 0 -28 0Z', // 丸
  'M16 2L30 16 16 30 2 16Z', // ひし形
  'M16 2L28 9V23L16 30 4 23V9Z', // 六角
];
export const EMBLEM_MARKS = [
  'M16 8L18.1 13.4 23.9 13.7 19.4 17.4 20.9 23 16 19.8 11.1 23 12.6 17.4 8.1 13.7 13.9 13.4Z', // 星
  'M8 10L16 16 24 10V15L16 21 8 15ZM12 21L16 24 20 21V23L16 26 12 23Z', // 山形
  'M13.5 6H18.5V26H13.5ZM7 13.5H25V18.5H7Z', // 十字の帯
  'M9 16a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z', // 丸い印
];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) => rgb(h).reduce((s, v, i) => s + v * [0.299, 0.587, 0.114][i], 0) / 255;
const dist = (a, b) => rgb(a).reduce((s, v, i) => s + Math.abs(v - rgb(b)[i]), 0);

export function emblemOf(school, id = '') {
  const kit = schoolKit(school, id), h = hashStr(`emblem:${school?.id ?? id}`), field = kit.main;
  const mark = [kit.mainPat ? kit.mainSub : null, kit.alt].find((c) => c && dist(field, c) >= 200) || (lum(field) > 0.6 ? '#1b211e' : '#ffffff');
  return { shape: h % EMBLEM_SHAPES.length, sign: (h >>> 8) % EMBLEM_MARKS.length, field, mark, edge: lum(field) > 0.6 ? '#1b211e' : '#ffffff' };
}
