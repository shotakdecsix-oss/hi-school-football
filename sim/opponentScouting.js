import { cloneState } from './cold.js';
import { isOwnMatch, nextOwnMatch, opponentId } from './competitions.js';
import { actionUsed } from './recruiting.js';
import { freeOpponentScout } from './managerPerks.js';

const KIND = 'opponentScout';

export function opponentScoutReport(state, fixture) {
  if (!fixture || fixture.res !== null || !isOwnMatch(state, fixture)) return null;
  const opponent = opponentId(state, fixture);
  return state.inbox.find(item => item.kind === KIND && item.params?.fixture === fixture.id && item.params?.opponent === opponent) || null;
}

export function scoutOpponent(state, fixtureId) {
  const fixture = nextOwnMatch(state);
  if (!fixture || fixture.id !== fixtureId) throw new Error('偵察する対戦相手が変わりました');
  if (opponentScoutReport(state, fixture)) throw new Error('この試合の相手は偵察済みです');
  if (state.inbox.some(item => item.need && !item.done)) throw new Error('先に届いた報告を確認してください');
  const free = freeOpponentScout(state);
  if (!free && actionUsed(state)) throw new Error('今日の行動は使用済みです。翌日また行動できます');
  const next = cloneState(state), day = state.clock.day;
  const id = 'e' + (next.meta.nextId.e++).toString(36);
  next.inbox.push({ id, day, kind: KIND, params: { fixture: fixtureId, opponent: opponentId(state, fixture) }, need: false, done: true });
  if (!free) next.club.actions = { day, slots: [{ kind: KIND, target: fixtureId }] };
  return next;
}
