// B100 段3: 3年生の引退後の継承（次期主将と、引退した先輩の特別な番号）。
// 保存は増やさない（引退時の記録 archive.retired は generation.js）。「決めること」が残っているかは、いまの状態から毎回決まる。
import {cloneState} from './cold.js';
import { ownPlayers, isActivePlayer, aceNumbers, numberHistory, nextShirtNumber } from './players.js';
import { bumpMorale, MOOD_ACE_ON, MOOD_ACE_OFF, captainScore } from './playerMood.js';
import { AB } from '../engine/abil.js';

const retired = p => p?.status === 'student' && p.life?.now?.role === 'retired-player';
// 主将が空席（または引退・卒業した人のまま）
export const captainNeeded = state => {
  const c = state.club.captain ?? null;
  return c === null || !isActivePlayer(state.persons[c]);
};
// 引退した先輩が持ったままの特別な番号（小さい順）
export const heldAceNumbers = state => {
  const ace = new Set(aceNumbers(state));
  return ownPlayers(state).filter(p => retired(p) && ace.has(p.play.no)).map(p => ({ no: p.play.no, from: p.id })).sort((a, b) => a.no - b.no);
};
// 継承の画面を出すか: 引退した先輩が部にいて（引退〜卒業の間）、主将が空席か、先輩が特別な番号を持ったまま
export function successionPending(state) {
  if (!ownPlayers(state).some(retired)) return false;
  return captainNeeded(state) || heldAceNumbers(state).length > 0;
}
// 主将の候補（現役の2年・1年）。リーダーシップ（統率）・やる気・人柄（協調）。主将の効果と同じ式（統率6割・人柄4割）の高い順（SHO 2026-12-11）
export function captainCandidates(state) {
  return ownPlayers(state).filter(p => isActivePlayer(p) && p.grade <= 2)
    .map(p => ({ id: p.id, grade: p.grade, ldr: Math.round((p.play?.ab?.[AB.LDR] ?? 0) / 10), morale: Math.round(p.play?.cond?.morale ?? 50), coop: Math.round(p.pers?.coop ?? 50), score: captainScore(p) }))
    .sort((a, b) => b.score - a.score || b.grade - a.grade || (a.id < b.id ? -1 : 1));
}
export function successionView(state) {
  return { captain: captainNeeded(state), candidates: captainCandidates(state), numbers: heldAceNumbers(state).map(x => ({ ...x, history: numberHistory(state, x.no) })) };
}
// 先輩の特別な番号を後輩に渡す（toId）か、空ける（toId = null。番号は特別なまま空き番号になる）。
// 先輩は空いている番号へ移る（引退時の番号は archive.retired に残る）。受け取った後輩 +5（それまで特別な番号を持っていたら、そちらは −5 で相殺）。先輩のやる気は変えない。
export function inheritAceNumber(state, no, toId = null) {
  const from = ownPlayers(state).find(p => retired(p) && p.play.no === no);
  if (!from || !aceNumbers(state).includes(no)) throw new Error('引退した先輩の特別な番号を指定してください');
  const to = toId === null ? null : ownPlayers(state).find(p => p.id === toId);
  if (toId !== null && !isActivePlayer(to)) throw new Error('現役の部員を指定してください');
  const next = cloneState(state), used = new Set(ownPlayers(next).map(p => p.play.no));
  used.add(no);
  next.persons[from.id].play.no = nextShirtNumber(used);
  if (to) {
    const r = next.persons[to.id], had = aceNumbers(next).includes(r.play.no);
    r.play.no = no;
    if (!had) bumpMorale(r, MOOD_ACE_ON);
    else bumpMorale(r, MOOD_ACE_OFF), bumpMorale(r, MOOD_ACE_ON);
  }
  return next;
}
