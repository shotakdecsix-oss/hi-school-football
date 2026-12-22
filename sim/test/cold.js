import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { createSeason, dueMatch, resolveOtherMatches, processRetirement, simpleResult } from '../competitions.js';
import { KANAGAWA_REAL } from '../seasonProfile.js';
import { advanceDay } from '../advance.js';
import { seasonEnded, acknowledgeReport, pendingReports } from '../seasonReview.js';
import { startNextSeason } from '../seasonTransition.js';
import { syncCoach } from '../coach.js';
import { checkState } from '../check.js';
import { splitState, joinState, cloneState, isPastMatch } from '../cold.js';
import { pack, unpack } from '../save.js';
import { foldChanges } from '../foldReports.js';

// 熱い側・冷たい側の分割、共有つきの複製、年度更新の畳み込み。
const play = (s, stopAt = () => false) => {
  while (!seasonEnded(s) && !stopAt(s)) {
    for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id);
    const m = dueMatch(s);
    if (m) { m.res = simpleResult(s, m); resolveOtherMatches(s); processRetirement(s); continue; }
    s = advanceDay(s).state;
  }
  for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id);
  return s;
};
const cold = s => JSON.stringify(splitState(s, true).archive);
let s = syncCoach(createSeason(newGame(7, { pref: 'kanagawa', schoolKind: 'public', level: 'weak' }), KANAGAWA_REAL));
s = play(s, x => x.clock.day >= 60);
{ // 分割→結合で元に戻る・複製は構造的に同じ
  assert.deepEqual(joinState(splitState(s)), s);
  assert.deepEqual(cloneState(s), s);
  assert.deepEqual(unpack(pack(s)), s);
}
{ // 冷たい側は1シーズンの間は変わらない（毎日の保存で書き直さなくてよい）
  const before = cold(s), rev = s.meta.archiveRev ?? 0;
  s = play(s);
  assert.equal(cold(s), before, '冷たい側が同じ年度の途中で変わった');
  assert.equal(s.meta.archiveRev ?? 0, rev);
}
{ // 共有: 複製のあとで元を深く凍らせても、熱い側の更新は通り、終わった年度の試合は同じ実体
  s = startNextSeason(s); assert.equal(s.meta.archiveRev, 1, '年度更新で冷たい側の版が上がる');
  const past = Object.values(s.matches).filter(m => isPastMatch(s, m));
  assert.ok(past.length > 0);
  const copy = cloneState(s);
  for (const m of past) assert.equal(copy.matches[m.id], s.matches[m.id]);
  assert.notEqual(copy.persons, s.persons);
  const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } };
  past.forEach(freeze); s.archive.seasons.forEach(freeze); for (const [k, v] of Object.entries(s.archive.records)) if (/^(season|reports):/.test(k)) freeze(v);
  s = play(s, x => x.clock.day >= 400); // 凍らせた共有部分を書き換えると strict モードの例外になる
  assert.deepEqual(checkState(s), []);
}
{ // 畳み込み: 2回目の年度更新で、1年より古い週報・月報が年の集計へ移る。検査・保存・復元は通る
  s = play(s);
  const grown = s.inbox.filter(e => e.kind === 'growth' || e.kind === 'monthly').length, before = pack(s);
  s = startNextSeason(s);
  const kept = s.inbox.filter(e => e.kind === 'growth' || e.kind === 'monthly').length;
  assert.ok(kept < grown, `報告が減らない ${grown}→${kept}`);
  const rec = s.archive.records['reports:2026'];
  assert.ok(rec && rec.growth.n > 0 && rec.monthly.n > 0 && Array.isArray(rec.growth.changes));
  assert.deepEqual(checkState(s), []);
  assert.deepEqual(unpack(pack(s)), s);
  assert.ok(JSON.stringify(pack(s)).length < JSON.stringify(before).length, '年度更新のあとに保存が大きくなった');
}
{ // 差の畳み込み
  assert.deepEqual(foldChanges([['p1', 3, 50, 52], ['p1', 3, 52, 55], ['p2', 1, 40, 41]]), [['p1', 3, 50, 55], ['p2', 1, 40, 41]]);
}
console.log('OK 冷たい側は年度更新まで変わらない・共有つきの複製・古い報告の畳み込み');
await import('./cloneShare.js');
