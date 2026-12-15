// B23 H-2: 殿堂の保存（hsf-hall）と、高校の卒業生・サクセスの引退選手の変換。
import assert from 'node:assert/strict';
import { AB, NAB } from '../../engine/abil.js';
import { tierBonus, TRAIT_TIERS } from '../../data/traitTiers.js';
import { newGame } from '../state.js';
import { ownPlayers, primaryPosition } from '../players.js';
import { createStore } from '../store.js';
import { newSuccess } from '../success/state.js';
import { createSuccessStore } from '../success/store.js';
import { heroAge } from '../success/week.js';
import { buildPool, poolPlayers } from '../national/pool.js';
import { newNational, unpack as unpackNational } from '../national/save.js';
import { createNationalStore } from '../national/store.js';
import { VERSION, HallVersionError, emptyHall, addPlayers, removePlayer, assertHall, pack, unpack } from '../hall/save.js';
import { createHallStore, DB_NAME } from '../hall/store.js';
import { exportHall, readHallFile } from '../hall/file.js';
import { hsIds, hsEntries, fromAlumnus, fromSuccess } from '../hall/convert.js';
import { fakeIdb } from './fakeIdb.js';

let passed = 0;
const test = async (name, fn) => { await fn(); console.log(`OK 殿堂: ${name}`); passed++; };
const full = (v) => Array(NAB).fill(v);

