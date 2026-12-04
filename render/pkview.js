// PK戦の体の向き（見た目だけ。試合の結果に影響しない）。engine/pk.js の stepPK は体の向き（F_FACE）を更新しないので、描画側で決める（B48）。
// キッカー → ゴール（ボールと同じ向き）／守るGK → キッカー／ほかの選手 → ボール。
// キッカーは、直前の1本の結果（EV.PKK = [t, EV.PKK, 蹴ったチーム, 蹴った人, 結果]）から決める: 結果を見せている間（PK_SHOW tick = engine/pk.js の 60）は蹴った人、
// そのあとの次の1本は反対のチームの、ボールのマークに最も近い外野手（1本目は両チームから）。守るGKは蹴るチームの相手側（11×(1−蹴るチーム)）。
import { HL, NP } from '../engine/consts.js';

const PK_SHOW = 60;
// xy = 22人の [x,y,…]（frameLite の xy）、t = そのコマの tick、last = t 以前で最後の PKK の記録（なければ null）、prev = その前の PKK の記録（次に蹴るチームの前の1本。なければ null）。戻り値 { kicker, gk }
// 次のキッカーは、蹴るチームの外野手のうち、センターサークルの自分の位置（engine/pk.js の circle: 半径 6.5m）から最も離れた選手（ほかの選手はそこで待つ。歩き出した直後でも分かる）。
export function pkRoles(xy, t, last, prev = null, xyPrev = null) {
  if (last && t - last[0] <= PK_SHOW) return { kicker: last[3], gk: (1 - last[2]) * 11 };
  const kk = last ? 1 - last[2] : -1; let k = -1, md = 0.3; // 位置から 30cm 以上離れ、しかも離れていく（2m 以上離れた選手は止まっていてもよい）選手がキッカー候補。戻る途中・位置のぶれの選手は除く
  const dev = (a, j) => { const w = (2 * Math.PI * (j + 0.5)) / NP; return Math.hypot(a[2 * j] - 6.5 * Math.cos(w), a[2 * j + 1] - 6.5 * Math.sin(w)); };
  for (let j = 0; j < NP; j++) {
    if (j === 0 || j === 11 || (kk >= 0 && (j < 11 ? 0 : 1) !== kk) || (prev && j === prev[3])) continue; // 蹴るチームの前の1本（prev）の選手は、まだ自分の位置へ戻る途中
    const d = dev(xy, j);
    if (d > md && (!xyPrev || d > dev(xyPrev, j) + (d > 2 ? -0.002 : 0.002))) { md = d; k = j; }
  }
  if (kk >= 0) return { kicker: k, gk: (1 - kk) * 11 };
  const g0 = Math.hypot(xy[0] - HL, xy[1]), g1 = Math.hypot(xy[22] - HL, xy[23]); // 1本目: 蹴るチームは分からないので、ゴール中央に近いほうの GK
  return { kicker: k, gk: g0 <= g1 ? 0 : 11 };
}
// 次のキッカーがまだ歩き出していない間は kicker = -1（全員がボールのほうを向く）
// roles = pkRoles(...)、(x, z) = 向きを決める選手 i の位置、ball = [x,y,h]。戻り値は rad（+x が 0、+z(y) が π/2）
export function pkHeading(i, roles, xy, ball, x, z) {
  if (i === roles.kicker) return Math.atan2(-z, HL - x);
  if (i === roles.gk && roles.kicker >= 0) return Math.atan2(xy[2 * roles.kicker + 1] - z, xy[2 * roles.kicker] - x);
  return Math.atan2(ball[1] - z, ball[0] - x);
}
// st.log（出来事の記録）から、t 以前で最後の PKK とその前の PKK を探す。戻り値 [last, prev]（なければ null）
export function lastPkKicks(log, t) { let last = null; for (let i = log.length - 1; i >= 0; i--) if (log[i][1] === 9 && log[i][0] <= t) { if (!last) last = log[i]; else return [last, log[i]]; } return [last, null]; }
