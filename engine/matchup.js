// 戦術の相性（5すくみ）。チーム指示の組み合わせから「型の強さ」(0〜1)を出し、自分の型 × 相手の型の表で、
// 実行と AI の見込みが同じ値を読むつまみ（m.mu。速さは stamina.js fatigue、ほかは decide.js・brain.js）を作る。状態ではない（指示から毎回決まる）。
// 型の指示が無いチーム（指示 0・バランス）は強さがすべて 0 なので、つまみは 0＝従来とまったく同じ動き。
import { normTactics } from '../data/tactics.js';

export const STYLE_KEYS = ['direct', 'gegen', 'positional', 'wide', 'counter'];
const pos = (v) => (v > 0 ? v : 0);
const both = (a, b) => { const x = pos(a), y = pos(b), v = x < y ? x : y; return v > 1 ? 1 : v; }; // 2つの指示がそろったときだけ型になる
export function styleSig(raw) {
  const t = normTactics(raw);
  return {
    direct: both(t.build, t.tempo), gegen: both(t.pressZone, t.pressPower), wide: both(t.width, t.attack),
    // 守りに回る2つの型は、指示が「少し」(0.5) でそろえば満点
    positional: both(-2 * t.build, -2 * t.tempo), counter: both(-2 * t.line, -2 * t.pressZone),
  };
}

// つまみ: spdF=中盤より前の最高速度（割合） spdB=後ろの最高速度（割合） touch=自分の受け手の圧力を減らす割合
//         reach=ボールに足・体が届く範囲（割合） air=空中の競り合いの点数 shot=ゴール近くのシュートの精度の点数
export const KNOBS = ['spdF', 'spdB', 'touch', 'reach', 'air', 'shot'];

// 型そのものの補正（相手を問わない。対バランスの勝ち点率を整える）。値 = 強さ × x × mech
export const MU_BASE = {
  mech: { spdF: 0.02, spdB: 0.02, touch: 0.15, reach: 0.08 },
  x: { direct: 0, gegen: 0, positional: 0, wide: 0, counter: 0 },
};
// 相性: [得意な側, 苦手な側, x, 得意な側のつまみ, 苦手な側のつまみ]。x は負でも使える（得意な側が強すぎるときに戻す）
export const MU_PAIR = [
  ['direct', 'gegen', 0, { spdF: 0.03, air: 0.5 }, {}], // 前から来る頭越しに裏へ
  ['direct', 'wide', 0, { spdF: 0.04 }, {}], // 上がったSBの裏へ一気に
  ['gegen', 'positional', 0, {}, { touch: -0.2 }], // つなぐ最終ラインを追い込む
  ['gegen', 'counter', 0, { reach: 0.1 }, {}], // クリアを即回収
  ['positional', 'direct', 0, { reach: 0.1, air: 1 }, {}], // ボールを渡さない・長いボールは余った人が回収
  ['positional', 'wide', 0, { touch: 0.2 }, {}], // 中盤の数で中央を使う
  ['wide', 'gegen', 0, { touch: 0.2 }, {}], // 大きなサイドチェンジでプレスを空振り
  ['wide', 'counter', 0, { air: 1, shot: 1 }, {}], // 固めた中央の外からクロス・折り返し
  ['counter', 'direct', 0, { air: 1, reach: 0.08, spdB: 0.02 }, {}], // 引いて裏を消し跳ね返して背後へ
  ['counter', 'positional', 0, { spdF: 0.04, shot: 0.5 }, {}], // 持たせて奪い攻め残りの裏へ
];

const add = (o, mech, w) => { for (const q in mech) o[q] += w * mech[q]; };
// チーム k のつまみ（自分の指示 a・相手の指示 b）
export function muOf(a, b) {
  const s = styleSig(a), f = styleSig(b), o = { spdF: 0, spdB: 0, touch: 0, reach: 0, air: 0, shot: 0 };
  for (const n of STYLE_KEYS) if (s[n] > 0) add(o, MU_BASE.mech, s[n] * MU_BASE.x[n]);
  for (const [w, l, x, win, lose] of MU_PAIR) {
    if (s[w] * f[l] > 0) add(o, win, s[w] * f[l] * x);
    if (s[l] * f[w] > 0) add(o, lose, s[l] * f[w] * x);
  }
  return o;
}
