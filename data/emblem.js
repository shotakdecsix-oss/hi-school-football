// 校章（表示だけ）。形と印は校IDから、色はユニフォームから決まる。保存はしない。どれも実在の校章を真似ない単純な図形。
// 自校は最初の4形×4印（今までの見た目を変えない）。相手校（VS紹介）は全部の形と印から選ぶ。
// 32×32 の座標。ui/emblem.js（SVG）と render/looks.js（3Dの胸）が同じ道を使う。
import { hashStr } from '../engine/core/rng.js';
import { schoolKit } from './kits.js';

export const EMBLEM_SHAPES = [
  'M4 4H28V17Q28 26 16 30Q4 26 4 17Z', // 盾
  'M2 16a14 14 0 1 0 28 0a14 14 0 1 0 -28 0Z', // 丸
  'M16 2L30 16 16 30 2 16Z', // ひし形
  'M16 2L28 9V23L16 30 4 23V9Z', // 六角
  // 4番から後ろは相手校だけ（docs/design/gemini/A_校章カタログ.html）
  'M7 3H25Q29 3 29 7V25Q29 29 25 29H7Q3 29 3 25V7Q3 3 7 3Z', // 角丸四角
  'M16 2L30 10L25 29H7L2 10Z', // 五角
  'M9 3H23L30 16L23 29H9L2 16Z', // 横六角
  'M3 16A13 13 0 0 1 29 16V26Q29 29 26 29H6Q3 29 3 26Z', // アーチ
];
export const EMBLEM_MARKS = [
  'M16 8L18.1 13.4 23.9 13.7 19.4 17.4 20.9 23 16 19.8 11.1 23 12.6 17.4 8.1 13.7 13.9 13.4Z', // 星
  'M8 10L16 16 24 10V15L16 21 8 15ZM12 21L16 24 20 21V23L16 26 12 23Z', // 山形
  'M13.5 6H18.5V26H13.5ZM7 13.5H25V18.5H7Z', // 十字の帯
  'M9 16a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z', // 丸い印
  'M9 12.5H12V19.5H9ZM14.5 7.5H17.5V24.5H14.5ZM20 12.5H23V19.5H20Z', // 三本線
  'M11 18.2L9.4 12L13 15.2L16 9.5L19 15.2L22.6 12L21 18.2ZM11 19.6H21V21.5H11Z', // 王冠
  'M15.84 8.5A7.5 7.5 0 1 0 23.5 16.16A5.8 5.8 0 0 1 15.84 8.5Z', // 三日月
  'M8.5 16a7.5 7.5 0 1 0 15 0a7.5 7.5 0 1 0 -15 0ZM12 16a4 4 0 1 1 8 0a4 4 0 1 1 -8 0Z', // 輪（内側は逆回りなので穴が開く）
  'M11.8 9.6L16 13.8L20.2 9.6L22.4 11.8L18.2 16L22.4 20.2L20.2 22.4L16 18.2L11.8 22.4L9.6 20.2L13.8 16L9.6 11.8Z', // 斜め十字
  'M14.5 8H18.5L16.2 14H21.2L14 24.2L15.6 17H10.6Z', // 稲妻
  'M16 7Q17.1 14.9 25 16Q17.1 17.1 16 25Q14.9 17.1 7 16Q14.9 14.9 16 7Z', // 四芒星
  'M14.9 24.2V20.6C10.9 20.3 9.1 16.7 9.5 11.9C13.2 12.1 14.8 14.8 16 18.6C17.2 14.8 18.8 12.1 22.5 11.9C22.9 16.7 21.1 20.3 17.1 20.6V24.2Z', // 双葉
];
const OWN_SHAPES = 4, OWN_MARKS = 4;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) => rgb(h).reduce((s, v, i) => s + v * [0.299, 0.587, 0.114][i], 0) / 255;
const dist = (a, b) => rgb(a).reduce((s, v, i) => s + Math.abs(v - rgb(b)[i]), 0);

function build(school, id, shapes, marks) {
  const kit = schoolKit(school, id), h = hashStr(`emblem:${school?.id ?? id}`), field = kit.main;
  const mark = [kit.mainPat ? kit.mainSub : null, kit.alt].find((c) => c && dist(field, c) >= 200) || (lum(field) > 0.6 ? '#1b211e' : '#ffffff');
  return { shape: h % shapes, sign: (h >>> 8) % marks, field, mark, edge: lum(field) > 0.6 ? '#1b211e' : '#ffffff' };
}
export const emblemOf = (school, id = '') => build(school, id, OWN_SHAPES, OWN_MARKS);
export const rivalEmblemOf = (school, id = '') => build(school, id, EMBLEM_SHAPES.length, EMBLEM_MARKS.length);
