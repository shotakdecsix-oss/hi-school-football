// B69 段階2: 高校の卒業生の一覧と主人公への複製。高校の状態を直接作る（年送りの抽選に頼らない）。
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { ownPlayers, primaryPosition } from '../players.js';
import { checkState } from '../check.js';
import { listAlumni, newSuccessFromAlumnus } from '../success/alumni.js';
import { newSuccess, joinClub, advanceWeek, prepareMatch, advanceYear, setCampFocus, advanceCamp, prepareCampMatch } from '../success/state.js';
import { assertSuccess, checkSuccess } from '../success/check.js';
import { serialize, deserialize } from '../success/save.js';
import { createOffers } from '../success/offers.js';
import { heroAge } from '../success/week.js';
import { ntEligible } from '../national/call.js';
import { J1, J2, J3 } from '../../data/destinations.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { ROUNDS } from '../success/consts.js';

const base = newGame(63, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' });
const pool = ownPlayers(base).filter((p) => primaryPosition(p) !== 'GK').map((p) => p.id);
const keeper = ownPlayers(base).find((p) => primaryPosition(p) === 'GK').id;
const full = (v) => Array(32).fill(v);

// 卒業生を1人、直接作る
function add(s, id, { role = 'professionalFootball', year = 2026, log, gradAb, pro, end, curAge = 18, traits = [] } = {}) {
  const p = s.persons[id];
  p.status = 'graduate'; p.school = null; p.grade = null; p.life.now = { kind: 'graduate', org: null, role };
  p.life.log.push([year, 'graduation', { day: s.clock.day, school: s.ownSchool }]);
  s.schools[s.ownSchool].roster = s.schools[s.ownSchool].roster.filter((i) => i !== id);
  p.play.traits = traits;
  delete p.play.traitProgress;
  p.play.ab = full(120);
  p.play.development.ceiling = full(150);
  (s.archive.alumni ??= {})[id] = { grad: { year, score: 100, rank: 'S', role, nr: 20, ...(gradAb ? { ab: gradAb } : {}) }, cur: { age: curAge, lv: 1, nt: 0, score: 120, role, year },
    log: log ?? [[year, role === 'professionalFootball' ? 2 : 0, 0, 100, role === 'professionalFootball' ? 'pro' : '']], ...(pro ? { pro } : {}), ...(end ? { end } : {}) };
}
const route = (turn, after = []) => [[2026, 0, 0, 100, ''], [2030, turn, 0, 110, 'turnpro'], ...after];

const school = structuredClone(base), [high, highNoAb, highFresh, univ, comm, univNoPro, univOld, amateur, retired, retiredAb] = pool;
add(school, high, { gradAb: full(100), log: [[2026, 2, 0, 100, 'pro'], [2027, 2, 0, 105, '']], curAge: 19, traits: ['inspire', 'cut_in', 'one_touch', 'long_shot'] });
add(school, highNoAb, { log: [[2026, 1, 0, 100, 'pro'], [2027, 1, 0, 105, '']], curAge: 19, traits: ['cut_in'] });
add(school, highFresh, { traits: [] });
add(school, univ, { role: 'universityFootball', gradAb: full(80), log: route(2), pro: { year: 2030, age: 22, ab: full(105) }, curAge: 22, traits: ['cut_in', 'playmaker', 'one_touch', 'long_shot'] });
add(school, comm, { role: 'communityFootball', log: route(1), curAge: 22 });
add(school, univNoPro, { role: 'universityFootball', log: route(1, [[2031, 1, 0, 112, '']]), curAge: 23 });
add(school, univOld, { role: 'universityFootball', log: route(1, [[2031, 1, 0, 112, 'retire']]), end: 2031, curAge: 23 });
add(school, amateur, { role: 'universityFootball' });
add(school, retired, { log: [[2026, 1, 0, 100, 'pro'], [2040, 1, 0, 90, 'retire']], end: 2040, curAge: 32 });
add(school, retiredAb, { gradAb: full(99), log: [[2026, 3, 0, 100, 'pro'], [2040, 3, 0, 90, 'retire']], end: 2040, curAge: 32 });
add(school, keeper, { gradAb: full(110) });
school.schools[school.ownSchool].name = '試験高校';
const frozen = JSON.stringify(school);

// 1. 一覧: 未プロは出さない。引退（記録なし）と GK は理由つきで選べない
const rows = listAlumni(school), by = Object.fromEntries(rows.map((r) => [r.id, r]));
assert.deepEqual(new Set(rows.map((r) => r.id)), new Set([high, highNoAb, highFresh, univ, comm, univNoPro, univOld, retired, retiredAb, keeper]));
assert.ok(!by[amateur]);
for (const id of [retired, univOld]) assert.match(by[id].reason, /引退/);
assert.match(by[keeper].reason, /GK/);
const picks = { [high]: ['grad', 18, 100, 'high'], [highNoAb]: ['current', 19, 120, 'high'], [highFresh]: ['grad', 18, 120, 'high'], [univ]: ['pro', 22, 105, 'univ'],
  [comm]: ['pro', 22, 120, 'community'], [univNoPro]: ['current', 23, 120, 'univ'], [retiredAb]: ['grad', 18, 99, 'high'] };
for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].year > rows[i].year || rows[i - 1].year === rows[i].year && rows[i - 1].score >= rows[i].score);

