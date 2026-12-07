// サクセス B65 N-4: 代表の経験の効き（成長・特性ゲージ・遠征の疲労・大会中の負傷・移籍の見立て）。状態を直接作り、特定のシードに頼らない。呼ばれない選手は従来と同じ。
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek, prepareMatch, runMatch } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { NT, NT_EXP, GAUGE_FRUIT, FOCUS_WEEKS } from '../success/consts.js';
import { SCENES } from '../success/scenes.js';
import { ntRepute } from '../success/transfer.js';
import { prepareNtCupMatch, ntCupPlay, ntCupSkip } from '../success/ntCup.js';
import { HERO_ID } from '../success/player.js';
import { EV } from '../../engine/consts.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { advanceYear } from '../success/state.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK successNtExp: ${name}`); passed++; }
const ok = (s) => assert.deepEqual(checkSuccess(s), []);
const W = NT.windows[0];
function step(s) {
  const p = prepareMatch(s);
  if (p.simple) return advanceWeek(s, runMatch(p));
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1], hero: { status: p.status, min: 0, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } });
}
const until = (s, round) => { while (s.round < round) s = step(s).state; return s; };
const nt0 = (extra) => ({ next: null, n: 1, out: 0, apps: 0, goals: 0, rated: 0, rsum: 0, last: null, bonus: 0, log: [], ...extra });
// 窓の週（招集済み or 招集なし）。同じ状態から比べる
function windowWeek(seed, called) {
  let s = structuredClone(until(joinClub(newSuccess(seed), newSuccess(seed).offers[0].id), W - NT.notice));
  s.hero.play.ab = s.hero.play.ab.map(() => 130); const d = s.hero.play.development; if (d) d.ceiling = d.ceiling.map(() => 200);
  if (called) s.hero.nt = nt0({ next: [s.season, W, 'u20', 0] });
  s = until(s, W);
  return s;
}
const total = (h) => h.play.ab.reduce((n, v, i) => n + v * 1e6 + h.bank[i], 0);
const withExp = (patch, fn) => { const old = { ...NT_EXP }; Object.assign(NT_EXP, patch); try { return fn(); } finally { Object.assign(NT_EXP, old); } };
const weekOf = (s) => advanceWeek(s, undefined).state;

await test('成長: 窓の週は代表の試合の経験と合宿の重点で伸びが増え、定数を 1・1 にすると増えない', () => {
  const s = windowWeek(11, true), off = withExp({ match: 1, camp: 1 }, () => total(weekOf(s).hero));
  const on = total(weekOf(s).hero);
  assert.ok(on >= off); assert.ok(on > off, '伸びが増える');
  const none = windowWeek(11, false); // 招集なし: 従来と同じ（定数に関係しない）
  assert.equal(withExp({ match: 9, camp: 9 }, () => total(weekOf(none).hero)), total(weekOf(none).hero));
});
await test('呼ばれない選手は従来と同じ: nt の無い状態・呼ばれていない状態は定数を変えても同じ結果', () => {
  const s = until(joinClub(newSuccess(12), newSuccess(12).offers[0].id), 3), a = weekOf(s);
  const b = withExp({ match: 5, camp: 5, travel: 50, xfer: { a: 50, u23: 50, u20: 50 } }, () => weekOf(s));
  assert.deepEqual(a.hero, b.hero); assert.deepEqual(a.matches, b.matches);
});
await test('遠征の疲労: 窓の週の主人公の疲労が travel ぶん増える（同じ状態で定数だけ違う）', () => {
  const s = windowWeek(13, true), f = (t) => withExp({ travel: t }, () => weekOf(s).hero.play.cond.fatigue);
  const base = f(0), more = f(NT_EXP.travel);
  assert.ok(more >= base); assert.ok(more - base <= NT_EXP.travel);
  assert.ok(more > base || base >= 100 - NT_EXP.travel);
});
await test('特性ゲージ: 代表の試合の成果ぶん、意識している特性のゲージが増える（簡易の結果なら増えない）', () => {
  const s = windowWeek(14, true), trait = Object.values(SCENES).find((x) => x.kind === 'trait').id;
  s.hero.focus = { scene: trait, weeks: FOCUS_WEEKS }; s.hero.gauge = { [trait]: 5 };
  const a = prepareMatch(s, { nt: true, game: 0 }), b = prepareMatch(s, { nt: true, game: 1 });
  const ra = runMatch(a), rb = runMatch(b), fruits = [ra, rb].reduce((n, r) => n + (r.judge?.rating != null ? r.judge.fruits.length : 0), 0);
  const club = prepareMatch(s), played = runMatch(club);
  const withR = advanceWeek(s, played, undefined, undefined, [ra, rb]).state, simple = advanceWeek(s, played).state;
  assert.equal((withR.hero.gauge[trait] ?? 0) - (simple.hero.gauge[trait] ?? 0), fruits * GAUGE_FRUIT);
  ok(withR);
});
// 大会の状態（オフ）
function cupState(seed) {
  let s = structuredClone(joinClub(newSuccess(seed), newSuccess(seed).offers[0].id));
  s.hero.play.ab = s.hero.play.ab.map(() => 130); const d = s.hero.play.development; if (d) d.ceiling = d.ceiling.map(() => 200);
  while (s.phase === 'season') s = step(s).state;
  s = advanceYear(s);
  s.hero.nt = nt0({ cup: { id: 'u20wc', season: s.season - 1, team: 'u20', first: 0, res: [], done: 0 } });
  s.hero.focus = null; s.hero.play.cond.fatigue = 0;
  return s;
}
await test('大会: 経験が成長の貯め（bank）に入り、遠征の疲労は最初の試合だけ。簡易で進めても入る', () => {
  const s = cupState(15), on = ntCupSkip(s), off = withExp({ match: 0, travel: 0 }, () => ntCupSkip(s));
  assert.ok(on.hero.bank.reduce((n, v) => n + v, 0) >= off.hero.bank.reduce((n, v) => n + v, 0));
  assert.ok(on.hero.play.cond.fatigue >= off.hero.play.cond.fatigue); ok(on);
  const p = prepareNtCupMatch(s), r = runMatch(p);
  if (!(p.ntCup.ko && r.score[0] === r.score[1] && !r.pk)) {
    const t = ntCupPlay(s, r), f = t.hero.play.cond.fatigue;
    assert.equal(f - withExp({ travel: 0 }, () => ntCupPlay(s, r).hero.play.cond.fatigue), NT_EXP.travel);
  }
});
await test('大会中の負傷: 主人公が試合中に怪我をすると大会はそこで終わり（辞退）、怪我が付き、成績に負傷離脱が残る', () => {
  const s = cupState(16), p = prepareNtCupMatch(s), r = runMatch(p), slot = p.input.teams[0].players.findIndex((x) => x.id === HERO_ID);
  assert.ok(slot >= 0);
  if (p.ntCup.ko && r.score[0] === r.score[1] && !r.pk) r.pk = [4, 3];
  const hurt = { ...r, replay: { ...r.replay, events: [[100, EV.INJURY, 0, slot, 1, 1], ...r.replay.events] } }; // 時刻順（後ろに足すと、交代のあとは別の選手の怪我になる）
  const t = ntCupPlay(s, hurt), c = t.hero.nt.cup;
  assert.equal(c.done, 1); assert.equal(c.hurt, 1); assert.equal(c.res.length, 1); assert.equal(t.hero.nt.cups.at(-1).h, 1);
  assert.ok(t.hero.play.cond.injury); ok(t);
  assert.equal(s.hero.nt.cup.res.length, 0); // 元の state は変えない
});
await test('移籍の見立て: 直近2季に呼ばれた最上位の代表の点。記録が無い・古い・呼ばれていないは 0', () => {
  const h = (nt) => ({ nt });
  assert.equal(ntRepute({}, 5), 0); assert.equal(ntRepute(h(nt0()), 5), 0);
  assert.equal(ntRepute(h(nt0({ log: [{ season: 5, team: 'u20' }] })), 5), NT_EXP.xfer.u20);
  assert.equal(ntRepute(h(nt0({ log: [{ season: 4, team: 'u23' }, { season: 5, team: 'u20' }] })), 5), NT_EXP.xfer.u23);
  assert.equal(ntRepute(h(nt0({ log: [{ season: 3, team: 'a' }] })), 5), 0);
  assert.equal(ntRepute(h(nt0({ cups: [{ season: 5, team: 'a' }] })), 5), NT_EXP.xfer.a);
  assert.equal(ntRepute(h(nt0({ cup: { season: 5, team: 'u23' } })), 5), NT_EXP.xfer.u23);
});
await test('保存の検査: 負傷離脱の印（hurt・h）の形', () => {
  const s = cupState(17), t = structuredClone(s); t.hero.nt.cup.hurt = 1; ok(t);
  t.hero.nt.cup.hurt = 2; assert.notDeepEqual(checkSuccess(t), []);
});
console.log(`successNtExp: ${passed} 件 OK`);
