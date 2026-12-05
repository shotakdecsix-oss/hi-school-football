// 試験用: 入団・オフのあとのキャンプを、練習も抽選もせずに飛ばして開幕の状態にする（キャンプそのものは successCamp.js で試す）。
import { joinClub as join, startCamp, declineTransfers } from '../success/state.js';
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
// 移籍オファーが答え待ちなら、残留（断る）として進める。移籍そのものは successTransfer.js で試す
export const startSeason = (s) => skipCamp(startCamp(s.transferOffers?.length ? declineTransfers(s) : s));
