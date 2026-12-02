// サクセスの試合の計算。最初に1試合を最後まで計算して結果（練習の成果の時刻を含む）を確定し、
// 観戦・ハイライトは同じ入力をもう一度進めて見せる（同じ入力なので同じ試合になる）。
import { createMatchRunner } from '../sim/success/match.js';

let prepared, runner;
const view = (v) => ({ frame: v.frame, trail: v.trail, events: v.events, cues: v.cues, input: v.input, players: v.players, finished: v.finished, stats: v.stats });
self.onmessage = ({ data }) => {
  try {
    let value;
    if (data.type === 'prepare') {
      prepared = data.prepared;
      const first = createMatchRunner(prepared);
      first.advance();
      value = first.result();
    } else if (data.type === 'open') {
      runner = createMatchRunner(prepared);
      value = view(runner.advance(0));
    } else if (data.type === 'advance') {
      value = view(runner.advance(data.until, {}, data.trail));
    } else if (data.type === 'instr') {
      // 試合中に主人公の個人指示を替える。観戦中の試合に入れ（不正な値は例外）、同じ変更を最初の入力に足して最後まで計算し直す
      // （成果・得点・保存する記録を、替えたあとの試合のものにするため。同じ入力なので観戦の続きと同じ試合になる）
      const v = runner.session.instr(data.slot, data.instr);
      const change = runner.session.input.changes.at(-1);
      prepared = { ...prepared, input: { ...prepared.input, changes: [...prepared.input.changes, change] } };
      const first = createMatchRunner(prepared);
      first.advance();
      value = { view: view(v), result: first.result() };
    } else if (data.type === 'stats') value = runner.session.liveStats();
    else throw new Error('不明な試合操作です');
    self.postMessage({ id: data.id, value });
  } catch (e) { self.postMessage({ id: data.id, error: e.message }); }
};
// 読み込みが終わる前に送られた指示は届かないことがあるので、準備できたことを知らせる
self.postMessage({ ready: true });