// 2. 複製と開始時点
for (const [id, [start, age, ab, from]] of Object.entries(picks)) {
  const s = assertSuccess(newSuccessFromAlumnus(7, school, id)), h = s.hero, p = school.persons[id];
  assert.deepEqual([by[id].start, by[id].age, h.origin.start, h.origin.from, heroAge(h, 0)], [start, age, start, from, age], id);
  assert.deepEqual(h.play.ab, full(ab));
  assert.deepEqual([h.id, h.name, h.pot, h.growth, h.play.mainPosition], ['hero', p.name, p.pot, p.growth, primaryPosition(p)]);
  // 背番号は25。実名の選手が25番をつけるクラブでは、主人公が空いた番号に移る
  assert.ok(!(s.club?.players ?? []).some((q) => q.play.no === h.play.no), id);
  if (!(s.club?.players ?? []).some((q) => q.play.no === 25)) assert.equal(h.play.no, 25, id);
  assert.deepEqual([h.face, h.pers, h.play.pos, h.play.body], [p.face, p.pers, p.play.pos, p.play.body]);
  assert.ok(h.play.development.ceiling.every((v, i) => v === Math.max(150, ab)));
  assert.equal(h.origin.school, '試験高校'); assert.equal(h.origin.year, 2026);
  // 記録の入団先がオファーに1件
  const level = by[id].level, names = { 1: J3, 2: J2, 3: J1 };
  assert.ok(names[level].includes(h.origin.club));
  assert.equal(s.offers.filter((o) => o.club === h.origin.club && o.level === level).length, 1, id);
  assert.ok(s.offers.length >= 2 && s.offers.length <= 3 && new Set(s.offers.map((o) => o.club)).size === s.offers.length);
  assert.deepEqual(deserialize(serialize(s)), s);
}
// 特性: 場面メニューにあるものを覚えた順に最大2つ（0〜4個）
assert.deepEqual(newSuccessFromAlumnus(7, school, high).hero.play.traits, ['cut_in', 'one_touch']);
assert.deepEqual(newSuccessFromAlumnus(7, school, univ).hero.play.traits, ['cut_in', 'one_touch']);
assert.deepEqual(newSuccessFromAlumnus(7, school, highNoAb).hero.play.traits, ['cut_in']);
assert.deepEqual(newSuccessFromAlumnus(7, school, highFresh).hero.play.traits, []);
for (const id of [retired, univOld, keeper, amateur, 'p404']) assert.throws(() => newSuccessFromAlumnus(7, school, id));
assert.equal(JSON.stringify(school), frozen, '高校の状態は変わらない');
assert.deepEqual(checkState(school), []);

// 2b. 進路先のクラブで自動的に入団済み（オファー画面なし）。開始は grad・pro・current のどれでも同じ
for (const id of [high, univ, highNoAb]) {
  const s = assertSuccess(newSuccessFromAlumnus(7, school, id)), o = s.hero.origin;
  assert.equal(s.phase, 'camp'); assert.deepEqual(checkSuccess(s), []);
  assert.deepEqual([s.club.name, s.club.level, s.league.level, s.hero.contract !== null], [o.club, by[id].level, by[id].level, true], id);
  assert.ok(s.league.clubs.some((c) => c.name === o.club) && s.manager.style && s.hero.eval > 0);
  assert.deepEqual([o.start, by[id].start], [picks[id][0], picks[id][0]]);
}
assert.deepEqual(new Set([high, univ, highNoAb].map((id) => newSuccessFromAlumnus(7, school, id).hero.origin.start)), new Set(['grad', 'pro', 'current']));
// 進路先がリーグに無いとき（段階が範囲外）は、別のクラブにせず理由つきで止める
{
  const bad = structuredClone(school); bad.archive.alumni[high].log[0][1] = 4;
  assert.throws(() => newSuccessFromAlumnus(7, bad, high), /リーグにありません/);
  const odd = structuredClone(school); odd.archive.alumni[high].log[0][1] = 0;
  assert.throws(() => newSuccessFromAlumnus(7, odd, high));
}

