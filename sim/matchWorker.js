import { MatchSession } from './matchSession.js';
let session;
self.onmessage = ({ data }) => {
  try {
    let value;
    if (data.type === 'ping') value = 1;
    else if (data.type === 'start') { session = new MatchSession(data.input); value = session.view(); }
    else if (!session) throw new Error('試合を開始してください');
    else if (data.type === 'advance') value = session.advance(data.until, data.stops, data.trail);
    else if (data.type === 'watch') value = session.watch(data.speed,data.chanceSpeed,data.target,data.stops,data.trail);
    else if (data.type === 'tactics') value = session.tactics(data.tactics);
    else if (data.type === 'zones') value = session.zones(data.zones, data.gone);
    else if (data.type === 'sub') value = session.substitute(data.slot, data.bench);
    else if (data.type === 'injuryOptions') value = session.injuryOptions(data.slot);
    else if (data.type === 'injurySub') value = session.injurySub(data.slot, data.bench);
    else if (data.type === 'stats') value = session.liveStats();
    else if (data.type === 'result') value = session.result();
    else throw new Error('不明な試合操作です');
    self.postMessage({ id: data.id, value });
  } catch (e) { self.postMessage({ id: data.id, error: e.message }); }
};