// 卒業生の記録を直接作る（年送りの抽選に頼らない）
const school = newGame(63, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' });
const ids = ownPlayers(school).map((p) => p.id);
school.archive.alumni ??= {};
for (const id of ids) school.archive.alumni[id] = { grad: { year: 2026, score: 100, rank: 'S', role: 'professionalFootball', nr: 20 },
  cur: { age: 31, lv: 3, nt: 0, score: 110, role: 'professionalFootball', year: 2039 }, log: [[2026, 2, 0, 100, 'pro'], [2030, 3, 1, 130, 'nt'], [2039, 3, 0, 110, '']] };
const [first, second, never] = ids, keeper = ownPlayers(school).find((p) => primaryPosition(p) === 'GK').id;
school.archive.alumni[first].peak = { year: 2030, age: 22, score: 130, ab: full(133) };
school.archive.alumni[second].end = 2039;
delete school.persons[second].play.no;
school.archive.alumni[never].log = [[2026, 2, 0, 100, 'pro']];
const frozenSchool = JSON.stringify(school);

const retired = () => { const s = newSuccess(8); s.phase = 'retired'; return s; };

await test('高校: 代表の年がある人だけ（引退者・GKも）。peak の有無の両方', () => {
  const list = hsIds(school);
  assert.ok(list.includes(second) && list.includes(keeper) && !list.includes(never));
  const a = fromAlumnus(school, first), b = fromAlumnus(school, second);
  assert.equal(a.id, `hs:${school.meta.seed}:${first}`);
  assert.deepEqual(a.play.ab, full(133));
  assert.deepEqual([a.record.at, a.record.age, a.record.year, a.record.from], ['peak', 22, 2026, 'hs']);
  assert.ok(a.record.school);
  assert.deepEqual(b.play.ab, school.persons[second].play.ab);
  assert.deepEqual([b.record.at, b.record.age, b.play.no], ['current', 31, 25]);
  assert.equal(a.play.mainPosition, primaryPosition(school.persons[first]));
  assert.throws(() => fromAlumnus(school, never), /代表/);
  assert.equal(JSON.stringify(school), frozenSchool);
});
await test('サクセス: 引退した主人公だけ。最高の月＋特性レベルの加点（上限200）', () => {
  const s = retired(), [trait] = Object.keys(TRAIT_TIERS), bonus = tierBonus(trait, 3);
  s.hero.traitLv = { [trait]: 3 };
  s.growth = [[1, 2, 18, 90, ...full(90)], [5, 8, 23, 130, ...full(199)], [9, 8, 33, 100, ...full(100)]];
  const frozen = JSON.stringify(s), e = fromSuccess(s);
  assert.equal(JSON.stringify(s), frozen);
  assert.deepEqual([e.id, e.record.at, e.record.age, e.record.school, e.record.year], ['sx:8', 'peak', 23, null, null]);
  const expected = full(199);
  for (const [name, n] of bonus) expected[AB[name]] = Math.min(200, Math.round(199 + n * 10));
  assert.ok(bonus.length > 0);
  assert.deepEqual(e.play.ab, expected);
  delete s.growth; delete s.hero.traitLv;
  s.hero.origin = { school: '試験高校', year: 2030 };
  const now = fromSuccess(s);
  assert.deepEqual(now.play.ab, s.hero.play.ab);
  assert.deepEqual([now.record.at, now.record.age, now.record.school, now.record.year], ['current', heroAge(s.hero, s.clock.day), '試験高校', 2030]);
  assert.throws(() => fromSuccess(newSuccess(8)), /引退/);
});
await test('写しは buildPool・newNational を通る（pool での id は sx: が前置きされる）', () => {
  const entries = [...hsEntries(school), fromSuccess(retired())];
  assert.ok(entries.length >= 23);
  const pool = buildPool('success', entries);
  assert.equal(pool.success[0].id, `sx:${entries[0].id}`); // hs: は sx:hs:…
  assert.equal(pool.success.at(-1).id, 'sx:8');            // sx: はそのまま
  assert.equal(pool.success[0].record.from, 'hs');
  assert.equal(poolPlayers(pool).length, entries.length);
  const s = newNational(1, { mode: 'success', successPlayers: entries });
  assert.deepEqual(unpackNational(s), s);
  assert.equal(newNational(1, { mode: 'both', successPlayers: [entries[0]] }).pool.success.length, 1);
});
await test('保存: 追加・上書き・削除・一覧の往復。ほかのモードのセーブは不変', async () => {
  const idb = fakeIdb();
  await createStore(idb).save(newGame(1), 'manual1');
  await createSuccessStore(idb).save(newSuccess(8), 'manual1');
  await createNationalStore(idb).save(newNational(5, { mode: 'history' }), 'manual1');
  const snapshot = () => JSON.stringify([...idb.dbs].filter(([name]) => name !== DB_NAME).map(([name, db]) => [name, [...db].map(([k, s]) => [k, [...s.rows]])]));
  const before = snapshot(), store = createHallStore(idb), entries = hsEntries(school, [first, second]);
  assert.deepEqual(await store.load(), emptyHall());
  await Promise.all([store.add([entries[0]]), store.add([entries[1]])]);
  assert.deepEqual(await createHallStore(idb).list(), entries);
  const changed = { ...entries[0], play: { ...entries[0].play, ab: full(50) } };
  await store.add([changed]);
  assert.deepEqual(await store.list(), [changed, entries[1]]);
  await store.remove(changed.id);
  assert.deepEqual(await store.list(), [entries[1]]);
  assert.equal(snapshot(), before);
  assert.equal(idb.dbs.get(DB_NAME).get('slots').rows.size, 1);
});
await test('版違い・壊れた中身は読まない・書き換えない・消さない', async () => {
  const idb = fakeIdb(), store = createHallStore(idb), [entry] = hsEntries(school, [first]);
  await store.add([entry]);
  const rows = idb.dbs.get(DB_NAME).get('slots').rows, row = [...rows.values()][0];
  row.data.version = VERSION + 1;
  const kept = JSON.stringify([...rows]);
  await assert.rejects(store.load(), HallVersionError);
  await assert.rejects(store.add([entry]), HallVersionError);
  await assert.rejects(store.remove(entry.id), HallVersionError);
  assert.equal(JSON.stringify([...rows]), kept);
  for (const mut of [(p) => { p.id = 'x'; }, (p) => { p.record.at = 'x'; }, (p) => { p.play.ab[0] = 201; }, (p) => { delete p.record; }]) {
    const hall = addPlayers(emptyHall(), [entry]); mut(hall.players[0]);
    assert.throws(() => assertHall(hall), /壊れています/);
  }
  assert.throws(() => unpack({ format: 'hsf-national' }), /殿堂のデータではありません/);
});
await test('ファイル: 書き出し→読み込みの往復・版違いと別のファイルは拒否', async () => {
  const hall = addPlayers(emptyHall(), hsEntries(school, [first, second]));
  assert.deepEqual(await readHallFile(await exportHall(hall)), hall);
  assert.deepEqual(await readHallFile(new Blob([JSON.stringify(hall)])), hall);
  await assert.rejects(readHallFile(new Blob([JSON.stringify({ ...hall, version: 2 })])), HallVersionError);
  await assert.rejects(readHallFile(new Blob(['x'])), /読めません/);
  assert.equal(removePlayer(hall, hall.players[0].id).players.length, 1);
  assert.deepEqual(pack(hall), hall);
});
console.log(`殿堂の試験 ${passed} 件 OK`);
