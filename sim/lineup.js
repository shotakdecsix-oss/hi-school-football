// 試合の記録（EV.SUB・EV.SWAP）を順に当てて、いま誰がどの持ち場に立っているかを出す共通の入口。
// 交代: 持ち場 e[3] に控え e[4] が入る（e[5]=1 のとき）。入れ替え（E2）: 持ち場 e[3] と e[4] に立つ選手が入れ替わる（e[5]=1 のとき）。
// lineups[team][slot] は選手（または id）。変わったら true を返す。ほかの記録は何もしない。
import { EV } from '../engine/consts.js';

export function applyLineupEvent(lineups, e, input, pick = p => p) {
  if (e[5] !== 1) return false;
  const row = lineups[e[2]];
  if (e[1] === EV.SUB) { row[e[3]] = pick(input.teams[e[2]].bench[e[4]]); return true; }
  if (e[1] === EV.SWAP) { const x = row[e[3]]; row[e[3]] = row[e[4]]; row[e[4]] = x; return true; }
  return false;
}
export const isLineupEvent = e => (e[1] === EV.SUB || e[1] === EV.SWAP) && e[5] === 1;
