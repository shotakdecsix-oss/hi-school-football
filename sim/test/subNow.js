// B181: 監督の交代予約は、中断の最中（ハーフタイムの笛の直後を含む）ならその中断で入る。ボールが動いていれば次の中断
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { prepareFriendly, baseSetup } from '../friendly.js';
import { MatchSession } from '../matchSession.js';
import { substitutionReadout } from '../matchReadout.js';
import { frame, run, digestMatch, createMatch } from '../../engine/match.js';
import { EV, I, PHASE } from '../../engine/consts.js';

const state = newGame(842), input = prepareFriendly(state, baseSetup(state)).input;
const status = s => substitutionReadout(s.input, frame(s.match), s.match.log).changes.at(-1).status;
const until = (s, phase) => { while (s.match.N[I.PHASE] !== phase) run(s.match, s.match.t + 1); };

{ // 中断の最中: すぐ入る。最初から再生しても同じ
  const s = new MatchSession(input);
  run(s.match, 6000); until(s, PHASE.PAUSE); run(s.match, s.match.t + 10); assert.equal(s.match.N[I.PHASE], PHASE.PAUSE);
  const seen = s.match.log.length, got = s.lineup('sub', { slot: 5, bench: 1 });
  assert.equal(status(s), 'done', 'いまの中断で入る');
  assert.deepEqual(got.events.slice(seen).map(e => [e[1], e[3]]), [[EV.SUB, 5]], '画面に新しく届く出来事は交代だけ');
  s.lineup('sub', { slot: 6, bench: 2 });
  assert.equal(status(s), 'done', '同じ中断の2人目も入る');
  run(s.match, s.match.t + 2400);
  const again = createMatch(s.input); run(again, s.match.t);
  assert.deepEqual(digestMatch(again), digestMatch(s.match), '最初の入力 + changes で同じ試合');
}
{ // ボールが動いている: 次の中断
  const s = new MatchSession(input);
  run(s.match, 6000); until(s, PHASE.LIVE);
  s.lineup('sub', { slot: 5, bench: 1 });
  assert.equal(status(s), 'pending');
}
{ // ハーフタイムの笛で止めたとき
  const s = new MatchSession(input);
  run(s.match, 60 * 1200, { [EV.HALF]: true }); // v65 は追加時間が延び前半が48分を超えることがある
  assert.equal(s.match.log.at(-1)[1], EV.HALF);
  // 前半のうちに監督の自動交代や怪我で控えが使われる種がある（v71 で展開が変わった）ので、空いている控えを選ぶ
  const bench = substitutionReadout(s.input, frame(s.match), s.match.log).bench.findIndex(b => !b.used);
  s.lineup('sub', { slot: 5, bench });
  assert.equal(status(s), 'done', 'ハーフタイムで入る');
}
console.log('OK 中断の最中の交代予約はその中断で入る');