// 3. オファー: 件数は変わらず、記録の入団先は同じ段階の1件（無ければ一番下）と差し替わる
{
  const hero = newSuccessFromAlumnus(7, school, high).hero;
  for (let seed = 0; seed < 100; seed++) for (const level of [1, 2, 3]) {
    const plain = createOffers(seed, hero), club = [J3, J2, J1][level - 1].find((n) => !plain.some((o) => o.club === n));
    const got = createOffers(seed, hero, { record: { club, level } });
    assert.equal(got.length, plain.length);
    const gone = plain.filter((o) => !got.some((g) => g.club === o.club));
    assert.equal(gone.length, 1);
    assert.equal(gone[0].level, plain.some((o) => o.level === level) ? level : plain.at(-1).level);
    // すでに含まれるときは変えない
    assert.deepEqual(createOffers(seed, hero, { record: { club: plain[0].club, level: plain[0].level } }), plain);
  }
}
// 4. 出身の記録は無くてもよい。あれば形を検査
{
  assert.equal(newSuccess(7).hero.origin, undefined);
  const s = newSuccessFromAlumnus(7, school, high);
  for (const bad of [null, {}, { ...s.hero.origin, from: 'x' }, { ...s.hero.origin, level: 4 }, { ...s.hero.origin, start: null }, { ...s.hero.origin, year: '2026' }])
    assert.ok(checkSuccess({ ...s, hero: { ...s.hero, origin: bad } }).includes('出身の記録が不正です'), JSON.stringify(bad));
}
// 5. 入団 → キャンプ → 1週。22歳開始は年度をまたいでも年齢どおり（代表は U-23 から）
function throughCamp(s) { // キャンプ3週。最終週の練習試合は仮の結果（エンジンなし）
  s = setCampFocus(s, 'tech');
  while (s.phase === 'camp') {
    const p = prepareCampMatch(s);
    s = advanceCamp(s, p && { season: p.season, round: 0, score: [1, 0], hero: { status: 'start', min: 90, stats: null, cues: [] },
      judge: { match: { id: p.request.match, met: false }, season: { id: p.request.season, met: false }, fruits: [], rating: 6 },
      replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }).state;
  }
  return s;
}
function quick(s) {
  const p = prepareMatch(s);
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [1, 0], hero: { status: p.status, min: 0, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }).state;
}
for (const id of [high, univ]) {
  const first = newSuccessFromAlumnus(11, school, id), origin = structuredClone(first.hero.origin), age = picks[id][1];
  assert.equal(first.phase, 'camp');
  assert.throws(() => joinClub(first, first.offers[0].id), /すでに決まっています/);
  let s = assertSuccess(throughCamp(assertSuccess(first)));
  assert.equal(s.club.name, origin.club);
  s = assertSuccess(quick(s));
  if (id !== univ) continue;
  assert.deepEqual(ntEligible({ age: heroAge(s.hero, s.clock.day), level: 3, overall: 200 }), ntEligible({ age: 22, level: 3, overall: 200 }));
  assert.ok(ntEligible({ age: 22, level: 3, overall: 200 }).includes('u23') && !ntEligible({ age: 22, level: 3, overall: 200 }).includes('u20'), '22歳は U-23 から');
  while (s.phase === 'season') s = quick(s);
  assert.equal(s.round, ROUNDS);
  const endAge = heroAge(s.hero, s.clock.day);
  s = assertSuccess(advanceYear(s));
  assert.ok(endAge === age || endAge === age + 1);
  assert.equal(s.history[0].age, endAge);
  assert.equal(s.report.age, age + 1);
  assert.deepEqual(s.hero.origin, origin);
}
console.log('OK successAlumni: 卒業生の一覧と主人公への複製（B69 段階2）');
