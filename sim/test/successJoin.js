// 試験用: 入団・オフのあとのキャンプを、練習も抽選もせずに飛ばして開幕の状態にする（キャンプそのものは successCamp.js で試す）。
import { joinClub as join, startCamp } from '../success/state.js';
import { openingDay } from '../success/days.js';
import { ROLES } from '../success/consts.js';
export function skipCamp(s) {
  if (s.phase !== 'camp') return s;
  const next = structuredClone(s);
  next.camp = null; next.phase = 'season'; next.clock.day = openingDay(next.season);
  return next;
}
// 評価は立場の初期値のまま（スタイルの相性の加減は successCamp.js で試す）
export const joinClub = (s, id) => { const t = skipCamp(join(s, id)); t.hero.eval = ROLES[t.club.role].eval; return t; };
export const startSeason = (s) => skipCamp(startCamp(s));
