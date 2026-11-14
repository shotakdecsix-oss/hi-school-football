import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { newGame } from '../state.js';
import { calendar, isLeapYear } from '../clock.js';
import { advanceDay, nextEventDay } from '../advance.js';
import { checkState } from '../check.js';
import { pack, unpack, serialize, deserialize, exportSave, readSaveFile } from '../save.js';
import { migrate } from '../migrate.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK ${name}`); passed++; }
await test('400日の決定性・元の状態を変更しない', () => {
  const initial = newGame(123);
  const run = () => { let s = initial; for (let i = 0; i < 400; i++) s = advanceDay(s).state; return s; };
  assert.deepEqual(run(), run()); assert.equal(initial.clock.day, 0);
  assert.equal(run().clock.day, 400); assert.deepEqual(checkState(run()), []);
});
await test('365日で翌年度・実際の曜日とうるう年（Dateはテストの照合だけ）', () => {
  assert.deepEqual(calendar(0), { year: 2026, month: 4, date: 1, weekday: 3, season: 2026 });
  assert.deepEqual(calendar(365), { year: 2027, month: 4, date: 1, weekday: 4, season: 2027 });
  const origin = Date.UTC(2026, 3, 1);
  for (let day = 0; day < 36525; day += 7) {
    const d = new Date(origin + day * 86400000), actual = calendar(day);
    assert.equal(actual.year, d.getUTCFullYear()); assert.equal(actual.month, d.getUTCMonth() + 1);
    assert.equal(actual.date, d.getUTCDate()); assert.equal(actual.weekday, d.getUTCDay());
  }
  assert.equal(isLeapYear(2100), false); assert.equal(isLeapYear(2000), true);
  const leapDay = (Date.UTC(2028, 1, 29) - origin) / 86400000;
  assert.equal(calendar(leapDay).date, 29); assert.equal(calendar(leapDay + 1).month, 3);
  assert.throws(() => calendar(-1)); assert.throws(() => calendar(NaN));
});
await test('要対応・イベント停止と毎日/7日/月次処理', () => {
  const s = newGame(1);
  s.inbox.push({ id: 'e1', day: 0, kind: 'test', params: {}, need: true, done: false });
  assert.equal(advanceDay(s).advanced, false); assert.equal(advanceDay(s, { force: true }).advanced, true);
  s.inbox[0].done = true; s.inbox.push({ id: 'e2', day: 2, need: false, done: false });
  assert.equal(nextEventDay(s), 2);
  assert.equal(advanceDay(advanceDay(s).state).stop, true);
  let daily = 0, weekly = 0, monthly = 0, state = newGame(2);
  for (let i = 0; i < 35; i++) state = advanceDay(state, { hooks: {
    daily: () => daily++, weekly: () => weekly++, monthly: () => monthly++
  } }).state;
  assert.deepEqual([daily, weekly, monthly], [35, 5, 1]);
  assert.equal(nextEventDay(state), null);
});
await test('保存形式と復元、JSONとgzipファイル読み込み', async () => {
  let state = newGame(500);
  for (let i = 0; i < 400; i++) state = advanceDay(state).state;
  assert.deepEqual(deserialize(serialize(state)), state);
  const data = pack(state); assert.equal(data.world.meta, undefined); assert.equal(data.world.archive, undefined);
  data.world.clock.day = 0; assert.equal(state.clock.day, 400);
  const zip = await exportSave(state);
  assert.deepEqual(unpack(await readSaveFile(zip)), state);
  assert.deepEqual(unpack(await readSaveFile(new Blob([serialize(state)]))), state);
  await assert.rejects(readSaveFile(new Blob(['not json'])));
});
await test('実際のv1サンプルを復元し、テスト用v2へ移行（公開版はv1のまま）', async () => {
  const fixture = JSON.parse(await readFile(new URL('../fixtures/v1.json', import.meta.url), 'utf8'));
  const before = unpack(fixture);
  const upgraded = migrate(before, 2, { 1: s => { s.meta.schemaVersion = 2; return s; } });
  assert.equal(upgraded.meta.schemaVersion, 2); assert.equal(before.meta.schemaVersion, 1);
  assert.throws(() => migrate(before, 2));
  assert.throws(() => migrate(before, 2, { 1: s => s }));
});
await test('未来版・壊れた形式・参照・日付を拒否', () => {
  const future = pack(newGame(3)); future.schemaVersion = future.meta.schemaVersion = 99;
  assert.throws(() => unpack(future), /新しい版/);
  assert.throws(() => unpack({}), /セーブではありません/);
  const bad = newGame(3); bad.ownSchool = 's404';
  assert.ok(checkState(bad).some(x => x.includes('自校')));
  bad.ownSchool = null; bad.club.lineup.subs = ['p404'];
  assert.ok(checkState(bad).some(x => x.includes('出場選手')));
  bad.clock.day = 1.5; assert.throws(() => unpack(pack(bad)));
  assert.throws(() => newGame(-1));
});
console.log(`PASS ${passed} groups`);
