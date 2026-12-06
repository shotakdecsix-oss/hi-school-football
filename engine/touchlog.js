// ボールに触れた選手の記録（得点者とアシストの判定用）。
// 触れたとき（キック・コントロール・タックル・GKのはじき・ファーストタッチの乱れ）に markTouch を呼ぶ。
// チームごとに、最後に触れた選手（T1）とその tick、その直前に触れた同じチームの別の選手（T2。間に相手が触れていたら -1）とその tick を持つ。
import { I, ST, ST_N, F_B, dirOf } from './consts.js';
import { hypot } from './core/math.js';

// オフサイド（v28・v45）: 蹴られた球に最初に触れたのが、そのときオフサイドの位置にいた味方なら反則。v45: ①パスだけでなくクリア・浮き球・シュートも対象
// （decide.js が蹴った瞬間にマスクを立てる）。相手が触れたら解除（意図的なプレー）だが、飛んでいる味方のシュートが外野手に当たっただけ（GK以外）は解除しない。
// ②関与: 触れなくても、1m 超前の旗の選手が、球を受けた味方の 2m 以内、または受けた味方の近く（6m）の守備選手の 1.5m 以内、または相手GKの 2m 以内にいれば反則（その選手に）。
export const OFF_INV = 1.0, OFF_R_RECV = 3.0, OFF_R_DEF = 1.5, OFF_R_GK = 2.0, OFF_T = 120;
function offsideTouch(m, p, t, k) {
  const { N, px, py } = m, mask = N[I.OFFM], mk = (31 - Math.clz32(mask)) >= 11 ? 1 : 0; // マスクを立てたチーム
  if (t - N[I.KICKT] > OFF_T) { N[I.OFFM] = 0; return; } // 6秒を過ぎた球は、別のプレー
  if (k !== mk) { // 相手が触れた
    const isShotFlight = N[I.SHOTK] === mk && t - N[I.SHOTT] < 40 && p !== k * 11;
    if (!isShotFlight) N[I.OFFM] = 0; // 意図的なプレー（タックル・ヘディング・GK・クリア）は解除。シュートが当たっただけは解除しない
    return;
  }
  N[I.OFFM] = 0;
  if ((mask >> p) & 1) { N[I.OFFP] = p + 1; return; }
  const dir = dirOf(N, mk), o0 = (1 - mk) * 11, bf = m.F[F_B] * dir;
  let l1 = -1e9, l2 = -1e9;
  for (let j = o0; j < o0 + 11; j++) { const f = px[j] * dir; if (f > l1) { l2 = l1; l1 = f; } else if (f > l2) l2 = f; }
  const lim = Math.max(l2, bf, 0);
  for (let j = mk * 11; j < mk * 11 + 11; j++) {
    if (!((mask >> j) & 1) || px[j] * dir - lim <= OFF_INV) continue;
    let hit = hypot(px[j] - px[p], py[j] - py[p]) <= OFF_R_RECV;
    if (!hit && hypot(px[o0] - px[j], py[o0] - py[j]) <= OFF_R_GK) hit = true;
    for (let q = o0 + 1; q < o0 + 11 && !hit; q++) if (N[I.CARD + q] !== 2 && hypot(px[q] - px[p], py[q] - py[p]) <= 6 && hypot(px[q] - px[j], py[q] - py[j]) <= OFF_R_DEF) hit = true;
    if (hit) { N[I.OFFP] = j + 1; N[I.OFFX + j] = Math.round(px[j] * 100); N[I.OFFY + j] = Math.round(py[j] * 100); return; }
  }
}
import { statsTouch, statsReceive } from './stats.js';

// 選手 p が tick t にボールに触れた
export function markTouch(m, p, t) {
  const { N, team } = m, k = team[p], o = 1 - k;
  if (m.stats) statsTouch(m, p); // 試合の統計（直前に触れた選手 N[I.LAST] を見るので、書き換える前に）
  N[I.LAST] = p;
  if (m.F) { m.F[F_B + 8] = 0; m.F[F_B + 9] = 0; } // 誰かが触れたら回転は消える（回転をかけるキックは、この後で与える。E3-b）
  if (N[I.OFFM] !== 0) offsideTouch(m, p, t, k);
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
