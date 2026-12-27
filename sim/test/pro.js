// B109 P1: Jリーグモード。高校の状態は直接作る（年送りの抽選に頼らない）。
import assert from 'node:assert/strict';
import { checkChanceWatch } from './checkChanceWatch.js';
import { newGame } from '../state.js';
import { ownPlayers, primaryPosition } from '../players.js';
import { createStore } from '../store.js';
import { checkState } from '../check.js';
import { listGraduates, listProGraduates, buildRoster, proId } from '../pro/roster.js';
import { yearPreview, startNextSeason, planSquad } from '../pro/season.js';
import { marketOf, FREE_COUNT, TRANSFER_COUNT } from '../pro/market.js';
import { moneyOf, payroll, settle, yen, relegated, promoted, salaryFor, RAISE, BASE, MISS_BY } from '../pro/finance.js';
import { ageOn, bornFor } from '../success/born.js';
import { overall } from '../success/player.js';
import { newPro, setSetup, setupProblem, advanceWeek, advanceCup, nextFixture, tableOf, standings, autoSetup } from '../pro/state.js';
import { cupFixture, cupBracket, cupResults, cupDraw } from '../pro/cup.js';
import { prepareMatch, createRunner, runMatch } from '../pro/match.js';
import { serialize, deserialize, exportPro, readProFile, pack, unpack, ProVersionError } from '../pro/save.js';
import { createProStore, DB_NAME } from '../pro/store.js';
import { SQUAD_SIZE, ROUNDS } from '../pro/consts.js';
import { squadStrength } from '../success/club.js';
import { THRESH, CLUB_CENTER } from '../success/consts.js';
import { PRO_DIVISIONS, LEGACY_DIVISIONS } from '../../data/proClubs.js';
import { formationShape, shapeZones, nearestFormation } from '../../data/shape.js';
import { shapeSlots } from '../../data/roles.js';
import { fakeIdb } from './fakeIdb.js';
import { clubRecords, seasonGrads, gradGoal, originKit, schoolsOf } from '../pro/records.js';

let passed = 0;
const test = async (name, fn) => { await fn(); console.log(`OK プロ: ${name}`); passed++; };

