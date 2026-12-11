import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { newSuccess, setTraining } from '../success/state.js';
import { debugForceWindow, debugForceCup, debugToOffseason, debugCupIds } from '../success/debugNt.js';
import { prepareNtMatch } from '../success/ntMatch.js';
import { prepareNtCupMatch } from '../success/ntCup.js';
import { joinClub } from './successJoin.js';

// beffe47（D-2の切り出し前）。親善6試合・大会3試合の名簿とエンジン入力を含む準備結果。
const expected = '2be1fa4fe6d3f8e95783fb54f9d3761a8b70cf95204693f234e09d166fc28a4d';
const prepared = [];
for (const seed of [11, 29, 73]) {
  const initial = newSuccess(seed);
  const state = joinClub(initial, initial.offers[0].id);
  const window = debugForceWindow(state, 'u20');
  const friendly = setTraining(window.state, window.plan);
  for (const game of [0, 1]) prepared.push(prepareNtMatch(friendly, game));
  const offseason = debugToOffseason(state);
  const cup = debugForceCup(offseason, debugCupIds(offseason)[0]);
  prepared.push(prepareNtCupMatch(cup));
}
const actual = createHash('sha256').update(JSON.stringify(prepared)).digest('hex');
assert.equal(actual, expected, '代表戦の名簿・試合入力が切り出し前と一致する');
console.log('OK B23 D-2: 親善6試合・大会3試合の準備結果が切り出し前と一致');
