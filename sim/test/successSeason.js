// サクセス段階2 Y1: 年度更新（sim/success/season.js）・暦・版5の状態の試験。エンジンは回さない（1週は試合の中身が仮の値）。
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek, prepareMatch, advanceYear, beginOffers, seasonStartDay, openingDay } from '../success/state.js';
import { joinClub, startSeason } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { serialize, deserialize } from '../success/save.js';
import { retireChance } from '../success/season.js';
import { overall } from '../success/player.js';
import { squadStrength } from '../success/club.js';
import { squad } from '../success/fixture.js';
import { heroAge } from '../success/week.js';
import { standings } from '../success/league.js';
import { THRESH, CLUBS, ROUNDS, DAYS_PER_YEAR, CAMP_DAYS, PROMOTION, RETIRE } from '../success/consts.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { seedWhere } from './seedSearch.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK successSeason: ${name}`); passed++; }

// 主人公が先発で90分出た体の1週（エンジンなし）
function week(s, min = 90) {
  const p = prepareMatch(s);
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1],
    hero: { status: 'start', min, stats: null, cues: [] }, replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }).state;
}
const joined = (seed, pick = (o) => o[0]) => { const s = newSuccess(seed); return joinClub(s, pick(s.offers).id); };
const finish = (s, min) => { while (s.phase === 'season') s = week(s, min); return s; };
const seasonEnd = (seed, pick, min) => finish(joined(seed, pick), min);
const ok = (s) => assert.deepEqual(checkSuccess(s), []);
const withAge = (s, age) => { const t = structuredClone(s); t.hero.born = openingDay(t.season + 1) - Math.floor(age * 365.25) - 100; return t; };

await test('暦: 1年364日・開幕はキャンプ21日のあと・節ごとに7日・オフは次の季の始め', () => {
  assert.deepEqual([DAYS_PER_YEAR, CAMP_DAYS, seasonStartDay(1), openingDay(1), seasonStartDay(3)], [364, 21, 0, 21, 728]);
  let s = newSuccess(5);
  assert.equal(s.clock.day, 0);
  s = joinClub(s, s.offers[0].id);
  assert.deepEqual([s.phase, s.clock.day, s.round], ['season', 21, 0]);
  s = week(s);
  assert.equal(s.clock.day, 28);
  s = finish(s);
  assert.deepEqual([s.phase, s.clock.day], ['seasonEnd', 21 + 266]);
  ok(s);
  const y = advanceYear(s);
  assert.deepEqual([y.phase, y.season, y.round, y.clock.day], ['offseason', 2, 0, 364]);
  ok(y);
  const t = startSeason(y);
  assert.deepEqual([t.phase, t.clock.day, t.report], ['season', 364 + 21, null]);
  ok(t);
  assert.equal(heroAge(t.hero, t.clock.day), 19);
});
await test('年度更新: 決定的・元の状態を変えない・検査を通る・保存して戻しても同じ・シーズンの外では呼べない', () => {
  const s = seasonEnd(7), frozen = structuredClone(s);
  const a = advanceYear(s), b = advanceYear(s);
  assert.deepEqual(a, b);
  assert.deepEqual(s, frozen);
  ok(a);
  assert.deepEqual(deserialize(serialize(a)), a);
  assert.deepEqual(a.history.map((h) => h.season), [1]);
  assert.deepEqual([a.matches.length, a.subMatches.length, a.hero.absent, a.hero.focus, a.plan], [0, 0, 0, null, null]);
  assert.ok(a.lastMatch && a.lastMatch.season === 1 && a.lastMatch.round === ROUNDS - 1);
  assert.ok(a.hero.play.ab.every((v) => v >= 10) && a.club.players.length === 24);
  assert.throws(() => advanceYear(a), /年度更新できる状態/);
  assert.throws(() => advanceYear(joined(7)), /年度更新できる状態/);
  assert.notDeepEqual(advanceYear({ ...s, seed: s.seed + 1 }).world, a.world); // 種が違えば他クラブの動きも違う
});
await test('昇降格: J1↔J2 が3枠・J2↔J3 が2枠・各リーグ20のまま・クラブ名は重ならない・主人公のクラブと一緒に動く', () => {
  assert.deepEqual(PROMOTION.map((p) => p.count), [3, 2]);
  for (const seed of [11, 12, 13]) {
    const s = seasonEnd(seed), y = advanceYear(s), moves = y.report.moves;
    const n = (from, to) => moves.filter((m) => m[1] === from && m[2] === to).length;
    assert.deepEqual([n(3, 2), n(2, 3), n(2, 1), n(1, 2)], [3, 3, 2, 2]);
    assert.equal(moves.length, 10);
    for (const l of [1, 2, 3]) assert.equal(y.world[l].length, CLUBS);
    assert.equal(new Set([1, 2, 3].flatMap((l) => y.world[l].map((c) => c.name))).size, 60);
    for (const [name, , to] of moves) assert.ok(y.world[to].some((c) => c.name === name));
    assert.equal(y.league.level, y.club.level);
    assert.deepEqual(y.league.clubs.map((c) => c.name), y.world[y.club.level].map((c) => c.name));
    ok(y);
  }
  // 主人公のクラブが全勝・全敗のとき、順位どおりに動く（J2 のクラブを探す）
  const seed = seedWhere(1, (x) => newSuccess(x).offers.some((o) => o.level === 2), { max: 400, label: 'J2 のオファー' });
  const pick = (o) => o.find((x) => x.level === 2);
  for (const win of [true, false]) {
    const s = seasonEnd(seed, pick), own = s.league.clubs.findIndex((c) => c.name === s.club.name);
    s.league.results = s.league.schedule.map((r) => r.map(([h, a]) => (h === own ? (win ? [3, 0] : [0, 3]) : a === own ? (win ? [0, 3] : [3, 0]) : [1, 1])));
    assert.equal(standings(s.league, s.seed)[win ? 0 : 19].name, s.club.name);
    const y = advanceYear(s);
    assert.deepEqual([y.report.level.from, y.report.level.to, y.club.level, y.league.level], [2, win ? 3 : 1, win ? 3 : 1, win ? 3 : 1]);
    assert.ok(y.world[y.club.level].some((c) => c.name === y.club.name));
    assert.deepEqual(y.report.moves.find((m) => m[0] === y.club.name).slice(1), [2, win ? 3 : 1]);
    ok(y);
  }
});
await test('引退の確率: 33歳から RETIRE.perYear（%）ずつ・38歳で必ず・段階の目安を下回る分と離脱60日以上で上がる・上限90%', () => {
  const l = 1, hi = THRESH[l] + 20;
  const y = RETIRE.perYear, at35 = y * 3; // 定数を調整しても通る（Y5 の調整で 12 → 9）
  assert.deepEqual([32, 33, 34, 35, 36, 37, 38, 40].map((a) => retireChance(a, hi, l)), [0, y, 2 * y, 3 * y, 4 * y, 5 * y, 100, 100]);
  assert.equal(retireChance(35, THRESH[l] - 5, l), at35 + 20);
  assert.equal(retireChance(35, THRESH[l] - 50, l), at35 + 30);
  assert.equal(retireChance(35, hi, l, 59), at35);
  assert.equal(retireChance(35, hi, l, 60), at35 + 10);
  assert.equal(retireChance(37, THRESH[l] - 50, l, 90), Math.min(RETIRE.cap, y * 5 + 30 + 10)); // 上限 RETIRE.cap。perYear=9 では 37歳の最大が 85 で、上限 90 には届かない（38歳は必ず引退）
  assert.equal(retireChance(25, THRESH[l] - 50, l, 90), 0);
});
await test('引退: 38歳は必ず引退・若いうちは引退しない・引退後はキャリア総括の状態（続きは進められない）・実際の確率が式に合う', () => {
  const s = seasonEnd(21), old = withAge(s, 38.5), young = advanceYear(s);
  assert.equal(young.phase, 'offseason');
  const r = advanceYear(old);
  assert.deepEqual([r.phase, r.report.retired, r.report.chance, r.history.length, r.season], ['retired', true, 100, 1, 1]);
  ok(r);
  assert.deepEqual(deserialize(serialize(r)), r);
  assert.throws(() => advanceYear(r), /年度更新できる状態/);
  assert.throws(() => startSeason(r));
  // 35歳（確率は式どおり）。種だけ変えた同じ状態を300回
  const base = withAge(s, 35), want = retireChance(heroAge(base.hero, openingDay(2)), overall(base.hero), base.club.level, 0) / 100;
  let n = 0;
  for (let i = 0; i < 300; i++) if (advanceYear({ ...base, seed: 1000 + i }).phase === 'retired') n++;
  assert.ok(Math.abs(n / 300 - want) < 0.09, `引退 ${n}/300（式 ${want}）`);
});
await test('契約: 満了で更新（既定）・出番がなく評価が低く弱いときだけ解雇（オファー画面へ）・解雇のあとの入団で次の季へ', () => {
  const s = seasonEnd(31, undefined, 90);
  assert.ok(s.hero.contract.until >= 1);
  const mid = structuredClone(s); mid.hero.contract.until = 5;
  assert.equal(advanceYear(mid).hero.contract.until, 5); // 満了前は変えない
  const due = structuredClone(s); due.hero.contract.until = 1;
  const renewed = advanceYear(due);
  assert.deepEqual([renewed.hero.contract.until, renewed.report.contract.renewed, renewed.report.dismissed], [3, true, false]);
  // 解雇の条件は全部そろったときだけ（評価35以下・直近の出場10%未満・総合力がクラブより10以上低い）
  const weak = (t) => { t.hero.contract.until = 1; t.hero.eval = 30; t.hero.play.ab = t.hero.play.ab.map((v) => Math.max(10, v - 40)); for (const m of t.matches) m.hero.min = 0; return t; };
  for (const spoil of [(t) => { t.hero.eval = 60; }, (t) => { t.matches.forEach((m) => { m.hero.min = 90; }); }]) {
    const t = weak(structuredClone(s)); spoil(t);
    assert.equal(advanceYear(t).report.dismissed, false);
  }
  const t = weak(structuredClone(s));
  // 出場の記録は履歴に入る（出番なし）。強さの差は能力を下げて作る
  assert.ok(squadStrength(squad(t)) - overall(t.hero) >= 10);
  const d = advanceYear(t);
  assert.deepEqual([d.phase, d.report.dismissed, d.report.contract.dismissed, d.history[0].min], ['offseason', true, true, 0]);
  assert.ok(d.offers.length >= 2 && d.offers.length <= 3 && d.offers.every((o) => o.club !== t.club.name));
  ok(d);
  assert.throws(() => startSeason(d), /キャンプを始められる状態/);
  const o = beginOffers(d);
  assert.equal(o.phase, 'offer');
  ok(o);
  assert.deepEqual(deserialize(serialize(o)), o);
  const j = joinClub(o, o.offers[0].id);
  assert.deepEqual([j.phase, j.season, j.round, j.clock.day, j.club.name, j.report, j.hero.contract.until >= 2], ['season', 2, 0, 364 + 21, o.offers[0].club, null, true]);
  assert.equal(j.club.players.length, 24);
  assert.equal(new Set(squad(j).map((p) => p.id)).size, 25);
  assert.equal(j.league.level, o.offers[0].level);
  ok(j);
  assert.equal(finish(j).phase, 'seasonEnd');
  assert.throws(() => beginOffers(advanceYear(s)), /入団オファー/);
  assert.throws(() => joinClub(j, 'o1'), /すでに決まっています/);
});
await test('年度更新の中身: 加齢（29歳以降の衰え）・チームの入れ替え・持ち越し・評価・監督・履歴', () => {
  const s = seasonEnd(41, undefined, 90);
  const old = withAge(s, 31), a = advanceYear(old);
  const decline = new Set([20, 21, 22, 23]); // SPD・ACC・AGI・STM
  assert.ok(a.report.gains.some(([k]) => decline.has(k)) && a.report.gains.filter(([k, from, to]) => decline.has(k) && to < from).length === 4);
  assert.ok(a.report.gains.every(([k, from, to]) => decline.has(k) && to < from)); // 29歳以降の衰え以外は動かさない（成長は週ごと）
  const y = advanceYear(s);
  assert.deepEqual(y.report.gains, []);
  assert.ok(y.report.mates.joined.length >= 3 && y.report.mates.joined.length <= 5);
  assert.equal(y.club.players.filter((p) => p.id.startsWith('h2n')).length, y.report.mates.joined.length);
  // ポジションごとの人数は変わらない
  const count = (t) => JSON.stringify(Object.entries(Object.groupBy(squad(t), (p) => p.play.mainPosition)).map(([k, v]) => [k, v.length]).sort());
  assert.equal(count(y), count(s));
  assert.ok(squad(y).every((p) => p.play.cond.form === 0 && p.play.cond.fatigue === 0 && p.play.cond.injury === null));
  assert.equal(y.hero.play.cond.morale, Math.round((s.hero.play.cond.morale + 50) / 2));
  assert.equal(y.hero.id, s.hero.id);
  assert.deepEqual(y.hero.gauge, s.hero.gauge); // 習得ゲージは持ち越す
  assert.deepEqual(y.hero.play.traits, s.hero.play.traits);
  const h = y.history[0];
  assert.deepEqual([h.season, h.club, h.level, h.apps, h.min], [1, s.club.name, s.club.level, 38, 38 * 90]);
  assert.ok(h.age === 18 || h.age === 19);
  assert.ok(y.hero.eval >= 20 && y.hero.eval <= 100 && ['main', 'rotation', 'young'].includes(y.club.role));
  assert.ok(y.club.players.every((p) => heroAge(p, openingDay(2)) >= 18));
  // 監督交代は 降格40%・ほか8%（種を変えて数える）
  const counts = [0, 0];
  for (let i = 0; i < 200; i++) counts[0] += advanceYear({ ...s, seed: 5000 + i }).report.manager.changed ? 1 : 0;
  assert.ok(counts[0] > 200 * 0.08 - 20 && counts[0] < 200 * 0.08 + 20, `監督交代 ${counts[0]}/200`);
});
await test('キャンプの枠: phase camp の形と日付を検査する（キャンプの中身は Y4）', () => {
  const o = advanceYear(seasonEnd(51));
  const camp = (week, focus = null) => ({ ...structuredClone(o), phase: 'camp', report: null, camp: { week, focus }, clock: { day: seasonStartDay(2) + week * 7 } });
  ok(camp(0)); ok(camp(2, 'tech'));
  assert.notDeepEqual(checkSuccess(camp(3)), []);
  assert.notDeepEqual(checkSuccess(camp(1, 'x')), []);
  assert.notDeepEqual(checkSuccess({ ...camp(1), clock: { day: seasonStartDay(2) } }), []);
  assert.notDeepEqual(checkSuccess({ ...structuredClone(o), camp: { week: 0, focus: null } }), []); // camp でないのに camp がある
  assert.notDeepEqual(checkSuccess({ ...camp(0), camp: null }), []);
});
await test('検査: 節の範囲・日付・phase・リーグ表・履歴・契約が崩れたら弾く', () => {
  const s = seasonEnd(61), o = advanceYear(s), mid = week(joined(61));
  for (const [label, t] of [
    ['round', { ...mid, round: 2 }], ['day', { ...mid, clock: { day: 22 } }], ['phase', { ...mid, phase: 'x' }],
    ['seasonEnd の日', { ...s, clock: { day: 38 * 7 } }], ['season なのに最終節', { ...s, phase: 'season' }],
    ['offseason の節', { ...o, round: 1 }], ['offseason の日', { ...o, clock: { day: seasonStartDay(2) + CAMP_DAYS } }],
    ['履歴の数', { ...o, history: [] }], ['履歴の季', { ...o, history: [{ ...o.history[0], season: 2 }] }],
    ['世界', { ...o, world: { ...o.world, 1: o.world[1].slice(1) } }], ['世界の重複', { ...o, world: { ...o.world, 1: [o.world[2][0], ...o.world[1].slice(1)] } }],
    ['契約', { ...o, hero: { ...o.hero, contract: null } }], ['スタイル', { ...o, hero: { ...o.hero, style: 'x' } }],
    ['まとめ（offseason）', { ...o, report: null }], ['まとめ（season）', { ...mid, report: o.report }],
    ['リーグ段階', { ...o, club: { ...o.club, level: 3 - o.club.level + 1 } }],
  ]) assert.notDeepEqual(checkSuccess(t), [], label);
  ok(s); ok(o); ok(mid);
});
await test('複数年: 引退まで続けても検査を通り続け、保存は往復し、昇降格・引退年齢・実行時間・保存サイズが目安に収まる', () => {
  let s = joined(71), total = 0, runs = 0, worst = 0, maxBytes = 0;
  const ages = [], levels = new Set();
  for (let year = 1; year <= 25; year++) {
    s = finish(s, 90);
    ok(s);
    const t0 = performance.now(), y = advanceYear(s), ms = performance.now() - t0;
    total += ms; runs++; worst = Math.max(worst, ms);
    ok(y);
    assert.equal(y.history.length, year);
    assert.deepEqual(deserialize(serialize(y)), y);
    maxBytes = Math.max(maxBytes, serialize(y).length);
    levels.add(y.club.level);
    for (const l of [1, 2, 3]) assert.equal(y.world[l].length, CLUBS);
    if (y.phase === 'retired') { ages.push(y.report.age); s = y; break; }
    s = y.report.dismissed ? joinClub(beginOffers(y), y.offers[0].id) : startSeason(y);
    ok(s);
  }
  assert.equal(s.phase, 'retired', '25季のうちに引退する');
  assert.ok(ages[0] >= 33 && ages[0] <= 38, `引退年齢 ${ages[0]}`);
  console.log(`  年度更新 平均 ${(total / runs).toFixed(1)}ms・最大 ${worst.toFixed(1)}ms／保存 最大 ${(maxBytes / 1024).toFixed(0)}KB／引退 ${ages[0]}歳（${s.season}季）／段階 ${[...levels].join(',')}`);
  assert.ok(total / runs < 150, `年度更新が遅い ${(total / runs).toFixed(0)}ms`);
});
console.log(`successSeason: ${passed} 件通過`);
