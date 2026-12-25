// 代表の「簡易で進める」: 観戦と同じ準備・同じエンジンの試合（runMatch）で結果を出す（SHO 2026-12-25）。
// run = 準備した試合 → 結果（画面ではワーカー）。range = 'game'（次の1試合）| 'step'（今の窓・大会の残り）| 'cycle'（周期の終わりまで）。
// 中止は試合と試合の間で効き、終わった試合までを返す。
import { applyGame, nextGame } from '../sim/national/cycle.js';
import { prepareCycleMatch, gameOfResult } from './nationalPlay.js';

export async function quickPlay(state, range, { run, onGame, stopped = () => false }) {
  const at = state.cycle.step;
  let next = state, count = 0, error = null;
  while (next.phase !== 'cycleEnd' && nextGame(next) && !stopped()) {
    try {
      const game = gameOfResult(await run(prepareCycleMatch(next)));
      const before = next;
      next = applyGame(before, game);
      count++; onGame?.(before, game, count);
    } catch (e) { error = e; break; }
    if (range === 'game' || (range === 'step' && next.cycle.step !== at)) break;
  }
  return { next, count, error };
}