// 卒業生を直接作る（12人。うち就職1人・引退1人）
const school = newGame(63, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' });
const players = ownPlayers(school);
const grads = [players.find((p) => primaryPosition(p) === 'GK'), ...players.filter((p) => primaryPosition(p) !== 'GK').slice(0, 11)].map((p) => p.id);
const [worker, retired] = grads.slice(-2);
for (const id of grads) {
  const p = school.persons[id], role = id === worker ? 'employment' : 'professionalFootball';
  p.status = 'graduate'; p.school = null; p.grade = null; p.life.now = { kind: 'graduate', org: null, role };
  p.life.log.push([2026, 'graduation', { day: 0, school: school.ownSchool }]);
  school.schools[school.ownSchool].roster = school.schools[school.ownSchool].roster.filter((i) => i !== id);
  delete p.play.traitProgress;
  (school.archive.alumni ??= {})[id] = { grad: { year: 2026, score: 100, rank: 'S', role, nr: 20, ab: [...p.play.ab] },
    cur: { age: 18, lv: 1, nt: 0, score: 100, role, year: 2026 }, log: [[2026, 1, 0, 100, '']], ...(id === retired ? { end: 2030 } : {}) };
}
const frozen = JSON.stringify(school);
const make = (ids = grads) => newPro(7, { school, ids, clubName: '試験FC' });

await test('戦術の配置と役割: 旧セーブ・保存復元・試合入力', () => {
  const old = make(), before = prepareMatch(old).input;
  const restoredOld = deserialize(serialize(old));
  assert.deepEqual(prepareMatch(restoredOld).input, before);
  assert.deepEqual(runMatch(prepareMatch(restoredOld)), runMatch(prepareMatch(old)));
  const shape = formationShape(old.setup.formation); shape[9][0] += .02;
  const formation = nearestFormation(shape).name, slot = shapeSlots(shape).findIndex((v, i) => i > 0 && v.opts.includes('WG') && v.std !== 'WG');
  assert.ok(slot > 0);
  const zones = shapeZones(shape); zones.att[0][0] = '0a';
  const roles = { [slot]: 'WG' };
  const changed = setSetup(old, { ...old.setup, formation, shape, zones, roles });
  const restored = deserialize(serialize(changed));
  for (const key of ['shape', 'zones', 'roles']) {
    assert.deepEqual(restored.setup[key], changed.setup[key]);
    assert.deepEqual(prepareMatch(restored).input.teams[0][key], changed.setup[key]);
  }
  const prepared = prepareMatch(restored), runner = createRunner(prepared);
  runner.advance();
  assert.deepEqual(runner.result(), runMatch(prepared));
});

await test('卒業生の一覧: 全員が呼べる。就職・引退はブランク', () => {
  const rows = listGraduates(school), by = Object.fromEntries(rows.map((r) => [r.id, r]));
  assert.equal(rows.length, grads.length);
  assert.ok(by[worker].blank && by[retired].blank && !by[grads[0]].blank);
});
await test('写し取り: 28人・id は pro:・能力は卒業生のまま・高校の状態は不変', () => {
  const s = make();
  assert.equal(s.players.length, SQUAD_SIZE);
  assert.equal(new Set(s.players.map((p) => p.play.no)).size, SQUAD_SIZE);
  assert.ok(s.players.every((p) => p.id.startsWith('pro:')));
  for (const id of grads) {
    const p = s.players.find((q) => q.id === proId(id));
    assert.deepEqual(p.play.ab, school.persons[id].play.ab.map(Math.round));
    assert.equal(p.origin.id, id);
  }
  s.players[0].play.ab[0] = 1; s.players.find((p) => p.origin).face.seed++; s.club.kit.main = '#000000';
  assert.equal(JSON.stringify(school), frozen);
  assert.deepEqual(checkState(school), checkState(JSON.parse(frozen)));
});
await test('架空の穴埋め: 卒業生なしはJ3の平均・GK は2人以上・25人まで', () => {
  const s = newPro(7, { clubName: '試験FC' });
  assert.ok(Math.abs(squadStrength(s.players) - (THRESH[1] + CLUB_CENTER)) <= 3, String(squadStrength(s.players)));
  for (const ids of [[], grads, grads.slice(1)]) assert.ok(buildRoster(3, school, ids).filter((p) => p.play.mainPosition === 'GK').length >= 2);
  assert.throws(() => buildRoster(3, school, Array(26).fill(grads[0])));
  assert.throws(() => buildRoster(3, school, ['nobody']));
});
await test('クラブ名とクラブ表: J1〜J3 が各20で重複なし・J3 に自クラブ', () => {
  assert.deepEqual(PRO_DIVISIONS.map((d) => d.length), [20, 20, 20]); assert.equal(new Set(PRO_DIVISIONS.flat()).size, 60);
  const s = make();
  assert.equal(s.league.clubs.length, 20);
  assert.throws(() => newPro(1, { clubName: PRO_DIVISIONS[0][0] }));
  assert.throws(() => newPro(1, { clubName: '  ' }));
});
await test('実在クラブを選ぶ: その部で始まり、戦力はそのクラブの強さ。自作は J3 のまま', () => {
  for (const level of [1, 2, 3]) {
    const pick = PRO_DIVISIONS[3 - level][4], s = newPro(11, { pick });
    assert.deepEqual([s.club.name, s.club.level, s.league.level, s.club.picked], [pick, level, level, true]);
    assert.deepEqual(s.league.clubs.map((c) => c.name), PRO_DIVISIONS[3 - level]);
    assert.ok(Math.abs(squadStrength(s.players) - s.league.clubs.find((c) => c.name === pick).strength) < 2, `J${4 - level} の自クラブの強さ`);
    const next = advanceWeek(s, { round: 0, score: [1, 0], goals: [], players: {}, engine: 1 });
    assert.equal(tableOf(next, level).find((t) => t.name === pick).points, 3);
    assert.deepEqual(deserialize(serialize(next)), next);
    assert.ok(prepareMatch(s).input.teams.length === 2);
  }
  const own = newPro(11, { clubName: '試験FC' });
  assert.ok(own.club.level === 1 && !('picked' in own.club));
  assert.deepEqual(deserialize(serialize(own)), own);
  assert.throws(() => newPro(1, { pick: '試験FC' }));
  assert.throws(() => pack({ ...newPro(1, { pick: PRO_DIVISIONS[0][0] }), club: { ...own.club, picked: true } }));
});
await test('クラブ表 2026/27: サクセスの表は別。表の無い今のセーブは当時の表のまま読めて進む', () => {
  assert.ok(PRO_DIVISIONS[1].includes('湘南ベルマーレ') && PRO_DIVISIONS[0].includes('水戸ホーリーホック') && PRO_DIVISIONS[2].includes('高知ユナイテッドSC'));
  assert.ok(LEGACY_DIVISIONS[0].includes('湘南ベルマーレ')); // 旧表（固定）。進路先の表は B118 で公式編成に一本化した
  const old = newPro(3, { clubName: '試験FC' }); // 表を持たない版1のセーブを再現: 当時の表（J1 に湘南）で J1 を選んだ状態
  delete old.table; old.club = { ...old.club, name: '湘南ベルマーレ', level: 3, picked: true };
  old.league = { ...old.league, level: 3, clubs: LEGACY_DIVISIONS[0].map((name) => ({ name, strength: 120, style: 'std' })) };
  const loaded = deserialize(serialize(old));
  assert.deepEqual(tableOf(loaded, 2).map((t) => t.name).sort(), [...LEGACY_DIVISIONS[1]].sort());
  assert.equal(advanceWeek(loaded, { round: 0, score: [0, 0], goals: [], players: {}, engine: 1 }).round, 1);
});
await test('先発と戦術: 入れ替えられ、重複は拒否。元の状態は変えない', () => {
  const s = make(), before = JSON.stringify(s);
  const auto = autoSetup(s.players, '4-3-3', { build: 1 }), next = setSetup(s, auto);
  assert.equal(next.setup.formation, '4-3-3'); assert.equal(next.setup.tactics.build, 1); assert.equal(setupProblem(next), null);
  assert.throws(() => setSetup(s, { ...auto, bench: [auto.starters[0]] }));
  assert.equal(JSON.stringify(s), before);
});
let afterOne;
await test('通常観戦のチャンス減速と自動交代後の結果', () => {
  const prepared = prepareMatch(setSetup(make(), { ...make().setup }));
  checkChanceWatch(() => createRunner(prepared), (r, t, stops, trail) => r.advance(t, trail));
});
await test('自クラブの試合は本物のエンジン: 刻み方によらず同じ・戦術が入力に入る', () => {
  const s = setSetup(make(), { ...make().setup, tactics: { build: 1 } }), prepared = prepareMatch(s);
  assert.equal(prepared.input.teams[0].tactics.build, 1);
  const once = runMatch(prepared), runner = createRunner(prepared);
  let v = runner.advance(0);
  while (!v.finished) v = runner.advance(v.frame.t + 977);
  assert.deepEqual(runner.result(), once);
  assert.ok(runner.session.input.changes.some((c) => c.type === 'sub'));
  assert.ok(Object.values(once.players).filter((r) => r.apps).length >= 11);
  afterOne = advanceWeek(s, once);
  assert.equal(afterOne.round, 1);
  assert.deepEqual(afterOne.matches[0].score, once.score);
  const own = standings(afterOne.league, afterOne.seed).find((t) => t.name === '試験FC');
  assert.deepEqual([own.played, own.gf, own.ga], [1, ...once.score]);
  assert.ok(tableOf(afterOne, 3).every((t) => t.played === 1));
});
await test('38節で季が終わる', () => {
  let s = afterOne;
  while (s.phase === 'season') s = advanceWeek(s, { round: s.round, score: [1, 0], goals: [], players: {}, engine: 0 });
  assert.equal(s.round, ROUNDS); assert.equal(nextFixture(s), null);
  assert.ok(standings(s.league, s.seed).every((t) => t.played === ROUNDS));
  assert.deepEqual(unpack(pack(s)), s);
});
// 季末の状態を作る（試合はエンジンを使わず結果を入れる）
const finish = (s, win) => { let x = s; while (x.phase === 'season') x = advanceWeek(x, { round: x.round, score: win ? [3, 0] : [0, 3], goals: [], players: { [x.players[0].id]: { apps: 1, g: 0, a: 0 } }, engine: 1 }); return x; };
await test('年度更新: 加齢・引退・満了の放出・昇降格・新人で28人。元の状態は変えず、版2で保存できる', () => {
  const end = finish(newPro(21, { school, ids: grads, clubName: '試験FC' }), true), before = JSON.stringify(end);
  const off = yearPreview(end);
  assert.equal(off.summary.rank, 1);
  assert.equal(off.level, 2);
  assert.ok(off.expired.length > 0 && off.players.length + off.retired.length === SQUAD_SIZE);
  assert.equal(ageOn(off.players[0].born, 0), ageOn(end.players.find((p) => p.id === off.players[0].id).born, 0) + 1);
  const release = off.expired.slice(0, 3), next = startNextSeason(end, { release });
  assert.equal(JSON.stringify(end), before);
  assert.deepEqual([next.season, next.round, next.phase, next.club.level, next.players.length, next.history.length], [2, 0, 'season', 2, SQUAD_SIZE, 1]);
  assert.ok(!next.players.some((p) => release.includes(p.id)));
  assert.equal(new Set(next.players.map((p) => p.play.no)).size, SQUAD_SIZE);
  assert.equal(new Set([1, 2, 3].flatMap((l) => next.world[l].map((c) => c.name))).size, 60);
  assert.equal(next.version, 2);
  assert.deepEqual(deserialize(serialize(next)), next);
  assert.ok(prepareMatch(next).input.teams.length === 2);
  assert.throws(() => startNextSeason(end, { release: [off.players.find((p) => !off.expired.includes(p.id)).id] }));
  assert.throws(() => yearPreview(next));
});
await test('昇降格: 実在クラブは J1 で負け続けると J2、J2 で勝ち続けると J1。J3 は落ちない。10季続けられる', () => {
  assert.equal(yearPreview(finish(newPro(4, { pick: PRO_DIVISIONS[0][2] }), false)).level, 2);
  assert.equal(yearPreview(finish(newPro(4, { pick: PRO_DIVISIONS[1][2] }), true)).level, 3);
  assert.equal(yearPreview(finish(newPro(4, { clubName: '試験FC' }), false)).level, 1);
  let s = newPro(5, { pick: PRO_DIVISIONS[2][0] });
  for (let i = 0; i < 10; i++) s = startNextSeason(finish(s, i % 2 === 0), { release: yearPreview(finish(s, i % 2 === 0)).expired.slice(0, 5) });
  assert.equal(s.season, 11);
  assert.deepEqual([1, 2, 3].map((l) => s.world[l].length), [20, 20, 20]);
  assert.deepEqual(deserialize(serialize(s)), s);
});
await test('卒業生の獲得: プロ入り時の年齢と能力・同じ人は1回だけ・高校の状態は不変', () => {
  const ended = finish(newPro(31, { clubName: '試験FC' }), false);
  const end = { ...ended, money: { ...moneyOf(ended), budget: 1e6 } }, off = yearPreview(end); // 予算の制限は別の試験
  const rows = listProGraduates(school, end);
  assert.equal(rows.length, grads.length - 1); // 就職した1人はプロ入りしていない
  assert.ok(rows.every((r) => r.age === 18));
  const id = rows[0].id, next = startNextSeason(end, { release: off.expired, sign: [{ school, id }] });
  const p = next.players.find((q) => q.origin?.id === id);
  assert.deepEqual(p.play.ab, school.archive.alumni[id].grad.ab.map(Math.round));
  assert.equal(ageOn(p.born, 0), 18);
  assert.ok(!listProGraduates(school, next).some((r) => r.id === id));
  const later = finish({ ...next, money: { ...next.money, budget: 1e6 } }, false);
  assert.throws(() => startNextSeason(later, { release: yearPreview(later).expired, sign: [{ school, id }] }));
  assert.equal(JSON.stringify(school), frozen);
});
await test('経営: 開始の予算は年俸より多い。金額は億・万。経営の項目が無い版1のセーブはそのまま読めて同じ値になる', () => {
  const s = make();
  assert.ok(s.players.every((p) => p.salary >= 120) && s.money.budget > payroll(s) && s.money.target >= 1 && s.money.target <= 18);
  assert.deepEqual([yen(800), yen(12500), yen(-30000)], ['800万', '1.25億', '−3億']);
  const old = structuredClone(s); delete old.money; for (const p of old.players) delete p.salary;
  const loaded = deserialize(serialize(old));
  assert.deepEqual(loaded, old);
  assert.deepEqual([moneyOf(loaded), payroll(loaded)], [s.money, payroll(s)]);
  const next = startNextSeason(finish(loaded, true));
  assert.ok(next.money && next.players.every((p) => Number.isInteger(p.salary)));
  assert.deepEqual(deserialize(serialize(next)), next);
  assert.throws(() => pack({ ...s, money: { ...s.money, budget: -1 } }));
});
await test('持ち越し: 旧セーブ・余りの半分・上限・赤字・翌季の保存', () => {
  const s = make(), old = structuredClone(s);
  delete old.money.carry;
  assert.deepEqual(deserialize(serialize(old)), old);
  assert.equal(moneyOf(deserialize(serialize(old))).carry ?? 0, 0);
  const spent = payroll(s) + s.money.fees;
  const withLeft = (left) => ({ ...s, money: { ...s.money, budget: spent + left } });
  const normal = settle(withLeft(600), 10, 1);
  assert.equal(normal.carry, 300);
  assert.equal(normal.budget, normal.income.total + 300);
  assert.equal(settle(withLeft(100000), 10, 1).carry, BASE[1] * 0.1);
  const deficit = settle(withLeft(-500), 10, 1);
  assert.equal(deficit.carry, 0); assert.equal(deficit.over, 500);
  const end = finish(withLeft(600), false), off = yearPreview(end), next = startNextSeason(end);
  assert.equal(next.money.carry, off.finance.carry);
  assert.deepEqual(deserialize(serialize(next)), next);
  assert.throws(() => pack({ ...s, money: { ...s.money, carry: -1 } }));
});
await test('収支と目標: 超過は翌季の予算から引く。大きく下回る季が2回続くと警告', () => {
  const s = make(), base = settle(s, 10, 1), over = settle({ ...s, money: { ...s.money, budget: payroll(s) - 500 } }, 10, 1);
  assert.equal(over.over, 500);
  assert.equal(over.budget, base.income.total - 500);
  assert.ok(settle(s, 1, 2).income.total > BASE[2] && settle(s, 20, 1).pop < base.pop);
  const bad = { ...s, money: { ...s.money, target: 1 } }, once = settle(bad, 1 + MISS_BY, 1);
  assert.deepEqual([once.missed, once.warn], [true, false]);
  assert.ok(settle({ ...bad, money: { ...bad.money, misses: once.misses } }, 20, 1).warn);
});
await test('補強市場: 30人で毎回同じ。移籍金は予算から。予算超えの獲得は不可・更新は超えてもよい', () => {
  const end = finish(newPro(41, { clubName: '試験FC' }), true), off = yearPreview(end), market = marketOf(end, off);
  assert.equal(market.length, FREE_COUNT + TRANSFER_COUNT);
  assert.deepEqual(marketOf(end, off), market);
  assert.ok(market.slice(0, FREE_COUNT).every((o) => !o.from && o.fee === 0) && market.slice(FREE_COUNT).every((o) => o.from && o.fee > 0));
  const rich = { ...end, money: { ...moneyOf(end), budget: 1e6 } }, release = yearPreview(rich).expired;
  const offer = marketOf(rich, yearPreview(rich)).at(-1), next = startNextSeason(rich, { release, buy: [offer.player.id] });
  const got = next.players.find((p) => p.id === offer.player.id);
  assert.deepEqual([got.salary, next.money.fees, next.players.length], [offer.salary, offer.fee, SQUAD_SIZE]);
  assert.deepEqual(deserialize(serialize(next)), next);
  const poor = { ...end, money: { ...moneyOf(end), fees: 1e6 } }, poorOff = yearPreview(poor); // 大赤字で翌季の予算0
  assert.ok(planSquad(poor, poorOff).left < 0);
  assert.equal(startNextSeason(poor).season, 2); // 更新だけなら進める
  assert.throws(() => startNextSeason(poor, { release: poorOff.expired, buy: [marketOf(poor, poorOff)[0].player.id] }), /予算/);
});
await test('契約満了: 衰えた選手は年俸が下がり、残る契約は変わらない', () => {
  const end = finish(newPro(4, { clubName: '試験FC' }), false);
  for (const p of end.players) { p.salary = 50000; p.born = bornFor(p.born, 31); p.contract = { until: end.season }; }
  end.players[0].contract.until = end.season + 1;
  const off = yearPreview(end);
  assert.equal(off.level, end.club.level);
  const kept = off.players.find((p) => p.id === end.players[0].id);
  assert.ok(kept); assert.equal(kept.salary, 50000);
  const renewed = off.players.filter((p) => off.expired.includes(p.id));
  assert.ok(renewed.length > 0);
  for (const p of renewed) {
    assert.equal(p.salary, Math.round(salaryFor(overall(p), ageOn(p.born, 0), off.level) * RAISE / 10) * 10);
    assert.ok(p.salary < 50000);
  }
  const next = startNextSeason(end);
  assert.equal(next.players.find((p) => p.id === renewed[0].id).salary, renewed[0].salary);
  assert.deepEqual(deserialize(serialize(next)), next);
});
await test('降格: 年俸は部の基準の比で下がる（上がらない）。降格直後の予算が0にならない。降格しなければそのまま', () => {
  const start = newPro(4, { pick: PRO_DIVISIONS[0][2] }), end = finish(start, false), off = yearPreview(end);
  assert.equal(off.level, 2);
  const kept = off.players.filter((p) => !off.expired.includes(p.id)), old = (p) => start.players.find((q) => q.id === p.id).salary;
  assert.ok(kept.every((p) => p.salary === relegated(old(p), 3, 2) && p.salary < old(p)));
  assert.deepEqual([relegated(3500, 3, 2), relegated(1200, 2, 1), relegated(130, 2, 1), relegated(100, 2, 1)], [1200, 400, 120, 100]);
  assert.ok(planSquad(end, off).left > -off.finance.budget * 0.2 && off.finance.budget > 0);
  assert.equal(off.cut, kept.reduce((n, p) => n + old(p) - p.salary, 0));
  const next = startNextSeason(end);
  assert.ok(kept.every((p) => next.players.find((q) => q.id === p.id).salary === p.salary));
  assert.deepEqual(deserialize(serialize(next)), next);
  const stay = yearPreview(finish(newPro(4, { clubName: '試験FC' }), false));
  assert.equal(stay.cut, 0);
});
await test('昇格: 年俸は部の基準の比で上がる（下がらない）。昇格直後の使用率が通常に近い。表の無い今のセーブも同じ', () => {
  const start = newPro(4, { pick: PRO_DIVISIONS[1][2] }), end = finish(start, true), off = yearPreview(end);
  assert.equal(off.level, 3);
  const kept = off.players.filter((p) => !off.expired.includes(p.id)), old = (p) => start.players.find((q) => q.id === p.id).salary;
  assert.ok(kept.every((p) => p.salary === promoted(old(p), 2, 3) && p.salary > old(p)));
  assert.deepEqual([promoted(400, 1, 2), promoted(1200, 2, 3), promoted(1000, 2, 2)], [1200, 3500, 1000]);
  assert.equal(off.rise, kept.reduce((n, p) => n + p.salary - old(p), 0));
  const use = planSquad(end, off).salaries / off.finance.budget;
  assert.ok(use > 0.5 && use < 1, String(use));
  const legacy = structuredClone(end); delete legacy.money; for (const p of legacy.players) delete p.salary;
  assert.ok(yearPreview(deserialize(serialize(legacy))).rise > 0);
  assert.deepEqual(deserialize(serialize(startNextSeason(end))).season, 2);
  assert.equal(yearPreview(finish(newPro(4, { clubName: '試験FC' }), false)).rise, 0);
});
await test('保存→読み込みが一致。版違いは読まない・書き換えない', async () => {
  const s = afterOne;
  assert.deepEqual(deserialize(serialize(s)), s);
  assert.deepEqual(await readProFile(await exportPro(s)), s);
  assert.throws(() => unpack({ ...s, version: 3 }), ProVersionError);
  const idb = fakeIdb(), store = createProStore(idb);
  await store.save(s); await store.save(s, 'manual1');
  assert.deepEqual((await store.latest()).state, s);
  assert.deepEqual(await store.load('manual1'), s);
  const row = idb.dbs.get(DB_NAME).get('slots').rows.get(JSON.stringify('manual1'));
  row.data.version = 9;
  await assert.rejects(store.load('manual1'), ProVersionError);
  await assert.rejects(store.save(s, 'manual1'), /旧版/);
  assert.equal((await store.list()).find((e) => e.id === 'manual1').unusable, true);
});
await test('高校の保存領域: peek → 写し取り → 保存の前後で同じ', async () => {
  const idb = fakeIdb(), high = createStore(idb), original = newGame(5);
  await high.save(original, 'manual1');
  const dump = () => JSON.stringify([...idb.dbs.get('hsf-game')].map(([n, t]) => [n, [...t.rows]]),
    (_k, v) => (v instanceof Uint8Array ? [...v] : v));
  const before = dump();
  const { state } = await high.peek('manual1');
  await createProStore(idb).save(newPro(1, { school: state, clubName: '試験FC' }));
  assert.equal(dump(), before);
});

// ── P4 カップ戦 ──
const cupResult = (s, tie, score, pk = null) => ({ round: s.round, score, pk, goals: [], players: {}, engine: 1, cup: { id: tie.cup, stage: tie.stage } });
const league = (s) => advanceWeek(s, { round: s.round, score: [1, 0], goals: [], players: {}, engine: 0 });
await test('カップ: 16クラブに自クラブが入り、日程はリーグ戦と同じ週（ルヴァン5・13・21・29／天皇杯9・17・25・33）', () => {
  const s = newPro(21, { school, ids: grads, clubName: '試験FC' }), weeks = {};
  for (const id of ['levain', 'emperor']) {
    const field = cupDraw(s, id);
    assert.equal(new Set(field).size, 16); assert.ok(field.includes(s.league.clubs.findIndex((c) => c.name === '試験FC')));
    assert.deepEqual(cupDraw(s, id), field); // 毎回同じ
  }
  let x = s;
  while (x.phase === 'season') { const t = cupFixture(x); if (t) (weeks[t.cup] ??= []).push(x.round); if (t) x = advanceCup(x, cupResult(x, t, [1, 0])); x = league(x); }
  assert.deepEqual(weeks, { levain: [5, 13, 21, 29], emperor: [9, 17, 25, 33] });
  assert.deepEqual(cupResults(x).map((r) => r.status), ['優勝', '優勝']);
});
await test('カップ: 本物のエンジンで1試合（規定はカップ・先発はリーグ戦と同じ）。週は進まず、同じ週のリーグ戦は続けて遊べる', () => {
  let s = newPro(21, { school, ids: grads, clubName: '試験FC' });
  while (!cupFixture(s)) s = league(s);
  const before = JSON.stringify(s), tie = cupFixture(s), prepared = prepareMatch(s, { cup: true });
  assert.equal(JSON.stringify(s), before);
  assert.ok(prepared.cup.name.includes('ルヴァン杯') && prepared.input.rules.ko && !prepared.input.rules.et);
  assert.equal(prepared.day, 21 + s.round * 7 + 2);
  assert.throws(() => prepareMatch(league(s), { cup: true })); // 週が進めばカップ戦は無い
  const r = runMatch(prepared);
  assert.deepEqual(r.cup, { id: tie.cup, stage: tie.stage });
  assert.ok(r.pk === null || r.pk.length === 2);
  const t = advanceCup(s, r);
  assert.equal(t.round, s.round); assert.equal(t.cupMatches.length, 1); assert.equal(cupFixture(t), null); assert.ok(nextFixture(t));
  assert.equal(t.cupMatches[0].won, r.score[0] !== r.score[1] ? r.score[0] > r.score[1] : t.cupMatches[0].won);
  assert.deepEqual(deserialize(serialize(t)), t);
  assert.equal(league(t).round, s.round + 1);
  assert.throws(() => advanceCup(t, r)); assert.throws(() => advanceCup(s, { ...r, cup: { id: 'emperor', stage: 0 } }));
});
await test('カップ: 敗退したら以後は出ない・大会は続く。優勝で賞金（部の基準×0.085）が来季の予算に足される', () => {
  const start = newPro(21, { school, ids: grads, clubName: '試験FC' });
  let s = start;
  while (s.phase === 'season') { const t = cupFixture(s); if (t) s = advanceCup(s, cupResult(s, t, t.cup === 'levain' ? [0, 1] : [2, 0])); s = league(s); }
  const [lev, emp] = cupResults(s);
  assert.deepEqual([lev.status, lev.reached, lev.played, emp.status, emp.played], ['敗退', 'ラウンド16', 1, '優勝', 4]);
  // 記録は自クラブ目線、組み合わせの表は [ホーム, アウェー]（自クラブがアウェーなら逆になる）
  const mine = cupBracket(s, 'levain').stages[0].ties.find((x) => x.own), me = s.league.clubs.findIndex((c) => c.name === '試験FC');
  assert.deepEqual(mine.score, mine.home === me ? [0, 1] : [1, 0]);
  assert.ok(cupBracket(s, 'levain').stages.length === 4 && cupBracket(s, 'levain').stages.at(-1).ties[0].winner !== null);
  const off = yearPreview(s), plain = yearPreview({ ...s, cupMatches: [] });
  assert.equal(off.finance.income.cup, Math.round(BASE[1] * 0.085 / 10) * 10);
  assert.equal(plain.finance.income.cup, 0); // 記録が無ければ賞金なし
  assert.deepEqual(off.summary.cups.map((c) => c.status), ['敗退', '優勝']);
  const next = startNextSeason(s);
  assert.deepEqual([next.cupMatches.length, next.history[0].cups.length], [0, 2]);
  assert.deepEqual(deserialize(serialize(next)), next);
});
await test('カップ: この版より前のセーブ（記録なしで途中の季）は、過ぎた試合を不戦扱いにして続けられる', () => {
  let s = newPro(21, { school, ids: grads, clubName: '試験FC' });
  while (s.round < 20) s = league(s);
  delete s.cupMatches; // 古いセーブを再現
  assert.equal(cupFixture(s), null);
  assert.deepEqual(cupResults(s).map((r) => r.status), ['不参加', '不参加']);
  assert.ok(cupBracket(s, 'levain').stages[0].ties.find((t) => t.own).forfeit);
  assert.equal(league(s).round, 21);
  assert.deepEqual(deserialize(serialize(s)), s);
  assert.throws(() => pack({ ...s, cupMatches: [{ season: 9, cup: 'levain', stage: 0, week: 5, home: 0, away: 1, score: [1, 0], won: true }] }));
});
await test('記録（P5）: 季末に卒業生の合計が history に入り、歴代・ホームの一言・出身校の色が古いセーブでも読める', () => {
  let s = newPro(31, { school, ids: grads, clubName: '試験FC' });
  assert.ok(s.players.filter((p) => p.origin).every((p) => originKit(p).main)); // 色は保存した色、無ければ校名から
  assert.ok(schoolsOf(s.players).length >= 1);
  assert.equal(gradGoal(s), null); // 試合の前は一言なし
  while (s.round < 38) s = league(s);
  const before = JSON.stringify(s);
  const off = yearPreview(s), g = seasonGrads(s.players);
  assert.deepEqual(off.summary.grads, g);
  assert.equal(JSON.stringify(s), before); // 状態は変わらない
  const next = startNextSeason(s), rec = clubRecords(next.history);
  assert.deepEqual([rec.seasons, rec.rank.level, rec.rank.rank, rec.gradGoals], [1, s.club.level, off.summary.rank, g.g]);
  assert.deepEqual(deserialize(serialize(next)), next);
  // 古いセーブ（grads・origin.kit なし）: 0 として読める
  const old = structuredClone(next); for (const h of old.history) delete h.grads; for (const p of old.players) if (p.origin) delete p.origin.kit;
  assert.equal(clubRecords(old.history).gradGoals, 0);
  assert.deepEqual(deserialize(serialize(old)), old);
  assert.deepEqual(clubRecords([]), { seasons: 0, rank: null, points: null, goals: null, scorer: null, titles: 0, cupTitles: 0, promoted: 0, gradGoals: 0 });
});
await test('記録（P5）: 直近のリーグ戦で卒業生が決めたら一言が出る（同名が複数なら出さない）', () => {
  let s = newPro(32, { school, ids: grads, clubName: '試験FC' });
  const p = s.players.find((x) => x.origin);
  s = { ...s, matches: [{ round: 0, opponent: 'x', isHome: true, score: [1, 0], goals: [[10, 0, p.name.join(' '), 0]], engine: 0 }] };
  assert.equal(gradGoal(s).name, p.name.join(' '));
  assert.equal(gradGoal({ ...s, matches: [{ ...s.matches[0], goals: [[10, 1, p.name.join(' '), 0]] }] }), null); // 相手の得点
  assert.equal(gradGoal({ ...s, matches: [{ ...s.matches[0], goals: [[10, 0, p.name.join(' '), 1]] }] }), null); // オウンゴール
  assert.equal(gradGoal({ ...s, players: [...s.players, { ...p, id: 'pro:dup' }] }), null);
});
console.log(`Jリーグモード ${passed}件 OK`);
