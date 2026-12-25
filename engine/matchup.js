// 戦術の相性（5すくみ）。チーム指示の組み合わせから「型の強さ」(0〜1)を出し、自分の型 × 相手の型の表で、
// 実行と AI の見込みが同じ値を読むつまみ（m.mu。使うのは decide.js・brain.js）を作る。状態ではない（指示から毎回決まる）。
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

// つまみ: touch = 自分の受け手がトラップで受ける相手の圧力を減らす割合（負で増える） reach = 足・体がボールに届く範囲を広げる割合
// （測定 2026-12-25: 速さ・空中戦・決定力は勝ち点率がほとんど動かなかったので使わない。touch ±0.3 で約 ∓10pt、reach +0.15 で約 +7pt）

// 型そのものの補正（相手を問わない。対バランスの勝ち点率を整える）。足す量 = 強さ × x × mech
export const MU_BASE = {
  mech: { touch: 0.15, reach: 0.08 },
  x: { direct: -0.4, gegen: 0, positional: 0, wide: 0.3, counter: 0 },
};
// 相性: [得意な側, 苦手な側, x, 得意な側のつまみ, 苦手な側のつまみ]。x=1 で勝ち点率おおよそ +10pt。負は得意な側が強すぎるときに戻す
export const MU_PAIR = [
  ['direct', 'gegen', 0.05, { touch: 0.3 }, {}], // 前から来る頭越しに裏へ
  ['direct', 'wide', -0.25, { touch: 0.3 }, {}], // 上がったSBの裏へ一気に
  ['gegen', 'positional', 0.1, {}, { touch: -0.3 }], // つなぐ最終ラインを追い込む
  ['gegen', 'counter', 0.75, { reach: 0.2 }, {}], // クリアを即回収
  ['positional', 'direct', 1.95, { reach: 0.12, touch: 0.12 }, {}], // 長いボールは余った人が回収
  ['positional', 'wide', 1.35, { touch: 0.3 }, {}], // 中盤の数で中央を使う
  ['wide', 'gegen', 1.3, { touch: 0.3 }, {}], // 大きなサイドチェンジでプレスを空振り
  ['wide', 'counter', 0.8, { touch: 0.15, reach: 0.1 }, {}], // 固めた中央の外から
  ['counter', 'direct', 1.2, { reach: 0.12, touch: 0.12 }, {}], // 引いて裏を消し跳ね返す
  ['counter', 'positional', 0.35, { reach: 0.15, touch: 0.1 }, {}], // 持たせて奪う
];

const add = (o, mech, w) => { for (const q in mech) o[q] += w * mech[q]; };
// チーム k のつまみ（自分の指示 a・相手の指示 b）
export function muOf(a, b) {
  const s = styleSig(a), f = styleSig(b), o = { touch: 0, reach: 0 };
  for (const n of STYLE_KEYS) if (s[n] > 0) add(o, MU_BASE.mech, s[n] * MU_BASE.x[n]);
  for (const [w, l, x, win, lose] of MU_PAIR) {
    if (s[w] * f[l] > 0) add(o, win, s[w] * f[l] * x);
    if (s[l] * f[w] > 0) add(o, lose, s[l] * f[w] * x);
  }
  return o;
}
