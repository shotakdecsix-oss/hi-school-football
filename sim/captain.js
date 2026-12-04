import { ownPlayers, isActivePlayer } from './players.js';
// 主将（監督が任命。空席もある）と女性マネージャー（運営の画面で迎える。0〜1人）。
export const captainId = state => state.club.captain ?? null;
export const isCaptain = (state, id) => state.club.captain === id;
export function setCaptain(state, id) {
  const next = structuredClone(state);
  if (id === null) { next.club.captain = null; return next; }
  const p = ownPlayers(state).find(p => p.id === id);
  if (!isActivePlayer(p)) throw new Error('現役の部員を主将に指定してください');
  next.club.captain = id;
  return next;
}
export const hasFemaleManager = state => !!state.club.fmgr;
export function welcomeFemaleManager(state) {
  if (state.club.fmgr) throw new Error('女性マネージャーはすでにいます');
  const next = structuredClone(state);
  next.club.fmgr = { day: state.clock.day };
  return next;
}
