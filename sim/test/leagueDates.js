// B141: 県リーグの節は大会の日をよけ、公式戦との日付の差が LEAGUE_GAP 以上になる（大会どうしの連戦は対象外）
import assert from 'node:assert/strict';
import { createSeason, seasonCompetitions, dueMatch, simpleResult, resolveOtherMatches, processRetirement, isOwnMatch } from '../competitions.js';
import { PROFILES, KANAGAWA_REAL, FUKUOKA_REAL, leagueDays, LEAGUE_GAP, winterCupDays, qualifierDays, regionalCupDays } from '../seasonProfile.js';
import { prefInfo, REGIONAL_CUPS } from '../../data/prefs/index.js';
import { dayFromDate } from '../clock.js';
import { newGame } from '../state.js';
import { loadPref } from '../prefs.js';
import { seasonEnded } from '../seasonReview.js';
import { startNextSeason } from '../seasonTransition.js';
import { advanceDay } from '../advance.js';
import { readReports } from './reportHelpers.js';

// 全構成・20年度: 節の日が、自校が出るかもしれない大会の日すべてから離れている
for (const p of PROFILES) {
  const region = prefInfo(p.id.match(/^pref-(\w+)-v1$/)?.[1] ?? 'kanagawa').region;
  for (let y = 2026; y < 2046; y++) {
    const days = leagueDays(p, region, y);
    const fixed = [...p.cups.flatMap(c => c.dates.map(([m, d]) => dayFromDate(m < 4 ? y + 1 : y, m, d))),
      ...winterCupDays('interhighNational', y), ...winterCupDays('national', y), ...qualifierDays(region, y),
      ...(REGIONAL_CUPS[region] ? regionalCupDays(region, y) : [])];
    assert.equal(days.length, p.leagueDates.length);
    days.forEach((d, i) => assert.ok(fixed.every(f => Math.abs(f - d) >= LEAGUE_GAP) && (!i || d - days[i - 1] >= LEAGUE_GAP), `${p.id} ${y} 第${i + 1}節`));
  }
}

// 実際に進める: 2年度（FULL=1 なら3年度・複数の種と県）。自校の公式戦は簡易モデルで消化する
const interhighEnd = [];
const FULL = process.env.FULL === '1', YEARS = FULL ? 3 : 2;
for (const [pref, profile, seeds] of FULL ? [['kanagawa', KANAGAWA_REAL, [1, 7, 9]], ['fukuoka', FUKUOKA_REAL, [3, 5]]] : [['kanagawa', KANAGAWA_REAL, [7]]]) {
  await loadPref(pref);
  for (const seed of seeds) {
    let s = createSeason(newGame(seed, { pref, schoolKind: 'public', level: 'weak' }), profile);
    for (let year = 0; year < YEARS; year++) {
      while (!seasonEnded(s)) {
        const m = dueMatch(s);
        if (m) { m.res = simpleResult(s, m); resolveOtherMatches(s); processRetirement(s); continue; }
        const r = advanceDay(readReports(s), { force: true });
        assert.ok(r.advanced); s = r.state;
      }
      const comps = seasonCompetitions(s), league = comps.find(c => c.code === 'league');
      const own = Object.values(s.matches).filter(m => isOwnMatch(s, m) && comps.some(c => c.id === m.comp)).sort((a, b) => a.day - b.day);
      assert.equal(own.filter(m => m.comp === league.id).length, 18);
      own.forEach((m, i) => {
        const prev = own[i - 1];
        if (prev && (m.comp === league.id || prev.comp === league.id)) assert.ok(m.day - prev.day >= LEAGUE_GAP, `${pref} seed${seed} ${year + 1}年目 day${m.day}`);
      });
      if (year === 0) {
        const ih = comps.find(c => c.code === 'interhigh');
        interhighEnd.push(`${pref}#${seed}:${Math.max(...own.filter(m => m.comp === ih.id).map(m => m.day)) - dayFromDate(2026, 4, 1) + 1}日目`);
      }
      if (year < YEARS - 1) s = startNextSeason(readReports(s));
    }
  }
}
console.log('OK leagueDates（初年度の総体が終わる日: ' + interhighEnd.join(' ') + '）');
