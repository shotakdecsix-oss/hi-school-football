// ボールに触れた選手の記録（得点者とアシストの判定用）。
// 触れたとき（キック・コントロール・タックル・GKのはじき・ファーストタッチの乱れ）に markTouch を呼ぶ。
// チームごとに、最後に触れた選手（T1）とその tick、その直前に触れた同じチームの別の選手（T2。間に相手が触れていたら -1）とその tick を持つ。
import { I, ST, ST_N } from './consts.js';
import { statsTouch, statsReceive } from './stats.js';

// 選手 p が tick t にボールに触れた
export function markTouch(m, p, t) {
  const { N, team } = m, k = team[p], o = 1 - k;
  if (m.stats) statsTouch(m, p); // 試合の統計（直前に触れた選手 N[I.LAST] を見るので、書き換える前に）
  N[I.LAST] = p;
  if (N[I.OFFM] !== 0) { // オフサイド（v28）: 蹴られたパスに最初に触れたのが、そのときオフサイドの位置にいた味方なら反則
    if ((N[I.OFFM] >> p) & 1) N[I.OFFP] = p + 1;
    N[I.OFFM] = 0;
  }
  const broken = N[I.T1T + o] > N[I.T1T + k]; // 前に触れてから、相手が触れた
  if (N[I.T1 + k] !== p) {
    if (broken) N[I.T2 + k] = -1;
    else { N[I.T2 + k] = N[I.T1 + k]; N[I.T2T + k] = N[I.T1T + k]; }
    N[I.T1 + k] = p;
  } else if (broken) N[I.T2 + k] = -1;
  N[I.T1T + k] = t;
}

// ゴールの記録 [得点者, アシスト, オウンゴール(0/1)]。k = 得点したチーム、t = ゴールの tick。
// 得点者は、その側で最後にボールに触れた選手。最後に触れたのが守る側の選手（GKのはじき・ディフレクション）でも、
// その側の最後の接触が3秒以内なら、その選手の得点。それより前なら、最後に触れた守る側の選手のオウンゴール。
// アシストは、得点者の直前に触れた同じチームの別の選手（間に相手が触れていない）で、その接触が10秒以内のとき。
export const DEFLECT_T = 60, ASSIST_T = 200; // 3秒・10秒（tick）
export function goalCredit(m, k, t) {
  const { N, team } = m, last = N[I.LAST];
  const lastK = last >= 0 ? team[last] : -1;
  let scorer = last, og = 0;
  if (lastK !== k) {
    if (N[I.T1 + k] >= 0 && t - N[I.T1T + k] <= DEFLECT_T) scorer = N[I.T1 + k];
    else og = last >= 0 ? 1 : 0;
  }
  const a = N[I.T2 + k];
  const assist = !og && scorer === N[I.T1 + k] && a >= 0 && t - N[I.T2T + k] <= ASSIST_T ? a : -1;
  return [scorer, assist, og];
}

// 選手 p がボールを受けた（コントロールした／止めずに蹴る）ときの記録: パスの成功・奪われた数、保持するチームの入れ替え（切り替えの窓の起点）、保持の連なりの始まり、ボールの持ち主。
// brain.js の takeControl と、decide.js のワンタッチ（止めずに蹴る）が使う
export function receiveBook(m, p) {
  const { N, team } = m, k = team[p], pk = N[I.PASSK];
  if (m.stats) statsReceive(m, p, pk); // 試合の統計（パスの成功・奪った）
  if (pk >= 0) N[I.ST + k * ST_N + (pk === k ? ST.PASSOK : ST.ICPT)]++; // パス成功か、相手に奪われたか
  if (N[I.POSS] !== k) N[I.CHGT] = m.t; // ボールを持つチームが入れ替わった（切り替えの窓の起点）
  if (N[I.POSS] !== k || N[I.POSST] < 0) N[I.POSST] = m.t; // 保持の連なりの始まり（入れ替わったときと、中断・クリアのあとの最初のコントロール）
  N[I.PASSK] = -1; N[I.OWN] = p; N[I.POSS] = k; markTouch(m, p, m.t); N[I.RECV] = -1; N[I.SHOTK] = -1; N[I.GOT] = m.t;
}
