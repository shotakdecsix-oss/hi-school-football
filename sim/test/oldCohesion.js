// 古い版（〜24）の形に戻して移行を確かめる試験用: 浸透のキーは陣形名（使用中の陣形1つ）。
// 版25 の移行（M2）は陣形の値を6スタイル全部に写すので、比べる元の状態も6スタイル同じ値にそろえておく。
import { TACTIC_STYLE_IDS } from '../../data/tacticStyles.js';
import { tacticKey, currentTactics, styleWeights, mainStyle } from '../cohesion.js';
const mainOf = s => mainStyle(styleWeights(currentTactics(s)));
export function sameStyles(s) {
  const c = s.club.cohesion; if (!c) return s;
  const cur = c.fam[mainOf(s)];
  c.fam = cur && Object.keys(cur).length ? Object.fromEntries(TACTIC_STYLE_IDS.map(id => [id, { ...cur }])) : {};
  return s;
}
export function cohesionV24(world) {
  const c = world.club.cohesion; if (!c) return world;
  const cur = c.fam[mainOf(world)];
  c.fam = cur ? { [tacticKey(world)]: { ...cur } } : {};
  return world;
}
