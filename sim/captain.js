import {cloneState} from './cold.js';
import { ownPlayers, isActivePlayer } from './players.js';
import { FMGR_MAX, bumpMorale, MOOD_CAPTAIN_ON, MOOD_CAPTAIN_OFF } from './playerMood.js';
// 主将（監督が任命。空席もある）と女性マネージャー（運営の画面で迎える・減らす。0〜3人。club.fmgr は null か {day:最初に迎えた日, n:人数}）。
export const captainId = state => state.club.captain ?? null;
export const isCaptain = (state, id) => state.club.captain === id;
// B100 段2: 任命された本人のやる気 +5、外された前の主将 −8（交代で外れたときも。卒業で空席になるときは変えない）。同じ人の再任命は何もしない。
export function setCaptain(state, id) {
  const old = state.club.captain ?? null;
  if (id !== null) { const p = ownPlayers(state).find(p => p.id === id); if (!isActivePlayer(p)) throw new Error('現役の部員を主将に指定してください'); }
  if (id === old) return state;
  const next = cloneState(state);
  next.club.captain = id;
  if (old !== null && isActivePlayer(next.persons[old])) bumpMorale(next.persons[old], MOOD_CAPTAIN_OFF);
  if (id !== null) bumpMorale(next.persons[id], MOOD_CAPTAIN_ON);
  return next;
}
export const femaleManagerCount = state => state.club.fmgr?.n ?? 0;
export const hasFemaleManager = state => femaleManagerCount(state) > 0;
export function welcomeFemaleManager(state) {
  const n = femaleManagerCount(state);
  if (n >= FMGR_MAX) throw new Error(`女性マネージャーは${FMGR_MAX}人までです`);
  const next = cloneState(state);
  next.club.fmgr = n ? { day: state.club.fmgr.day, n: n + 1 } : { day: state.clock.day, n: 1 };
  return next;
}
export function dismissFemaleManager(state) {
  const n = femaleManagerCount(state);
  if (!n) throw new Error('女性マネージャーはいません');
  const next = cloneState(state);
  next.club.fmgr = n === 1 ? null : { day: state.club.fmgr.day, n: n - 1 };
  return next;
}
