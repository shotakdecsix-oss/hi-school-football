// 演出キュー（吹き出し）の文言と優先度。エンジン（engine/cue.js）は [t, 種類, チーム, 選手, コード, 補助] を記録するだけで、
// 何と言うか・どう見せるかはここと render/bubbles.js・UI が決める。2D/3D 共通。
import { TRAITS } from './traits.js';
import { CUE, PLAYC, RESC, INSTRC } from '../engine/cue.js';

const PLAY = {
  [PLAYC.SHOOT]: ['シュート！', 'いける！', '狙った！'], [PLAYC.THROUGH]: ['裏へ！', '抜けろ！', 'スルー！'], [PLAYC.CROSS]: ['ここだ！', '合わせろ！'],
  [PLAYC.LOB]: ['ロングボール！', '前へ蹴れ！'], [PLAYC.CLEAR]: ['大きく！', 'とにかく外へ！'], [PLAYC.ONETOUCH]: ['ワンタッチ！', 'ダイレクト！'],
  [PLAYC.DRIBBLE]: ['かわす！', '持ち込む！'], [PLAYC.FORWARD]: ['縦へ！', '前だ！'], [PLAYC.PEN]: ['いくぞ！'],
};
const SAY = { // 特性（data/traits.js の id）ごとの一言
  run_behind: ['裏だ！', '抜け出す！'], long_shot: ['ここから狙う！', '撃てる！'], one_touch: ['ダイレクト！', 'ワンタッチ！'], hold_ball: ['まだ持つぞ…', '離さない！'],
  cut_in: ['中へ！', 'カットイン！'], long_feed: ['ロングフィード！', '見えてる！'], free_kick: ['見てろ！', '壁の上を！'], pk_master: ['決める！', 'PK、任せろ！'],
  long_throw: ['ロングスロー！', '届け！'], body_block: ['止める！', '体で止める！'], clutch: ['ここからだ！', 'まだ終わらない！'], late_hero: ['最後まで！', 'ここで決める！'],
  big_stage: ['この舞台で！', '燃えてきた！'], big_stage_weak: ['緊張する…', '手が震える…'], inspire: ['声を出せ！', 'まだいけるぞ！'],
  playmaker: ['ここだ！', '通す！'], finisher: ['決める！', '仕留める！'], press_resist: ['寄せても無駄だ！', '収めた！'], second_ball: ['こぼれ球！', 'もらった！'],
  link_up: ['こっちだ！', 'つなぐ！'], target_man: ['預けろ！', '収める！'], overlap: ['追い越す！', '外を使え！'], switch_play: ['逆だ！', '大きく振る！'],
};
const RES = { [RESC.GOAL]: ['よし！', 'やった！', '決めた！'], [RESC.SAVE]: ['止めた！', 'ナイスセーブ！'], [RESC.BLOCK]: ['ブロック！', 'させない！'], [RESC.TACKLE]: ['もらった！', '奪った！'] };
const INSTR = {
  [INSTRC.SHOOT]: ['指示どおり撃つ！', '撃てと言われた！'],
  [INSTRC.STAY_BACK]: ['ここで残る！', '後ろは任せろ！'], [INSTRC.STAY_FWD]: ['指示どおり上がる！', '前へ出るぞ！'],
  [INSTRC.FREE]: ['自由に動くぞ！', '持ち場を出る！'], [INSTRC.KEEP]: ['持ち場を守る！', '位置は崩さない！'],
  [INSTRC.MARK]: ['こいつは離さない！', '最後まで付く！'],
};

// 吹き出しの見せ方: kind の色味（'play' 白・'trait' 金・'mind' 紫・'result' 赤・'instr' 水色）・優先度 pri（大きいほど優先）
const pick = (a, seed) => a[Math.abs(seed | 0) % a.length];
export function bubbleOf(c) {
  const [t, kind, , p, code] = c, seed = t + p * 7 + code * 13;
  if (kind === CUE.TRAIT) { const tr = TRAITS[code]; if (!tr || !SAY[tr.id]) return null; const mind = tr.kind === 'mind'; return { text: pick(SAY[tr.id], seed), style: mind ? 'mind' : 'trait', pri: mind ? 3 : 4, trait: tr.id }; }
  if (kind === CUE.RESULT) return RES[code] ? { text: pick(RES[code], seed), style: 'result', pri: code === RESC.GOAL ? 6 : 5 } : null;
  if (kind === CUE.INSTR) return INSTR[code] ? { text: pick(INSTR[code], seed), style: 'instr', pri: 3 } : null;
  if (kind === CUE.PLAY) return PLAY[code] ? { text: pick(PLAY[code], seed), style: 'play', pri: code === PLAYC.SHOOT || code === PLAYC.THROUGH || code === PLAYC.CROSS ? 2 : 1 } : null;
  return null;
}
