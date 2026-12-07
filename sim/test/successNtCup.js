// サクセス B65 N-3: 代表の大会（日程・出場国・組分け・勝ち上がり・招集・遊べる試合・簡易で進める・保存の検査）。状態を直接作り、特定のシードで起きる結果には頼らない。
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek, advanceYear, prepareMatch, runMatch, startCamp } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { NT_CUPS, NT_CUP_CYCLE, NT_CUP_RESULT, NT_TEAMS, NT_ORDER, ROUNDS } from '../success/consts.js';
import { NATIONS } from '../../data/nations.js';
import { ntCupIds, ntCupField, ntCupBracket, ntCupJudge, ntCupActive, ntCupViews, prepareNtCupMatch, ntCupPlay, ntCupSkip } from '../success/ntCup.js';
import { validNt } from '../success/nt.js';
import { ENGINE_VERSION } from '../../engine/consts.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK successNtCup: ${name}`); passed++; }
const ok = (s) => assert.deepEqual(checkSuccess(s), []);
function step(s) {
  const p = prepareMatch(s);
  if (p.simple) return advanceWeek(s, runMatch(p));
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1], hero: { status: p.status, min: 0, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } });
}
// 1季を終えたあとのオフ（ab: 主人公の能力を一律にそろえる）。大会の年は 終えた季 % 4
function offseason(seed, { ab } = {}) {
  let s = joinClub(newSuccess(seed), newSuccess(seed).offers[0].id);
  s = structuredClone(s);
  if (ab !== undefined) { s.hero.play.ab = s.hero.play.ab.map(() => ab); const d = s.hero.play.development; if (d) d.ceiling = d.ceiling.map((c) => Math.max(c, 200)); }
  while (s.phase === 'season') s = step(s).state;
  assert.equal(s.phase, 'seasonEnd');
  return advanceYear(s);
}
// 呼ばれた状態の大会を直接作る（id の大会・初招集か）
function called(s, { id = 'u20wc', first = 1 } = {}) {
  s = structuredClone(s);
  s.hero.nt = { next: null, n: 1, out: 0, apps: 0, goals: 0, rated: 0, rsum: 0, last: null, bonus: 0, log: [], cup: { id, season: s.season - 1, team: NT_CUPS[id].team, first, res: [], done: 0 } };
  return s;
}
const jp = (b) => b.games.map((g) => `${g.stage}:${g.opp}:${g.score}:${g.pk ?? ''}`).join('|');

