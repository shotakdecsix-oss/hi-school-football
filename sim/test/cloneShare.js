// B284: 毎日・操作のたびの更新は、過去の試合の記録を丸ごと複製しない（共有する）。
// 共有する部分を深く凍らせて進め、書き換えがあれば例外になること・呼び出し元の状態が変わらないことを確かめる。
import assert from 'node:assert/strict';
import { newSeasonState, openState, stepDay, changeState, finishMatchState, nextSeasonState } from '../session.js';
import { dueMatch, resolveOtherMatches, processRetirement, simpleResult, prepareOfficial, eligibleFor } from '../competitions.js';
import { baseSetup, saveBaseSetup } from '../friendly.js';
import { MatchSession } from '../matchSession.js';
import { seasonEnded, pendingReports, acknowledgeReport } from '../seasonReview.js';
import { changeRestThreshold } from '../training.js';
import { changeFriendlyFrequency } from '../coach.js';
import { isPastMatch } from '../cold.js';
import { checkState } from '../check.js';

const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(freeze); Object.freeze(o); } };
function freezeShared(s) {
  for (const m of Object.values(s.matches)) { if (m.own) freeze(m.own); if (isPastMatch(s, m)) freeze(m); }
  s.archive.seasons.forEach(freeze);
  Object.values(s.archive.replays).forEach(freeze);
  for (const [k, v] of Object.entries(s.archive.records)) if (/^(season|reports):/.test(k)) freeze(v);
}
// 操作のあとも、渡した状態は変わらない
function unchanged(state, run) {
  const before = JSON.stringify(state), result = run(state);
  assert.equal(JSON.stringify(state), before, '呼び出し元の状態が変わった');
  return result;
}
const act = (s, action) => unchanged(s, x => changeState(x, action));
function playReal(s, fixture) {
  const setup = baseSetup(s, eligibleFor(s, fixture));
  const session = prepareOfficial(s, { ...setup, selection: setup.selection.filter(Boolean) }, fixture.id);
  const match = new MatchSession(session.input); match.advance(Infinity);
  const result = match.result(), next = unchanged(s, x => finishMatchState(x, session, result));
  assert.ok(next.matches[fixture.id].own);
  if (result.stats) assert.notEqual(next.matches[fixture.id].own.stats, result.stats, '試合の結果の実体を状態が持っている');
  return next;
}

let s = openState(newSeasonState(7, { pref: 'kanagawa', schoolKind: 'public', level: 'weak' }));
let real = 0, checked = 0, days = 0;
for (let year = 0; year < 2; year++) {
  let realThisYear = false;
  while (!seasonEnded(s)) {
    freezeShared(s);
    for (const r of pendingReports(s)) s = act(s, x => acknowledgeReport(x, r.id));
    const m = dueMatch(s);
    if (m) {
      if (!realThisYear && s.comps[m.comp].profile) { s = playReal(s, m); realThisYear = true; real++; continue; }
      s = structuredClone(s);
      const fixture = s.matches[m.id];
      fixture.res = simpleResult(s, fixture); resolveOtherMatches(s); processRetirement(s);
      continue;
    }
    if (days++ % 60 === 0) {
      checked++;
      s = act(s, x => changeRestThreshold(x, x.club.training.restThreshold === 60 ? 70 : 60));
      s = act(s, x => changeFriendlyFrequency(x, 'monthly'));
      s = act(s, x => saveBaseSetup(x, baseSetup(x)));
      const prev = s, result = unchanged(s, x => stepDay(x, { force: true }));
      s = result.state;
      for (const [id, match] of Object.entries(prev.matches)) if (match.own && s.matches[id]) assert.equal(s.matches[id].own, match.own, '試合の記録を複製している');
      continue;
    }
    s = stepDay(s, { force: true }).state;
  }
  for (const r of pendingReports(s)) s = act(s, x => acknowledgeReport(x, r.id));
  freezeShared(s);
  s = unchanged(s, nextSeasonState);
}
assert.equal(real, 2); assert.ok(checked > 6);
assert.deepEqual(checkState(s), []);
console.log('OK 毎日・操作の更新は過去の試合の記録を共有し、呼び出し元の状態も共有する部分も書き換えない');
