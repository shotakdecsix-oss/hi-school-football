// 一大イベント（兆し）: 題材の形・旧セーブ・決定性・上限・期限・日送りを止めない。起きる日は状態を進めて探す（特定の種に頼らない）。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BIG_EVENTS } from '../../data/bigEvents.js';
import { AB } from '../../engine/abil.js';
import { TRAITS } from '../../data/traits.js';
import { advanceDay, eventsToday } from '../advance.js';
import { BIG, FIT, ODDS, bigCandidates, bigEventView, bigOutcome, openBigEvents, recordBigEvent, respondToBigEvent } from '../bigEvent.js';
import { checkState } from '../check.js';
import { interruptMode } from '../interrupts.js';
import { PERSONALITY } from '../personality.js';
import { ownPlayers } from '../players.js';
import { deserialize, serialize, unpack } from '../save.js';
import { newGame } from '../state.js';
import { validTraitProgress } from '../traits.js';
import { abilityCeiling } from '../youthAbility.js';

assert.ok(BIG_EVENTS.length >= 30);
assert.equal(new Set(BIG_EVENTS.map(e => e.id)).size, BIG_EVENTS.length);
for (const e of BIG_EVENTS) {
  assert.ok(e.keys.every(k => Object.hasOwn(AB, k)), e.id);
  assert.ok(e.trait === null || TRAITS.some(t => t.id === e.trait), e.id);
  assert.ok(e.choices.length >= 2 && e.choices.length <= 3 && e.choices.every(c => c.length === 5 && c.every(Boolean)), e.id);
  assert.ok(!/賭|博打|ギャンブル|％|%/.test(JSON.stringify(e)), e.id);
}
assert.deepEqual(Object.keys(FIT).sort(), Object.keys(PERSONALITY).sort());

// 相性が良いほど結果が悪くならない（同じ目を使う）。
const rank = { wall: 0, good: 1, great: 2 };
for (let day = 0; day < 300; day++) {
  const r = [-1, 0, 1].map(fit => rank[bigOutcome(5, 'p1', 'awaken', day, fit)]);
  assert.ok(r[0] <= r[1] && r[1] <= r[2], `day ${day}`);
}
assert.ok(ODDS[1][0] + ODDS[1][1] > ODDS[-1][0] + ODDS[-1][1]);

// 実際の旧版の保存見本も移行し、日送りと保存し直しができる。
const oldSave = JSON.parse(readFileSync(new URL('../fixtures/v21.json', import.meta.url), 'utf8'));
assert.equal(oldSave.schemaVersion, 21);
const migrated = unpack(oldSave);
assert.deepEqual(checkState(migrated), []);
assert.deepEqual(deserialize(serialize(migrated)), migrated);
assert.deepEqual(checkState(advanceDay(migrated, { force: true }).state), []);

// 兆しの無い現行状態も読める。
const original = newGame(31);
assert.deepEqual(checkState(deserialize(serialize(original))), []);

