import assert from 'node:assert/strict';
import { newNational, setSquad, squadPool } from '../national/save.js';
import { autoCall } from '../national/squad.js';
import { cardById, personKey } from '../national/cards.js';
import * as C from '../national/cycle.js';
import { prepareCycleMatch, gameOfResult } from '../../ui/nationalPlay.js';
import { quickPlay } from '../../ui/nationalQuick.js';
import { createRunner, runMatch } from '../pro/match.js';
const squadOf = (state) => {
  const ps = squadPool(state), seen = new Set(), ids = [];
  let gk = 0;
  for (const p of ps) {
    const k = p.name.join(''), isGk = p.play.mainPosition === 'GK';
    if (seen.has(k) || (isGk && gk >= 3)) continue;
    seen.add(k); if (isGk) gk++; ids.push(p.id); if (ids.length >= 23) break;
  }
  return ids;
};
const start = (seed = 11) => { const s = newNational(seed, { mode: 'history', managerName: '試験' }); return C.beginCycle(setSquad(s, squadOf(s))); };
const s = start(11);
const watched = createRunner(prepareCycleMatch(s)); watched.advance();
const one = await quickPlay(s, 'game', { run: runMatch });
assert.equal(one.count, 1);
assert.deepEqual(one.next, C.applyGame(s, gameOfResult(watched.result())));
let n = 0;
const stop = await quickPlay(s, 'cycle', { run: runMatch, stopped: () => n >= 2, onGame: () => n++ });
assert.equal(stop.count, 2);
console.log('OK 代表の簡易進行: 観戦と同じ結果・途中で止められる');
