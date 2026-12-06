import { ownPlayers, isActivePlayer } from './players.js';
import { FMGR_MAX } from './playerMood.js';
// 主将（監督が任命。空席もある）と女性マネージャー（運営の画面で迎える・減らす。0〜3人。club.fmgr は null か {day:最初に迎えた日, n:人数}）。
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
export const femaleManagerCount = state => state.club.fmgr?.n ?? 0;
export const hasFemaleManager = state => femaleManagerCount(state) > 0;
export function welcomeFemaleManager(state) {
  const n = femaleManagerCount(state);
  if (n >= FMGR_MAX) throw new Error(`女性マネージャーは${FMGR_MAX}人までです`);
  const next = structuredClone(state);
  next.club.fmgr = n ? { day: state.club.fmgr.day, n: n + 1 } : { day: state.clock.day, n: 1 };
  return next;
}
export function dismissFemaleManager(state) {
  const n = femaleManagerCount(state);
  if (!n) throw new Error('女性マネージャーはいません');
  const next = structuredClone(state);
  next.club.fmgr = n === 1 ? null : { day: state.club.fmgr.day, n: n - 1 };
  return next;
}