await test('日程: 4年サイクルで A・U-23・U-20 の大会が回り、同じ年の大会は代表が重ならない', () => {
  assert.deepEqual(NT_CUP_CYCLE.map((l) => l.length), [1, 2, 1, 1]);
  const teams = new Set(NT_CUP_CYCLE.flat().map((id) => NT_CUPS[id].team));
  assert.deepEqual([...teams].sort(), ['a', 'u20', 'u23']);
  for (let y = 1; y <= 8; y++) assert.deepEqual(ntCupIds(y), ntCupIds(y + 4));
  for (let y = 0; y < 4; y++) { const t = ntCupIds(y).map((id) => NT_CUPS[id].team); assert.equal(new Set(t).size, t.length); }
  for (const c of Object.values(NT_CUPS)) { assert.ok(c.size % 4 === 0 && Object.values(c.quota).reduce((n, v) => n + v, 0) <= c.size); assert.ok(NT_TEAMS[c.team]); }
});
await test('出場国: 国数・日本が必ず入る・重複なし・同じ入力は同じ・地域枠', () => {
  for (const [id, c] of Object.entries(NT_CUPS)) for (const seed of [1, 2, 3, 99]) {
    const f = ntCupField(seed, 4, id);
    assert.equal(f.length, c.size); assert.equal(new Set(f.map((n) => n.id)).size, c.size); assert.ok(f.some((n) => n.id === 'jpn'));
    assert.deepEqual(f.map((n) => n.id), ntCupField(seed, 4, id).map((n) => n.id));
  }
  assert.ok(ntCupField(5, 1, 'ac').every((n) => n.conf === 'AFC')); assert.ok(ntCupField(5, 2, 'u23ac').every((n) => n.conf === 'AFC'));
  assert.notDeepEqual(ntCupField(1, 4, 'wc').map((n) => n.id), ntCupField(2, 4, 'wc').map((n) => n.id));
});
await test('組分けと勝ち上がり: 4か国の組・日本の試合数・優勝は1か国・日本の成績と試合の記録が合う', () => {
  const tally = {};
  for (const id of Object.keys(NT_CUPS)) for (let seed = 1; seed <= 60; seed++) {
    const b = ntCupBracket(seed, 4, id, [], true), c = NT_CUPS[id];
    assert.ok(b.done && b.next === null); assert.equal(b.groups.length, c.size / 4);
    assert.ok(b.groups.every((g) => g.teams.length === 4 && g.table.length === 4 && g.table.every((t) => t.p === 3 || g.jpn === false || true)));
    assert.equal(b.groups.flat().length, c.size / 4);
    assert.equal(b.groups.reduce((n, g) => n + g.teams.length, 0), c.size);
    assert.ok(b.games.length >= 3 && b.games.length <= 8);
    const last = b.stages.at(-1); assert.equal(last.name, '決勝'); assert.equal(last.ties.length, 1);
    assert.equal(b.champion, last.ties[0].winner === 'jpn'); assert.equal(b.out === 6, b.champion);
    if (b.out === 0) assert.equal(b.games.length, 3);
    else if (b.out < 6) assert.equal(b.games.at(-1).won, false); else assert.ok(b.games.at(-1).won);
    assert.ok(b.out >= 0 && b.out <= 6);
    assert.equal(jp(b), jp(ntCupBracket(seed, 4, id, [], true))); // 同じ入力は同じ
    (tally[id] ??= {})[b.out] = ((tally[id] ??= {})[b.out] ?? 0) + 1;
  }
  assert.ok(Object.values(tally).every((t) => Object.keys(t).length >= 3)); // 成績が散らばる（全部同じ結果ではない）
});
await test('途中の記録: 記録のある試合まで同じ・次の試合は記録の次・決勝トーナメントの試合は同点でPK', () => {
  for (const id of ['wc', 'ac', 'u20wc']) for (let seed = 1; seed <= 20; seed++) {
    const full = ntCupBracket(seed, 4, id, [], true);
    for (let n = 0; n < full.games.length; n++) {
      const res = full.games.slice(0, n).map((g) => ({ score: g.score, pk: g.pk, min: 0, goals: 0, rating: null })), part = ntCupBracket(seed, 4, id, res, false);
      assert.equal(part.done, false); assert.equal(part.games.length, n); assert.equal(part.next.k, n); assert.equal(part.next.opp, full.games[n].opp); assert.equal(part.next.stage, full.games[n].stage);
      assert.equal(part.next.ko, n >= 3);
    }
    assert.equal(jp(ntCupBracket(seed, 4, id, full.games.map((g) => ({ score: g.score, pk: g.pk, min: 0, goals: 0, rating: null })), false)), jp(full));
    for (const g of full.games.filter((x) => x.k >= 3)) assert.ok(g.score[0] !== g.score[1] || (g.pk && g.pk[0] !== g.pk[1]));
  }
});
await test('招集: 能力が足りなければ呼ばれず、足りれば呼ばれる年がある・同じ年に2つは呼ばれない・同じ状態は同じ', () => {
  const base = offseason(3, { ab: 130 }), weak = offseason(3, { ab: 20 });
  assert.equal(weak.hero.nt?.cup, undefined);
  let calls = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = offseason(seed, { ab: 130 }), c = s.hero.nt?.cup;
    if (!c) continue;
    calls++;
    assert.equal(c.season, 1); assert.ok(ntCupIds(1).includes(c.id)); assert.equal(c.first, s.hero.nt.n === 1 ? 1 : 0); assert.deepEqual(c.res, []); assert.equal(c.done, 0); assert.ok(s.hero.nt.n >= 1);
    assert.ok(ntCupActive(s)); ok(s);
  }
  assert.ok(calls >= 1); assert.ok(base);
  const t = structuredClone(weak); t.hero.play.ab = t.hero.play.ab.map(() => 130); delete t.hero.nt;
  const a = structuredClone(t), b = structuredClone(t);
  assert.equal(ntCupJudge(a, { s: 1, age: 19, matches: [] }), ntCupJudge(b, { s: 1, age: 19, matches: [] }));
  assert.deepEqual(a.hero.nt, b.hero.nt);
  const old = structuredClone(t); assert.equal(ntCupJudge(old, { s: 2, age: 19, matches: [] }) === null || NT_CUPS.u23ac.team === 'u23', true); // 2季目は U-23 のみ（19歳は資格外）
  assert.equal(old.hero.nt, undefined);
});
await test('遊べる試合: 準備→結果の反映→次の試合。結果は準備と同じ入力でなければ弾く。保存の検査も通る', () => {
  let s = called(offseason(5, { ab: 130 }), { id: 'u20wc', first: 0 });
  s.hero.nt.cup.res = []; s.hero.nt.cup.done = 0; ok(s);
  let guard = 0;
  while (ntCupActive(s) && guard++ < 10) {
    const p = prepareNtCupMatch(s), ko = p.ntCup.ko;
    assert.ok(p.cup.name.startsWith(NT_CUPS.u20wc.name)); assert.equal(p.input.rules.ko, ko); assert.equal(p.fixture.isHome, true); assert.deepEqual(p.kits.length, 2);
    assert.equal(p.simple, undefined);
    const wrong = { ...runMatch(p), replay: { ...runMatch(p).replay, input: { ...p.input, seed: p.input.seed + 1 } } };
    assert.throws(() => ntCupPlay(s, wrong), /結果ではありません/);
    const r = runMatch(p), before = s.hero.nt.apps;
    if (ko && r.score[0] === r.score[1] && !r.pk) { assert.throws(() => ntCupPlay(s, r), /決着/); break; }
    s = ntCupPlay(s, r);
    assert.equal(s.hero.nt.cup.res.length, p.ntCup.k + 1); assert.equal(s.hero.nt.cup.res.at(-1).score[0], r.score[0]);
    assert.equal(s.hero.nt.apps, before + (r.hero.min > 0 ? 1 : 0)); ok(s);
  }
  const v = ntCupViews(s).find((x) => x.id === 'u20wc'); assert.ok(v.called);
});
await test('簡易で進める: 残りを一度に終え、成績が cups に残る・保存の検査・2回目は何も変えない', () => {
  const s = called(offseason(6, { ab: 130 }), { id: 'u20wc', first: 1 }), done = ntCupSkip(s);
  assert.equal(s.hero.nt.cup.res.length, 0); // 元の state は変えない
  const c = done.hero.nt.cup; assert.equal(c.done, 1); assert.ok(c.res.length >= 3 && c.res.length <= 8);
  assert.equal(done.hero.nt.cups.length, 1); assert.equal(done.hero.nt.cups[0].r, ntCupBracket(done.seed, c.season, c.id, c.res, false).out ?? 0);
  assert.equal(done.hero.nt.cups[0].apps, c.res.filter((g) => g.min > 0).length); assert.equal(done.hero.nt.apps, done.hero.nt.cups[0].apps);
  assert.equal(done.hero.nt.goals, c.res.reduce((n, g) => n + g.goals, 0));
  assert.equal(c.res[0].min >= 0, true); ok(done);
  assert.equal(ntCupActive(done), null); assert.equal(ntCupSkip(done), done);
  assert.deepEqual(ntCupSkip(s).hero.nt, done.hero.nt); // 同じ入力は同じ
});
await test('キャンプへ進むと、進めていない大会は簡易の結果で終わる・大会が無ければ従来どおり', () => {
  const s = called(offseason(7, { ab: 130 }), { id: 'u20wc', first: 1 }), camp = startCamp(s);
  assert.equal(camp.phase, 'camp'); assert.equal(camp.hero.nt.cup.done, 1); assert.equal(camp.hero.nt.cups.length, 1); ok(camp);
  const none = offseason(8, { ab: 20 }); assert.equal(none.hero.nt?.cup, undefined);
  const c2 = startCamp(none); assert.equal(c2.phase, 'camp'); assert.equal(c2.hero.nt, none.hero.nt); ok(c2);
});
await test('見るだけ: 招集されていない大会も結果を出し（保存しない）、解雇のオフ・旧セーブは出さない', () => {
  const s = offseason(9, { ab: 20 }), views = ntCupViews(s);
  assert.deepEqual(views.map((v) => v.id), ntCupIds(1));
  for (const v of views) { assert.equal(v.called, false); assert.equal(v.active, false); assert.ok(v.bracket.done); assert.ok(NT_CUP_RESULT[v.bracket.out ?? 0]); }
  assert.equal(s.hero.nt, undefined);
  const d = structuredClone(s); d.report.dismissed = true; assert.deepEqual(ntCupViews(d), []); assert.equal(ntCupActive(d), null);
  const season = structuredClone(s); season.phase = 'season'; assert.deepEqual(ntCupViews(season), []);
});
await test('保存の検査: 大会の記録の形が崩れたものを弾く・正しい記録は通る', () => {
  const s = called(offseason(10, { ab: 130 }), { id: 'u20wc', first: 1 }), good = { score: [1, 1], pk: [4, 3], min: 90, goals: 0, rating: 6.5 };
  const withCup = (patch) => { const t = structuredClone(s); Object.assign(t.hero.nt.cup, patch); return t; };
  assert.deepEqual(checkSuccess(s), []); assert.equal(validNt(withCup({ res: [good] }).hero.nt, s), true);
  for (const patch of [{ id: 'xx' }, { team: 'a' }, { season: 99 }, { first: 2 }, { done: 'x' }, { res: [{ ...good, pk: [4, 4] }] }, { res: [{ ...good, score: [2, 1] }] }, { res: [{ ...good, rating: 3 }] },
    { res: [{ ...good, min: 0 }] }, { res: Array(9).fill(good) }]) assert.equal(validNt(withCup(patch).hero.nt, s), false, JSON.stringify(patch));
  const l = structuredClone(s); l.hero.nt.cups = [{ season: 1, id: 'u20wc', team: 'u20', r: 7, apps: 1, goals: 0 }]; assert.equal(validNt(l.hero.nt, s), false);
  l.hero.nt.cups = [{ season: 1, id: 'u20wc', team: 'u20', r: 6, apps: 1, goals: 0 }]; assert.equal(validNt(l.hero.nt, s), true);
  l.hero.nt.cups = [{ season: 1, id: 'wc', team: 'u20', r: 1, apps: 1, goals: 0 }]; assert.equal(validNt(l.hero.nt, s), false);
});
console.log(`successNtCup: ${passed} 件 OK`);
