// 自校（チーム0）の攻める向きの表示（見た目だけ。試合の結果には関わらない）。純関数だけ（three・DOM に触らない）。
import { HL, HW, GOAL_HW } from '../engine/consts.js';

// frame().half → 自校の攻める向き（+1=x の＋側・-1=－側・0=表示しない）。前半・延長前半は＋、後半・延長後半は－。PK戦（5）は表示しない（engine/consts.js の dirOf と同じ。試験 attack:）
export const attackSign = (half) => (half === 1 || half === 3 ? 1 : half === 2 || half === 4 ? -1 : 0);

// 2D: 攻めるゴールを塗り、タッチラインの外に矢印を並べる（pitchSvg の座標）
export function attackSvg(ex, color) {
  if (!ex) return '';
  const gx = ex > 0 ? HL : -HL - 2.4;
  let s = `<g pointer-events="none"><rect x="${gx}" y="${-GOAL_HW - 0.6}" width="2.4" height="${2 * GOAL_HW + 1.2}" fill="${color}" stroke="#fff" stroke-width="0.35"/>`;
  for (const y of [-HW - 2, HW + 2]) for (const x of [-26, 0, 26]) {
    s += `<path d="M${x - 2.6 * ex} ${y - 1.5}L${x + 0.2 * ex} ${y - 1.5}L${x + 2.6 * ex} ${y}L${x + 0.2 * ex} ${y + 1.5}L${x - 2.6 * ex} ${y + 1.5}L${x - 0.2 * ex} ${y}Z" fill="${color}" stroke="#fff" stroke-width="0.3"/>`;
  }
  return s + '</g>';
}

// 3D: 世界の向き (ex,0,0) が画面でどちらに見えるか（CSS の rotate の度。0=右・-90=上）。m = カメラの matrixWorldInverse.elements。奥へ向かうときは上向きにする
export function screenAngle(m, ex) {
  const x = m[0] * ex, up = m[1] * ex - 0.6 * m[2] * ex;
  return Math.atan2(-up, x) * 180 / Math.PI;
}
