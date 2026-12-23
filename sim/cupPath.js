// B168: 大会表の「自校の山」。保存は持たず、組合せ表（comp.bracket）から毎回作る。
import { winnerOf } from './competitions.js';

const has = (state, node, id) => {
  if (node.bye) return node.bye === id;
  const m = state.matches[node.match];
  return m.home === id || m.away === id;
};
// 各回戦で自校の筋にある枠の番号（まだ無い・分からない回戦は -1）。敗れた後は、勝ち上がった相手を追う。
export function ownPath(state, comp) {
  let follow = null;
  return comp.bracket.map(nodes => {
    let i = nodes.findIndex(n => has(state, n, state.ownSchool));
    if (i < 0 && follow) i = nodes.findIndex(n => has(state, n, follow));
    if (i >= 0) {
      const n = nodes[i];
      follow = n.bye || winnerOf(state.matches[n.match]);
    } else follow = null;
    return i;
  });
}
// 回戦 r（0始まり）で「自校の山」として出す枠の数。1次予選の組は1組（4→2→1）、ほかは 8→4→2（次に当たる相手の枠まで）
export function hillSize(comp, r) {
  const stage = comp.plan.stageInfo?.find(g => r >= g.from && r < g.from + g.rounds);
  return stage?.blocks ? Math.max(1, 4 >> (r - stage.from)) : Math.max(2, 8 >> r);
}
// 回戦 r で出す枠。自校の筋が無い回戦は空
export function hillNodes(comp, r, index) {
  if (index < 0) return [];
  const size = hillSize(comp, r), from = Math.floor(index / size) * size;
  return comp.bracket[r].slice(from, from + size);
}
// 後の段から登場する自校の、最初の回戦（0始まり）。それ以外は -1
export function ownEntryRound(state, comp) {
  const found = Object.entries(comp.plan.entries || {}).find(([, e]) => e.ids.includes(state.ownSchool));
  return found ? Number(found[0]) : -1;
}
