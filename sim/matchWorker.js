// 受信口を先に開く。静的 import だと、読み込み経路にトップレベル await（sim/materials.js の名前データ取得）が混ざったとき、
// 準備前に届いた最初の 'start' が失われて試合が始まらない（2026-12-03 不具合）。重いモジュールは動的に読み、届いた要求は読み込み後に順番に処理する。
let session, playback;
const ready = Promise.all([import('./matchSession.js'), import('./matchPlayback.js')]);
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(() => handle(data));
};
async function handle(data) {
  try {
    const [{ MatchSession }, { MatchPlayback }] = await ready;
    let value;
    if (data.type === 'ping') value = 1;
    else if (data.type === 'start') { session = new MatchSession(data.input, { day: data.day }); playback = new MatchPlayback(session); value = playback.view(session.view()); }
    else if (!session) throw new Error('試合を開始してください');
    else if (data.type === 'advance' || data.type === 'watch') value = playback.advance(data);
    else if (data.type === 'lineup') value = playback.view(session.lineup(data.action, data.args));
    else if (['tactics','zones','sub','injurySub','swap','cancel'].includes(data.type)) value = playback.intervene(data.type, data);
    else if (data.type === 'injuryOptions') value = session.injuryOptions(data.slot);
    else if (data.type === 'stats') value = session.liveStats();
    else if (data.type === 'result') value = session.result();
    else throw new Error('不明な試合操作です');
    self.postMessage({ id: data.id, value });
  } catch (e) { self.postMessage({ id: data.id, error: e.message }); }
}
