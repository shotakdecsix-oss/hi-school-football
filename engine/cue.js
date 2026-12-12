// 演出キュー（吹き出し用。v38 の入力なし・試合の結果には影響しない）。
// 試合の状態ではない: digest・snapshot の対象外で、既定はオフ（m.cues = null）。enableCues(m) で記録を始め、drainCues(m) で溜まった分を取り出す。
// 記録 = [t, 種類 CUE.*, チーム, 選手, コード, 補助]。コードの意味は data/cues.js。同じ入力なら同じキューが出る（作業用の間隔の配列も、入力と進行だけから決まる）。
import { NP, SP, HL } from './consts.js';
import { TRAITS, TRAIT_BIT } from '../data/traits.js';

export const CUE = { PLAY: 1, TRAIT: 2, MIND: 3, RESULT: 4, INSTR: 5, CONTACT: 6 };
export const PLAYC = { SHOOT: 1, THROUGH: 2, CROSS: 3, LOB: 4, CLEAR: 5, ONETOUCH: 6, DRIBBLE: 7, FORWARD: 8, PEN: 9 };
export const RESC = { GOAL: 1, SAVE: 2, BLOCK: 3, TACKLE: 4 };
export const INSTRC = { SHOOT: 1, STAY_BACK: 2, STAY_FWD: 3, FREE: 4, MARK: 5, KEEP: 6 };
export const TRAIT_IDX = Object.fromEntries(TRAITS.map((t, n) => [t.id, n]));
export const CUE_INSTR_GAP = 36000; // 指示系の吹き出し（STAY_BACK など）の同じ選手・同じ種類の最小間隔（30分）。1試合に最大3回
const GAP_P = 40, COOL = 120; // 同じ選手の吹き出しの最小間隔（2秒）・同じ種類の間隔（6秒）。結果（RESULT）は間隔なし

export function enableCues(m) { m.cues = []; m.cueG = new Int32Array(NP * 224).fill(-1e9); m.cueP = new Int32Array(NP).fill(-1e9); return m; }
export function drainCues(m) { const a = m.cues; if (a) m.cues = []; return a || []; }

export function cue(m, kind, i, code, x = 0, cool = COOL) {
  if (!m.cues || i < 0) return;
  const key = i * 224 + kind * 32 + code, t = m.t;
  if (kind !== CUE.RESULT && kind !== CUE.CONTACT) { if (t - m.cueG[key] < cool || t - m.cueP[i] < GAP_P) return; m.cueP[i] = t; }
  m.cueG[key] = t;
  m.cues.push([t, kind, m.team[i], i, code, x]);
}
export const cueT = (m, i, id, x = 0, cool = 160) => cue(m, CUE.TRAIT, i, TRAIT_IDX[id], x, cool);

// 選んだプレーを実行する直前に呼ぶ（decide.js）。特性が発揮された場面は特性、そうでなければ決定的なプレーだけ
export function cuePlay(m, i, bt, bj, bdx, bdy, isOT, cross, sp, tr, inS, press, x, y, dir) {
  const dgx = HL - x * dir; // ゴールまでの距離（x 方向）
  const dd = Math.sqrt((bdx - x) * (bdx - x) + (bdy - y) * (bdy - y));
  if (bt === 1) { // シュート
    if (sp === SP.PEN) { if (tr & TRAIT_BIT.pk_master) cueT(m, i, 'pk_master'); else cue(m, CUE.PLAY, i, PLAYC.PEN, 0, 60); return; }
    if (sp === SP.DFK && (tr & TRAIT_BIT.free_kick)) { cueT(m, i, 'free_kick'); return; }
    if (isOT && (tr & TRAIT_BIT.one_touch)) { cueT(m, i, 'one_touch'); return; }
    if (dgx > 20 && (tr & TRAIT_BIT.long_shot)) { cueT(m, i, 'long_shot'); return; }
    if (sp === SP.NONE && dgx < 16 && (tr & TRAIT_BIT.finisher)) { cueT(m, i, 'finisher'); return; } // 仕上げ役（B90）: ゴール近くで撃つ
    if (inS > 0.3 && dgx > 12) { cue(m, CUE.INSTR, i, INSTRC.SHOOT, 0, 200); return; }
    cue(m, CUE.PLAY, i, isOT ? PLAYC.ONETOUCH : PLAYC.SHOOT);
  } else if (bt === 4) { // 運ぶ
    if ((tr & TRAIT_BIT.cut_in) && Math.abs(y) > 12 && (bdx - x) * dir > 1) cueT(m, i, 'cut_in');
    else if (tr & TRAIT_BIT.hold_ball) cueT(m, i, 'hold_ball', 0, 400);
    else if (press > 0.45) cue(m, CUE.PLAY, i, PLAYC.DRIBBLE, 0, 200);
  } else if (bj < 0 && bt === 3) { // クリア
    if (press > 0.3) cue(m, CUE.PLAY, i, PLAYC.CLEAR, 0, 200);
  } else if (bj >= 0) {
    if (isOT && (tr & TRAIT_BIT.one_touch)) { cueT(m, i, 'one_touch'); return; }
    if (sp === SP.THROW && (tr & TRAIT_BIT.long_throw) && dd > 26) { cueT(m, i, 'long_throw'); return; }
    if ((tr & TRAIT_BIT.playmaker) && !cross && (sp === SP.NONE || sp === SP.FK) && (bdx - x) * dir > 8 && ((bdx - m.px[bj]) * dir > 5 || (bdx - x) * dir > 18)) { cueT(m, i, 'playmaker'); return; } // キラーパス（B90）: 裏・前方への決定的なパス
    if ((tr & TRAIT_BIT.link_up) && isOT && !cross) { cueT(m, i, 'link_up'); return; } // つなぎ役（B90 2回目）: ダイレクトでつなぐ
    if ((tr & TRAIT_BIT.switch_play) && !cross && (sp === SP.NONE || sp === SP.FK) && Math.abs(bdy - y) > 26) { cueT(m, i, 'switch_play'); return; } // サイドチェンジ（B90 2回目）
    if (bt === 3) { // 浮き球
      if (cross) cue(m, CUE.PLAY, i, PLAYC.CROSS);
      else if (dd > 35) { if (tr & TRAIT_BIT.long_feed) cueT(m, i, 'long_feed'); else cue(m, CUE.PLAY, i, PLAYC.LOB, 0, 200); }
    } else if ((bdx - m.px[bj]) * dir > 5) cue(m, CUE.PLAY, i, PLAYC.THROUGH); // 受け手の少し前へ出すパス（スルーパス）
    else if ((bdx - x) * dir > 18) cue(m, CUE.PLAY, i, PLAYC.FORWARD, 0, 240);
    else if (isOT) cue(m, CUE.PLAY, i, PLAYC.ONETOUCH, 0, 240);
  }
}