let base = original;
for (let d = 0; d < 120 && !openBigEvents(base).length; d++) base = advanceDay(base, { force: true }).state;
assert.ok(openBigEvents(base).length, '兆しが届く');
const notice = openBigEvents(base)[0];
assert.equal(interruptMode(notice), 'home');
const only = structuredClone(base); only.inbox = only.inbox.filter(e => e.kind === 'bigEvent'); only.matches = {};
assert.equal(eventsToday(only), false, '日送りを止めない');
assert.deepEqual(checkState(base), []);
assert.ok(!/\{/.test(bigEventView(base, notice).omen));

// 同じ選択なら、読み直しても同じ結果。失敗は調子だけで、能力は下がらない。到達点は超えない。
for (const { id } of bigEventView(base, notice).choices) {
  const a = respondToBigEvent(base, notice.id, id), b = respondToBigEvent(deserialize(serialize(base)), notice.id, id);
  assert.deepEqual(a.result.gains, b.result.gains);
  assert.equal(a.result.outcome, b.result.outcome);
  if (a.result.outcome === 'great') assert.ok(a.result.trait, '大成功は特性を得る');
  if (a.result.outcome === 'good') assert.ok(a.result.gains.every(([, n]) => n <= 20), '成功の加算上限');
  if (a.result.outcome === 'great') assert.ok(a.result.gains.every(([, n]) => n <= 30), '大成功の加算上限');
  assert.deepEqual(checkState(a.state), []);
  assert.deepEqual(deserialize(serialize(a.state)), a.state);
  const before = base.persons[notice.params.player], after = a.state.persons[notice.params.player];
  after.play.ab.forEach((v, k) => assert.ok(v >= before.play.ab[k] && v <= abilityCeiling(before, k), `能力 ${k}`));
  assert.ok(validTraitProgress(after.play.traitProgress, after.play.traits, a.state.clock.day));
  assert.equal(after.play.cond.injury, before.play.cond.injury);
  assert.equal(openBigEvents(a.state).length, 0);
  assert.throws(() => respondToBigEvent(a.state, notice.id, id), /兆し/);
}
assert.throws(() => respondToBigEvent(base, notice.id, 'nothing'), /不正/);

// 大成功は特性付きで、成功より大きい加算になる（上限が近い能力は到達点で止まる）。
let greatResult;
for (let seed = 1; seed <= 200 && !greatResult; seed++) {
  const s = structuredClone(base); s.meta.seed = seed;
  const r = respondToBigEvent(s, notice.id, bigEventView(s, notice).choices[0].id);
  if (r.result.outcome === 'great') greatResult = r;
}
assert.ok(greatResult?.result.trait, '大成功では特性を得る');
assert.ok(greatResult.result.gains.every(([k, n]) => n <= 30 && (n >= 20 || n === abilityCeiling(base.persons[notice.params.player], k) - base.persons[notice.params.player].play.ab[k])));
const full = structuredClone(base);
full.persons[notice.params.player].play.traits = ['clutch', 'late_hero', 'long_feed', 'free_kick'];
assert.equal(openBigEvents(full).length, 0, '特性枠がなくなった予兆は罰なく応じられない');
full.inbox = full.inbox.filter(e => e.kind !== 'bigEvent');
assert.ok(!bigCandidates(full).find(c => c.theme.id === notice.params.theme)?.players.some(p => p.id === notice.params.player));

// 期限切れは何も起きない。
const late = structuredClone(base); late.clock.day = notice.params.expires;
recordBigEvent(late);
assert.equal(late.inbox.find(e => e.id === notice.id).done, true);
assert.deepEqual(late.persons[notice.params.player].play, base.persons[notice.params.player].play);

// 頻度と重なり: 2年ぶんの日を回して、間隔・同じ部員・同じ題材を確かめる。
const run = structuredClone(original);
run.matches = {};
for (let d = 0; d < 720; d++) { run.clock.day = d; recordBigEvent(run); }
const all = run.inbox.filter(e => e.kind === 'bigEvent');
assert.ok(all.length >= 16 && all.length <= 30, `2年で ${all.length} 回`);
all.forEach((e, i) => {
  if (i) assert.ok(e.day - all[i - 1].day >= BIG.minGap);
  for (const o of all.slice(0, i)) {
    if (o.params.player === e.params.player) assert.ok(e.day - o.day >= BIG.playerGap);
    if (o.params.theme === e.params.theme) assert.ok(e.day - o.day >= BIG.themeGap);
  }
});
// どの題材も、条件を満たす部員がいれば候補になる。
const open = structuredClone(original), squad = ownPlayers(open);
for (const p of squad) { p.play.cond.form = -2; p.play.body.h = 180; p.pot = 200; delete p.play.development; }
open.club.captain = squad[0].id;
for (const p of squad) open.inbox.push({ id: 'i' + p.id, day: 0, kind: 'injury', need: false, done: false, params: { id: p.id, kind: 'bruise', recovered: true } });
assert.equal(bigCandidates(open).length, BIG_EVENTS.length);
console.log('OK 一大イベント: 題材・旧セーブ・決定性・上限・期限・頻度');
