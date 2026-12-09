// B118 クラブ名簿の一本化: 高校・サクセス・Jリーグの3モードが同じ名簿（data/proClubs.js）を使うこと。旧名の古いセーブが続けられること。エンジンは回さない。
import assert from 'node:assert/strict';
import { PRO_DIVISIONS, LEGACY_DIVISIONS, divisionsOf, PRO_TABLE, proKit } from '../../data/proClubs.js';
import { J1, J2, J3, COMMUNITY, UNIVERSITIES } from '../../data/destinations.js';
import { CLUB_RENAMES, RETIRED_CLUBS, canonicalClub } from '../../data/clubNames.js';
import { clubKit } from '../../data/clubColors.js';
import { POOLS, createWorld, createLeague } from '../success/league.js';
import { newSuccess, advanceWeek, prepareMatch, advanceYear } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { serialize, deserialize } from '../success/save.js';
import { destinationOf } from '../careers.js';
import { divisionClubs, newPro, tableOf, advanceWeek as proWeek } from '../pro/state.js';
import { serialize as proSer, deserialize as proDes } from '../pro/save.js';
import { ENGINE_VERSION } from '../../engine/consts.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK クラブ名簿: ${name}`); passed++; }

await test('正本: 3モードの名簿（クラブ名・段）が proClubs.js と同じ', () => {
  assert.deepEqual(PRO_DIVISIONS.map((d) => d.length), [20, 20, 20]);
  assert.equal(new Set(PRO_DIVISIONS.flat()).size, 60);
  assert.deepEqual([J1, J2, J3], PRO_DIVISIONS); // 高校の進路先
  assert.deepEqual([POOLS[3], POOLS[2], POOLS[1]], PRO_DIVISIONS); // サクセスのリーグ
  assert.deepEqual(divisionsOf(PRO_TABLE), PRO_DIVISIONS);
  for (const seed of [1, 7, 99]) {
    const world = createWorld(seed);
    for (const level of [1, 2, 3]) {
      assert.deepEqual(world[level].map((c) => c.name), PRO_DIVISIONS[3 - level], `サクセス world ${level}`);
      assert.deepEqual(createLeague(seed, level).clubs.map((c) => c.name), PRO_DIVISIONS[3 - level]);
      assert.deepEqual(divisionClubs(seed, level).map((c) => c.name), PRO_DIVISIONS[3 - level], `Jリーグ ${level}`); // 同じ名前・同じ強さの出し方
      assert.deepEqual(divisionClubs(seed, level), world[level].map((c) => ({ ...c })));
    }
  }
});
await test('社会人・大学の一覧に、名簿（J1〜J3）と同名のクラブが無い・一覧の中でも重複しない', () => {
  const pro = new Set(PRO_DIVISIONS.flat());
  for (const [label, list] of [['社会人', COMMUNITY], ['大学', UNIVERSITIES]]) {
    assert.deepEqual(list.filter((n) => pro.has(n)), [], `${label}に名簿と同名`);
    assert.equal(new Set(list).size, list.length, `${label}の重複`);
  }
  assert.equal(COMMUNITY.length, 11); // 進路先の割合・添字を変えないため、差し替えは同じ位置で行う
});
await test('高校の進路先: 段ごとに、その段の名簿のクラブだけが出る（全クラブが出うる）', () => {
  const seen = { 1: new Set(), 2: new Set(), 3: new Set() };
  for (let i = 0; i < 4000; i++) {
    const lv = 1 + (i % 3), id = `x${i}`;
    const s = { meta: { seed: 1 + (i % 7) }, archive: { alumni: { [id]: { grad: { year: 2026, role: 'professionalFootball', nr: 5 }, log: [[2026 + (i % 5), lv, 0, 100, '']] } } } };
    const name = destinationOf(s, id, 2026 + (i % 5));
    assert.ok(PRO_DIVISIONS[3 - lv].includes(name), `${lv}: ${name}`);
    seen[lv].add(name);
  }
  for (const lv of [1, 2, 3]) assert.equal(seen[lv].size, 20);
});
await test('対応表と旧表: 旧表記は新名へ・消えた名前は名簿の外・旧表は固定で各20', () => {
  for (const [old, now] of Object.entries(CLUB_RENAMES)) assert.ok(LEGACY_DIVISIONS.flat().includes(old) && PRO_DIVISIONS.flat().includes(now) && !PRO_DIVISIONS.flat().includes(old), old);
  for (const n of RETIRED_CLUBS) assert.ok(LEGACY_DIVISIONS.flat().includes(n) && !PRO_DIVISIONS.flat().includes(n), n);
  assert.deepEqual([canonicalClub('大宮アルディージャ'), canonicalClub('レイラック滋賀'), canonicalClub('鹿島アントラーズ')], ['RB大宮アルディージャ', 'レイラック滋賀FC', '鹿島アントラーズ']);
  assert.deepEqual(LEGACY_DIVISIONS.map((d) => d.length), [20, 20, 20]); assert.equal(new Set(LEGACY_DIVISIONS.flat()).size, 60);
  // 旧と新の差は 入れ替え3＋表記2 だけ
  const gone = LEGACY_DIVISIONS.flat().filter((n) => !PRO_DIVISIONS.flat().includes(n)).sort(), came = PRO_DIVISIONS.flat().filter((n) => !LEGACY_DIVISIONS.flat().includes(n)).sort();
  assert.deepEqual(gone, [...RETIRED_CLUBS, ...Object.keys(CLUB_RENAMES)].sort());
  assert.deepEqual(came, ['FC大阪', '高知ユナイテッドSC', '藤枝MYFC', ...Object.values(CLUB_RENAMES)].sort());
  // 色は旧表記・新表記・消えた名前のどれでも引ける（全クラブ）
  for (const n of [...PRO_DIVISIONS.flat(), ...LEGACY_DIVISIONS.flat()]) assert.ok(clubKit(n) && proKit(n), `色が無い: ${n}`);
  assert.deepEqual(clubKit('大宮アルディージャ'), clubKit('RB大宮アルディージャ'));
});

