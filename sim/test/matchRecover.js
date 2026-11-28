// Worker が失われたときの復帰（ui/matches.js recover）の前提: 最後に見えた view.input から作り直して同じ時刻まで進めると、同じ試合になる。
import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {prepareFriendly, baseSetup} from '../friendly.js';
import {MatchSession} from '../matchSession.js';
import {digestMatch} from '../../engine/match.js';
const state = newGame(842), input = prepareFriendly(state, baseSetup(state)).input; input.seed = 11;
const a = new MatchSession(structuredClone(input)); a.advance(6000, {});
a.tactics?.(a.input.teams[0].tactics); // 途中の変更が入力に残っても同じ
const v = a.advance(9000, {}), b = new MatchSession(structuredClone(v.input));
const w = b.advance(v.frame.t, {});
assert.equal(w.frame.t, v.frame.t); assert.equal(digestMatch(b.match), digestMatch(a.match), '作り直しても同じ位置・同じ状態');
assert.equal(JSON.stringify(b.liveStats()), JSON.stringify(a.liveStats()), '統計も同じ');
const c = a.advance(Infinity, {}), d = b.advance(Infinity, {}); assert.equal(digestMatch(a.match), digestMatch(b.match), '続きも同じ');
console.log('matchRecover: ok');
