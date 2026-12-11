// 乱数の作法は sim/rng.js と同じ（用途と対象から作る。状態を持たない）。
// 用途の番号は高校モードと重ならない 2000 番台。追加するだけで、再利用・変更しない。
import { randomInt } from '../rng.js';
import { NP } from '../national/rng.js';
export const P = {
  heroPos: 2001, heroName: 2002, heroPers: 2003, heroPosApt: 2004, heroBody: 2005, heroBirth: 2006, heroFace: 2007,
  clubStrength: 2010, clubStyle: 2011,
  scout: 2020, offerCount: 2021, offerClub: 2022,
  mateName: 2030, mateAb: NP.mateAb, mateBody: 2032, mateBirth: 2033, mateFace: 2034, matePers: 2035, matePosApt: 2036,
  request: 2040, matchRequest: 2041, fixture: 2050, score: 2051, tableTie: 2052,
  matchSeed: 2060, subTime: 2061,
  form: 2070, trainInjury: 2071, matchInjury: 2072,
  retire: 2080, mateGrow: 2081, worldNoise: 2082, mgrChange: 2083, mgrStyle: 2084, turnover: 2085, hireAge: 2086, hirePick: 2087,
  subSeed: 2090, subOpp: 2091,
  campBreak: 2100,
  xferScout: 2120, xferRoll: 2121, xferCount: 2122, xferClub: 2123,
  talkRoll: 2130, talkPick: 2131, talkMate: 2132,
  ntCall: 2140, ntGame: 2141, ntCup: 2142,
  cupDraw: 2110, cupPk: 2111, cupSeed: 2112,
  spark: 2150,
  ntName: NP.ntName,
  arcStart: 2170, // B79-A5a 続きものの始まり
};
export const rand = (seed, purpose, target, field, lo, hi) => randomInt(seed, purpose, target, field, lo, hi);
