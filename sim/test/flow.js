// 通し試験の中身（ブラウザは flow.html、起動は tools/browserflow.mjs）。画面の操作ではなく、画面が使うのと同じ進行・試合・保存の入口を呼ぶ。
import {newGame} from '../state.js';
import {advanceDay} from '../advance.js';
import {prepareFriendly, baseSetup, completeFriendly} from '../friendly.js';
import {MatchSession} from '../matchSession.js';
import {checkState} from '../check.js';
import {readReports} from './reportHelpers.js';

const check = (ok, name) => { if (!ok) throw new Error(name); };
const mark = state => JSON.stringify([state.clock.day, Object.keys(state.matches), Object.values(state.matches).map(m => m.res), Object.keys(state.persons).length]);
const timed = (log, name, since) => log(`OK ${name}（${((Date.now() - since) / 1000).toFixed(1)}秒）`);

export async function startFlow(store, log) {
  let since = Date.now(), state = newGame(987);
  await store.save(state, 'manual1'); timed(log, '新規開始', since);
  since = Date.now();
  for (let i = 0; i < 7; i++) { state = advanceDay(readReports(state)).state; await store.save(state, 'manual1'); }
  check(state.clock.day === 7, '7日進行'); timed(log, '7日進行と毎日の保存', since);
  since = Date.now();
  const session = prepareFriendly(state, baseSetup(state)), match = new MatchSession(session.input);
  check(match.advance(Infinity).finished, '試合が終わらない');
  state = completeFriendly(state, session, match.result());
  timed(log, `試合 ${state.matches[session.id].res.h}-${state.matches[session.id].res.a}`, since);
  since = Date.now();
  check(checkState(state).length === 0, '試合後の状態の検査'); await store.save(state, 'manual1'); timed(log, '保存', since);
  return mark(state);
}

export async function resumeFlow(store, log, before) {
  const since = Date.now(), saved = await store.load('manual1');
  check(saved && !saved.recovered, '保存を読めない');
  check(mark(saved.state) === before, '再開した内容が保存前と違う');
  const next = advanceDay(readReports(saved.state)).state;
  check(next.clock.day === saved.state.clock.day + 1 && checkState(next).length === 0, '再開後に1日進めない');
  await store.save(next, 'manual1'); timed(log, '再読込→再開→1日進行', since);
}
