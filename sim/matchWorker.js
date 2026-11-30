import { MatchSession } from './matchSession.js';
import { MatchPlayback } from './matchPlayback.js';
let session, playback;
self.onmessage = ({ data }) => {
  try {
    let value;
    if (data.type === 'ping') value = 1;
    else if (data.type === 'start') { session = new MatchSession(data.input, { day: data.day }); playback = new MatchPlayback(session); value = playback.view(session.view()); }
    else if (!session) throw new Error('試合を開始してください');
    else if (data.type === 'advance' || data.type === 'watch') value = playback.advance(data);
    else if (['tactics','zones','sub','injurySub'].includes(data.type)) value = playback.intervene(data.type, data);
    else if (data.type === 'injuryOptions') value = session.injuryOptions(data.slot);
    else if (data.type === 'stats') value = session.liveStats();
    else if (data.type === 'result') value = session.result();
    else throw new Error('不明な試合操作です');
    self.postMessage({ id: data.id, value });
  } catch (e) { self.postMessage({ id: data.id, error: e.message }); }
};
