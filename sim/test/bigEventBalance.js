// 一大イベントの比較測定。固定部員・試合なしの簡易モデル。実際の年度更新や試合は再現しない。
import { newGame } from '../state.js';
import { ownPlayers } from '../players.js';
import { processTrainingDay } from '../training.js';
import { BIG, FIT, bigEventView, openBigEvents, recordBigEvent, respondToBigEvent } from '../bigEvent.js';
import { personalityOf } from '../personality.js';

function run(seed, enabled) {
  let s = newGame(seed, { pref: 'kanagawa', schoolKind: 'public', level: 'weak' });
  s.matches = {};
  const players = ownPlayers(s), ids = players.map(p => p.id);
  const ability = p => p.play.ab.reduce((a, b) => a + b, 0) / p.play.ab.length / 10;
  const before = new Map(players.map(p => [p.id, { ability: ability(p), traits: p.play.traits.length }]));
  BIG.enabled = enabled;
  for (let day = 0; day < 365 * 3; day++) {
    s.clock.day = day + 1;
    processTrainingDay(s, day);
    recordBigEvent(s);
    const notice = openBigEvents(s)[0];
    if (notice) {
      const view = bigEventView(s, notice), fit = FIT[personalityOf(view.player).type] || {};
      const choice = view.choices.reduce((a, b) => (fit[b.id] ?? 0) > (fit[a.id] ?? 0) ? b : a);
      s = respondToBigEvent(s, notice.id, choice.id).state;
    }
  }
  const rows = ids.map(id => s.persons[id]);
  return { abilityGrowth: rows.reduce((n, p) => n + ability(p) - before.get(p.id).ability, 0) / rows.length,
    traitGrowth: rows.reduce((n, p) => n + p.play.traits.length - before.get(p.id).traits, 0),
    events: s.inbox.filter(e => e.kind === 'bigEvent').length };
}
const results = [];
try { for (let seed = 1; seed <= 4; seed++) results.push({ seed, off: run(seed, false), on: run(seed, true) }); }
finally { BIG.enabled = true; }
console.log(JSON.stringify(results, null, 2));
