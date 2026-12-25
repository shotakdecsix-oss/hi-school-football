import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { newSuccess, setTraining } from '../success/state.js';
import { debugForceWindow, debugForceCup, debugToOffseason, debugCupIds } from '../success/debugNt.js';
import { prepareNtMatch } from '../success/ntMatch.js';
import { prepareNtCupMatch } from '../success/ntCup.js';
import { joinClub } from './successJoin.js';

// beffe47（D-2の切り出し前）の形。ユニフォームを除いた準備結果（名簿とエンジン入力）。親善6試合・大会3試合。
// 実名名簿（2026-12-25）でクラブの強さが変わり、主人公の立場・契約・経験の値だけが変わった（代表の味方・相手は同じ）。
const expected = 'dc5e3c146714ec15685ae122e0327155673255b53e683dde6aa679f6250580d4';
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
// ユニフォーム（kits。見た目だけ）は比べない。
const actual = createHash('sha256').update(JSON.stringify(prepared, (k, v) => (k === 'kits' ? undefined : v))).digest('hex');
assert.equal(actual, expected, '代表戦の名簿・試合入力が切り出し前と一致する');
console.log('OK B23 D-2: 親善6試合・大会3試合の準備結果が切り出し前と一致');
