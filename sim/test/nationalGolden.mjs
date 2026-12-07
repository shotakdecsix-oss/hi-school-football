// B65 N-5: 切り出し前後で結果が1ビットも変わらないことの確認用。固定の入力から出る値を1つの文字列にする（sim/test/successNational.js が基準の値と比べる）。
import { ntCupIds, ntCupField, ntCupBracket } from '../success/ntCup.js';
import { ntGames, pickCall, callOdds, ntOpponents, ntStart, ntLine, nationGap, ntMin, ntStrength } from '../success/ntCall.js';
import { simpleScore, goalExpectation } from '../success/league.js';
import { NATIONS } from '../../data/nations.js';
export function goldenText() {
  const out = [];
  for (const id of ['wc', 'ac', 'u23ac', 'u20wc']) for (const season of [1, 4, 6]) for (let seed = 1; seed <= 12; seed++) {
    out.push(ntCupField(seed, season, id).map((n) => n.id).join(','));
    const full = ntCupBracket(seed, season, id, [], true);
    out.push(JSON.stringify(full));
    const res = full.games.slice(0, 4).map((g) => ({ score: g.score, pk: g.pk, min: 0, goals: 0, rating: null }));
    out.push(JSON.stringify(ntCupBracket(seed, season, id, res, false)));
  }
  for (const s of [0, 1, 2, 3]) out.push(JSON.stringify(ntCupIds(s)));
  for (const team of ['a', 'u23', 'u20']) for (const first of [true, false]) for (let seed = 1; seed <= 15; seed++)
    out.push(JSON.stringify(ntGames({ seed, season: 3, window: 7, team, first, overall: 100 + seed * 3, position: ['FW', 'CM', 'CB', 'GK'][seed % 4] })), JSON.stringify(ntOpponents({ seed, season: 2, window: 19, team })));
  for (const overall of [90, 104, 113, 122, 130, 150]) for (const age of [18, 20, 21, 23, 27]) for (const level of [1, 2, 3]) {
    const recent = { weeks: 8, ratingAvg: 6.4, share: 0.8, scored: 0.3 };
    out.push(JSON.stringify(callOdds({ age, level, overall, recent })));
    for (let seed = 1; seed <= 6; seed++) out.push(JSON.stringify(pickCall({ seed, season: 2, window: 7, age, level, overall, recent })));
  }
  for (let seed = 1; seed <= 10; seed++) for (let g = 0; g < 3; g++) {
    out.push(String(ntStart({ seed, season: 2, window: 7, game: g, team: 'a', first: false, overall: 125 })));
    out.push(JSON.stringify(ntLine({ seed, key: 'k', g, team: 'u20', first: g === 0, overall: 108, position: 'FW', score: [g, 1] })));
    out.push(JSON.stringify(simpleScore(seed, `x${g}`, 130 + g * 7, 128)), JSON.stringify(goalExpectation(130 + g, 128 + seed)));
  }
  for (const n of NATIONS) for (const t of ['a', 'u23', 'u20']) out.push(`${n.id}:${t}:${nationGap(n, t)}`);
  for (const t of ['a', 'u23', 'u20']) out.push(`${t}:${ntMin(t)}:${ntStrength(t)}`);
  return out.join('\n');
}
