// 試験用: 入団・オフのあとのキャンプを、練習も抽選もせずに飛ばして開幕の状態にする（キャンプそのものは successCamp.js で試す）。
import { joinClub as join, startCamp } from '../success/state.js';
import { openingDay } from '../success/days.js';
export function skipCamp(s) {
  if (s.phase !== 'camp') return s;
  const next = structuredClone(s);
  next.camp = null; next.phase = 'season'; next.clock.day = openingDay(next.season);
  return next;
}
export const joinClub = (s, id) => skipCamp(join(s, id));
export const startSeason = (s) => skipCamp(startCamp(s));