// 新しい名簿のサクセスを、旧名簿のセーブに見えるように書き換える（FC大阪・高知・藤枝 → 沼津・いわて・YSCC。RB大宮・レイラック滋賀FC → 旧表記）
const OLD = { 'FC大阪': 'アスルクラロ沼津', '高知ユナイテッドSC': 'いわてグルージャ盛岡', '藤枝MYFC': 'Y.S.C.C.横浜', 'RB大宮アルディージャ': '大宮アルディージャ', 'レイラック滋賀FC': 'レイラック滋賀' };
const toOld = (s) => { let t = JSON.stringify(s); for (const [n, o] of Object.entries(OLD)) t = t.replaceAll(`"${n}"`, `"${o}"`); return JSON.parse(t); };
const week = (s) => { const p = prepareMatch(s); return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1],
  hero: { status: 'start', min: 90, stats: null, cues: [] }, replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }).state; };

await test('古いサクセスのセーブ（旧名・旧表記）: 読めて、1季進めて年度更新しても名簿は60クラブのまま・色も引ける', () => {
  for (const seed of [3, 11]) {
    let s = joinClub(newSuccess(seed), newSuccess(seed).offers[0].id);
    s = toOld(s);
    const names = (w) => [1, 2, 3].flatMap((l) => w[l].map((c) => c.name));
    assert.ok(RETIRED_CLUBS.every((n) => names(s.world).includes(n)) && names(s.world).includes('大宮アルディージャ'));
    assert.deepEqual(checkSuccess(s), []);
    s = deserialize(serialize(s));
    while (s.phase === 'season') s = week(s);
    const y = advanceYear(s);
    assert.deepEqual(checkSuccess(y), []);
    assert.equal(new Set(names(y.world)).size, 60);
    assert.ok(RETIRED_CLUBS.every((n) => names(y.world).includes(n)), '消えた名前もそのまま続く');
    for (const n of names(y.world)) assert.ok(clubKit(n), `色が無い: ${n}`);
    assert.deepEqual(deserialize(serialize(y)), y);
  }
});
await test('古いJリーグのセーブ（表なし・旧名のクラブ）: 旧表のまま読めて、進められる', () => {
  for (const [name, level] of [['いわてグルージャ盛岡', 1], ['アスルクラロ沼津', 1], ['大宮アルディージャ', 2], ['レイラック滋賀', 2]]) {
    const old = newPro(3, { clubName: '試験FC' });
    delete old.table;
    old.club = { ...old.club, name, level, picked: true };
    old.league = { ...old.league, level, clubs: LEGACY_DIVISIONS[3 - level].map((n) => ({ name: n, strength: 100, style: 'std' })) };
    const loaded = proDes(proSer(old));
    assert.deepEqual(tableOf(loaded, level).map((t) => t.name).sort(), [...LEGACY_DIVISIONS[3 - level]].sort(), name);
    assert.equal(proWeek(loaded, { round: 0, score: [0, 0], goals: [], players: {}, engine: 1 }).round, 1);
    assert.ok(proKit(name), name);
  }
});
console.log(`クラブ名簿: ${passed} 件通過`);
