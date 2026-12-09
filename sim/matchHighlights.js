import { EV } from '../engine/consts.js';
import { isChance } from './matchReview.js';

// 試合の「見せ場」（ハイライト表示で見る場面）。判定はここ1か所。決定機の基準は matchReview.js の CHANCE_XG と同じ（isChance を使う）。
// 見せ場 = 得点・決定機（xG が CHANCE_XG 以上のシュート。試合中のPKを含む）・退場・PK戦のキック・怪我・交代（成功したもの）。
// 試合の結果は変えない: 記録（events）を読むだけ。
const HZ = 20;
export const HL_BEFORE = 10 * HZ; // 見せ場の10秒前から見せる
export const HL_AFTER = 5 * HZ;   // 見せ場の5秒後まで見せる
export const HL_STOPS = { [EV.GOAL]: true, [EV.SHOT]: true, [EV.CARD]: true, [EV.PK]: true, [EV.PKK]: true, [EV.SUB]: true, [EV.INJURY]: true }; // run() の停止指定（判定に必要な種類だけ）

export function isHighlight(e) {
  switch (e[1]) {
    case EV.GOAL: case EV.PK: case EV.PKK: case EV.INJURY: return true;
    case EV.SHOT: return isChance(e) || e[7] === 2; // 試合中のPKは xG にかかわらず
    case EV.CARD: return e[4] === 2 || e[4] === 3;  // 退場（警告だけは見せ場にしない）
    case EV.SUB: return !!e[5];                      // 交代（できなかった分は除く）
    default: return false;
  }
}

// 見せ場の時刻（tick）の昇順。同じ記録なら毎回同じ。
export const highlightTicks = events => events.filter(isHighlight).map(e => e[0]);

// 近い見せ場はつなげた区間にする: [{ from, to }]。from は 0 より前にならない。
export function mergeWindows(ticks, before = HL_BEFORE, after = HL_AFTER) {
  const out = [];
  for (const t of ticks) {
    const from = Math.max(0, t - before), to = t + after, last = out.at(-1);
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else out.push({ from, to });
  }
  return out;
}
