"""実エンジンの比較測定台を既存の成長測定台から生成する。"""
from pathlib import Path

root = Path(__file__).resolve().parents[2]
src = (root / 'tools/growthbalance.mjs').read_text(encoding='utf-8')
src = src.replace("'../sim/", "'../").replace("'../engine/", "'../../engine/")
src = src.replace("import { writeFile } from 'node:fs/promises';", """import { writeFile } from 'node:fs/promises';
import { BIG, FIT, recordBigEvent, openBigEvents, bigEventView, respondToBigEvent } from '../bigEvent.js';
import { personalityOf } from '../personality.js';
""")
src = src.replace("const variant = arg('variant', 'base')", "BIG.enabled = arg('event', 'on') === 'on';\nconst variant = arg('variant', 'engine')")
src = src.replace("if (V.engine && s.comps[fixture.comp]?.code !== 'friendly') {", "if (V.engine) {\n    const friendly = s.comps[fixture.comp]?.code === 'friendly';")
src = src.replace('const setup = baseSetup(s, eligibleFor(s, fixture)), session = prepareOfficial(s, setup, fixture.id);',
                  'const setup = baseSetup(s, friendly ? undefined : eligibleFor(s, fixture)), session = friendly ? prepareFriendly(s, setup) : prepareOfficial(s, setup, fixture.id);')
src = src.replace('s = completeOfficial(s, session, res);', """if (friendly) {
      const f = s.matches[fixture.id], score = f.home === s.ownSchool ? res.score : res.score.slice().reverse();
      f.res = { h: score[0], a: score[1], pk: null, et: false };
      recordTrainingMatch(s, res, fixture.id); resolveOtherMatches(s); processRetirement(s);
    } else s = completeOfficial(s, session, res);""")
src = src.replace('recordYearEvents(st); recordGrowthHistoryDaily(st); recordClubTalk(st); recordClubArcs(st);',
                  'recordYearEvents(st); recordGrowthHistoryDaily(st); recordClubTalk(st); recordClubArcs(st); recordBigEvent(st);')
src = src.replace('s = after; return after;', """s = after;
  const notice = openBigEvents(s)[0];
  if (notice) {
    const view = bigEventView(s, notice), fit = FIT[personalityOf(view.player).type] || {};
    const choice = view.choices.reduce((a,b) => (fit[b.id] ?? 0) > (fit[a.id] ?? 0) ? b : a);
    s = respondToBigEvent(s, notice.id, choice.id).state;
  }
  return s;""")
src = src.replace('const startDay = s.clock.day, own = { n: 0 };', """const startDay = s.clock.day, own = { n: 0 };
  const startThird = new Map(ownPlayers(s).filter(p => p.grade === 3 && p.status === 'student').map(p => [p.id, roleScore(p)]));""")
src = src.replace('const wasYear = s.recruit.year;', """const third = ownPlayers(s).filter(p => p.grade === 3 && p.status === 'student');
  row.thirdAbility = third.length ? third.reduce((n,p) => n + roleScore(p), 0) / third.length / 10 : null;
  const tracked = third.filter(p => startThird.has(p.id));
  row.thirdGrowth = tracked.length ? tracked.reduce((n,p) => n + roleScore(p) - startThird.get(p.id), 0) / tracked.length / 10 : null;
  row.traitGains = ownPlayers(s).reduce((n,p) => n + (p.play.traitProgress?.history || []).filter(h => h.reason !== 'admission' && h.day >= startDay && h.day < s.clock.day).length, 0);
  row.eventGains = ownPlayers(s).reduce((n,p) => n + (p.play.traitProgress?.history || []).filter(h => h.reason === 'event' && h.day >= startDay && h.day < s.clock.day).length, 0);
  row.eventCount = s.inbox.filter(e => e.kind === 'bigEvent' && e.day >= startDay && e.day < s.clock.day).length;
  const wasYear = s.recruit.year;""")
src = src.replace('yearsOut.push(row);', "yearsOut.push(row); if (out) await writeFile(out, JSON.stringify({ complete: false, seed, event: BIG.enabled, yearsOut }));")
src = src.replace('const outObj = { traj,', 'const outObj = { complete: true, event: BIG.enabled, traj,')
src = src.replace('playOwn(m); own.n++; continue;', "playOwn(m); own.n++; if (own.n % 10 === 0) console.error(`seed=${seed} event=${BIG.enabled} year=${y} matches=${own.n}`); continue;")
assert all(s in src for s in ('recordBigEvent(st)', 'row.thirdAbility', 'row.thirdGrowth', 'row.traitGains',
    'recordTrainingMatch(s, res, fixture.id)', 'const friendly = s.comps[fixture.comp]', 'complete: false',
    "BIG.enabled = arg('event'", 'respondToBigEvent(s, notice.id, choice.id)'))
assert "if (V.engine && s.comps[fixture.comp]?.code !== 'friendly')" not in src
(root / 'sim/test/bigEventReal.generated.mjs').write_text(src, encoding='utf-8')
