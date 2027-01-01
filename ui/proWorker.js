// Jリーグモードの試合の計算。同じ入力なら、どんな刻みで進めても同じ結果になる。
import { createRunner, runMatch } from '../sim/pro/match.js';

let runner;
const view = (v) => ({ frame: v.frame, trail: v.trail, events: v.events, cues: v.cues, shots: v.shots, posts: v.posts, input: v.input, players: v.players, finished: v.finished, stats: v.stats, stopped:v.stopped, coming: v.coming,
  lineupQueue: v.lineupQueue, interventionError: v.interventionError });
self.onmessage = ({ data }) => {
  try {
    let value;
    if (data.type === 'skip') value = runMatch(data.prepared);
    else if (data.type === 'open') { runner = createRunner(data.prepared); value = view(runner.advance(0)); }
    else if (data.type === 'advance') value = view(runner.advance(data.until, data.trail, data.stops));
    else if (data.type === 'watch') value = view(runner.session.watch(data.speed, 2, Infinity, data.stops || {}, data.trail,
      (until, stops, trail) => runner.advance(until, trail, stops)));
    else if (data.type === 'lineup') value = view(runner.lineup(data.action, data.args));
    else if (['tactics', 'zones', 'sub', 'swap', 'cancel'].includes(data.type)) value = view(runner.intervene(data.type, data));
    else if (data.type === 'rest') { runner.advance(); value = runner.result(); }
    else if (data.type === 'result') value = runner.result();
    else if (data.type === 'stats') value = runner.session.liveStats();
    else throw new Error('不明な試合操作です');
    self.postMessage({ id: data.id, value });
  } catch (e) { self.postMessage({ id: data.id, error: e.message }); }
};
// 読み込みが終わる前に送られた指示は届かないことがあるので、準備できたことを知らせる
self.postMessage({ ready: true });
