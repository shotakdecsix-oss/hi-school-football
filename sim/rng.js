import { hash4, hashStr } from '../engine/core/rng.js';
// 用途は追加するだけ。番号の再利用・変更は既存の生成結果を変える。
export const PURPOSE = { surname: 100, given: 101, ability: 102, strength: 103, weakness: 104,
  position: 105, body: 106, birth: 107, face: 108, personality: 109, potential: 110, match: 111, opponent: 112,
  school: 113, draw: 114, simpleMatch: 115, form: 116, growthRound: 117,
  recruitRoll:118, scoutBand:119, injury:120, camp:121, motivationTurn:122, discoverRecruit:123, playerBreakthrough:124, breakthroughGain:125, youthProfile:126, youthLegacy:127, careerGrow:128, careerStep:129,
  schoolTactic:144,traitCount:140,traitPick:141,traitEmerge:142,traitKind:143,
  alumniVisit:161,comboTraitRoll:145,comboTraitPick:146,opponentTraitGrade:147,talk:148,peek:149,prefRep:150,regionRep:151,interhighRep:152,careerUnivPro:153,arcGap:154,arcResolve:155,arcPick:156,arcStart:157,bigEvent:158,bigEventResult:159,bigEventGain:160 };
export function randomInt(seed, purpose, target, field, min, max) {
  return min + hash4(seed, purpose, hashStr(String(target)), field) % (max - min + 1);
}
