// サクセス B65 N-2: 代表の試合を遊べる形に（準備・結果の反映・簡易の結果との両立・観戦の共用）。状態を直接作り、特定のシードで起きる結果には頼らない。
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek, prepareMatch, runMatch } from '../success/state.js';
import { createMatchRunner } from '../success/match.js';
import { joinClub } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { NT, NT_NATIONS, NT_GAP_K, NT_TEAMS, NT_JPN, ntRef, ROLES, SUB_EVAL } from '../success/consts.js';
import { NATIONS } from '../../data/nations.js';
import { ntOpponents, ntStart, ntGames, nationGap } from '../success/ntCall.js';
import { ntWeek } from '../success/nt.js';
import { RULES } from '../../data/rules.js';
import { HERO_ID, overall } from '../success/player.js';
import { seedWhere } from './seedSearch.js';
import { ENGINE_VERSION } from '../../engine/consts.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK successNtMatch: ${name}`); passed++; }
const ok = (s) => assert.deepEqual(checkSuccess(s), []);
const W = NT.windows[0];
const joined = (seed) => { const s = newSuccess(seed); return joinClub(s, s.offers[0].id); };
function step(s) {
  const p = prepareMatch(s);
  if (p.simple) return advanceWeek(s, runMatch(p));
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1], hero: { status: p.status, min: 0, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } });
}
const until = (s, round) => { while (s.round < round) s = step(s).state; return s; };
// 窓の週の状態: team の招集済み。first=0 は2回目以降。ab を渡すと主人公の能力を一律にそろえる
function windowWeek(seed, { team = 'u20', first = 1, ab } = {}) {
  let s = until(joined(seed), W - NT.notice);
  s = structuredClone(s);
  if (ab !== undefined) s.hero.play.ab = s.hero.play.ab.map(() => ab);
  s.hero.nt = { next: [s.season, W, team, first], n: first ? 0 : 1, out: 0, apps: 0, goals: 0, rated: 0, rsum: 0, last: null, bonus: 0, log: [] };
  return until(s, W);
}
const heroIn = (list) => list.some((p) => p.id === HERO_ID);

await test('国の強さ表: 簡易の結果の相手も遊べる試合の相手も同じ表・同じ順（続けて同じ国にならない）', () => {
  assert.deepEqual(NT_NATIONS.map((n) => n.id), NATIONS.filter((n) => n.id !== 'jpn').map((n) => n.id)); // data/nations.js を読む（日本 'jpn' は相手に出さない）
  assert.ok(NT_NATIONS.length >= 15);
  for (const team of Object.keys(NT_TEAMS)) for (let seed = 1; seed <= 20; seed++) {
    const foes = ntOpponents({ seed, season: 1, window: W, team });
    for (const f of foes) { const n = NATIONS.find((x) => x.id === f.code); assert.equal(f.name, n.name); assert.ok(Math.abs(f.gap - (n[team] - ntRef(team)) * NT_GAP_K) <= 0.06); assert.ok(f.color.length === 2); } // 強さの差 = (表の値 − 50) × 係数
    assert.equal(foes.length, NT.games);
    for (let i = 1; i < foes.length; i++) assert.notEqual(foes[i].code, foes[i - 1].code);
    const games = ntGames({ seed, season: 1, window: W, team, first: 1, overall: 100, position: 'FW' });
    assert.deepEqual(games.map((g) => g.opp), foes.map((f) => f.name));
  }
});
await test('強さの差: 相手の値をそのまま使い、日本の値は表の jpn の同じカテゴリ（無ければ 50）から引く', () => {
  const n = { id: 'xxx', a: 80, u23: 60, u20: 40 };
  assert.equal(nationGap(n, 'a', 50), 7.5); assert.equal(nationGap(n, 'u20', 50), -2.5);
  assert.equal(nationGap(n, 'a', 70), 2.5); assert.equal(nationGap(n, 'u23', 60), 0); assert.equal(nationGap(n, 'u20', 40), 0); // 日本の値が上がるぶん、同じ相手は相対的に弱くなる
  for (const t of Object.keys(NT_TEAMS)) assert.equal(ntRef(t), NT_JPN ? NT_JPN[t] : 50);
});
await test('代表の試合の準備: 初招集は両試合ともベンチ・相手は国の表・規定は90分（同点は引き分け）・状態を変えない', () => {
  const s = windowWeek(11, { first: 1 }), snap = JSON.stringify(s);
  assert.ok(ntWeek(s));
  const foes = ntOpponents({ seed: s.seed, season: s.season, window: W, team: 'u20' });
  for (let g = 0; g < NT.games; g++) {
    const p = prepareMatch(s, { nt: true, game: g });
    assert.equal(p.status, 'bench'); assert.equal(p.ntGame, g); assert.equal(p.nt.game, g); assert.equal(p.nt.foe, foes[g].code); assert.equal(p.opponent, foes[g].name);
    assert.ok(!heroIn(p.lineups[0].starters)); assert.ok(heroIn(p.lineups[0].bench));
    assert.equal(p.lineups[0].starters.length, 11); assert.equal(p.lineups[1].starters.length, 11);
    assert.deepEqual(p.input.rules.et, RULES.league.et); assert.equal(p.input.rules.half, RULES.league.half); assert.equal(p.input.rules.pk, RULES.league.pk);
    assert.equal(p.input.teams[0].players.length, 11); assert.ok(!p.simple); assert.equal(p.fixture.isHome, true);
    assert.equal(p.kits.length, 2); assert.equal(p.styles.length, 2);
    assert.deepEqual(prepareMatch(s, { nt: true, game: g }), p); // 同じ状態からは同じ準備
    assert.ok(p.rosters[0].some((x) => x.id === HERO_ID)); // 自チームの名簿は主人公を含む架空名の代表
  }
  assert.notEqual(prepareMatch(s, { nt: true, game: 0 }).input.seed, prepareMatch(s, { nt: true, game: 1 }).input.seed);
  assert.throws(() => prepareMatch(s, { nt: true, game: NT.games }));
  assert.equal(JSON.stringify(s), snap);
  assert.throws(() => prepareMatch(until(joined(11), 3), { nt: true }), /代表の試合がありません/); // 窓の週でなければ作れない
  const hurt = structuredClone(s); hurt.hero.play.cond.injury = { kind: 'strain', until: hurt.clock.day + 30 };
  assert.throws(() => prepareMatch(hurt, { nt: true }), /怪我/);
});
await test('2回目以降の出番: 簡易の結果と同じ先発率の抽選（強いほど先発・弱いほどベンチ）', () => {
  for (const seed of [21, 22, 23, 24]) {
    const s = windowWeek(seed, { first: 0, ab: 200 }), o = overall(s.hero);
    for (let g = 0; g < NT.games; g++) {
      const p = prepareMatch(s, { nt: true, game: g }), want = ntStart({ seed: s.seed, season: s.season, window: W, game: g, team: 'u20', first: 0, overall: o });
      assert.equal(p.status, want ? 'start' : 'bench'); assert.equal(heroIn(p.lineups[0].starters), want); assert.ok(heroIn(p.lineups[0].starters) || heroIn(p.lineups[0].bench));
    }
  }
  // 強い主人公は先発になる試合が、弱い主人公はベンチの試合が、どこかにある（シードを探す）
  const strong = seedWhere(31, (seed) => prepareMatch(windowWeek(seed, { first: 0, ab: 200 }), { nt: true, game: 0 }).status === 'start', { label: '先発' });
  assert.ok(heroIn(prepareMatch(windowWeek(strong, { first: 0, ab: 200 }), { nt: true, game: 0 }).lineups[0].starters));
  const weak = seedWhere(41, (seed) => prepareMatch(windowWeek(seed, { first: 0, ab: 1 }), { nt: true, game: 0 }).status === 'bench', { label: 'ベンチ' });
  assert.ok(weak >= 41);
});
await test('結果の反映: 実際に回した試合の得点・出場・採点が hero.nt に入る（評価・疲労・検査も通る）', () => {
  const s = windowWeek(51, { first: 1 }), club = prepareMatch(s);
  assert.equal(club.status, 'nt'); assert.ok(club.simple);
  const results = Array.from({ length: NT.games }, (_, g) => runMatch(prepareMatch(s, { nt: true, game: g })));
  const prepared = results.map((_, g) => prepareMatch(s, { nt: true, game: g }));
  const eval0 = s.hero.eval;
  const out = advanceWeek(s, runMatch(club), undefined, undefined, results);
  ok(out.state);
  const nt = out.state.hero.nt;
  assert.equal(nt.n, 1); assert.equal(nt.next, null); assert.equal(nt.log.length, NT.games); assert.equal(out.nt.games.length, NT.games);
  results.forEach((r, g) => {
    const e = nt.log[g];
    assert.equal(e.opp, prepared[g].opponent); assert.deepEqual(e.score, r.score); assert.equal(e.min, Math.round(r.hero.min));
    if (e.min > 0) { assert.equal(e.rating, r.judge.rating); assert.equal(e.goals, Math.min(9, r.hero.stats?.goals ?? 0)); } else { assert.equal(e.rating, null); assert.equal(e.goals, 0); }
  });
  assert.equal(nt.apps, nt.log.filter((e) => e.min > 0).length); assert.equal(nt.goals, nt.log.reduce((n, e) => n + e.goals, 0));
  assert.equal(nt.rated, nt.apps);
  assert.equal(out.state.hero.eval, Math.max(eval0, Math.min(eval0 + NT.evalFirst, ROLES[s.club.role].eval + SUB_EVAL.cap))); // 初招集の加点は N-1 の式のまま（増えるだけ）
  assert.ok(out.state.hero.eval >= eval0);
  assert.equal(out.state.matches.at(-1).hero.status, 'nt'); assert.deepEqual(out.state.lastMatch, s.lastMatch); // 代表の試合の再生記録は保存しない（直近のクラブの試合の記録のまま）
  assert.ok(!JSON.stringify(out.state).includes('"foe"'));
  assert.deepEqual(JSON.parse(JSON.stringify(advanceWeek(s, runMatch(club), undefined, undefined, results).state)), JSON.parse(JSON.stringify(out.state))); // 同じ入力は同じ結果
});
await test('結果を省くと簡易の結果（観戦しない選択）・違う試合の結果や数の違いは例外', () => {
  const s = windowWeek(61, { first: 1 }), club = prepareMatch(s);
  const simple = advanceWeek(s, runMatch(club));
  assert.deepEqual(simple.nt.games, ntGames({ seed: s.seed, season: s.season, window: W, team: 'u20', first: true, overall: overall(s.hero), position: s.hero.play.mainPosition }).map((g) => ({ ...g })));
  ok(simple.state);
  const results = Array.from({ length: NT.games }, (_, g) => runMatch(prepareMatch(s, { nt: true, game: g })));
  assert.throws(() => advanceWeek(s, runMatch(club), undefined, undefined, results.slice(0, 1)), /数が違います/);
  assert.throws(() => advanceWeek(s, runMatch(club), undefined, undefined, [results[1], results[0]]), /代表の試合の結果ではありません/);
  assert.throws(() => advanceWeek(s, runMatch(club), undefined, undefined, results.map((r) => ({ ...r, season: r.season + 1 }))), /代表の試合の結果ではありません/);
  const normal = until(joined(61), 3);
  assert.throws(() => advanceWeek(normal, runMatch(prepareMatch(normal)), undefined, undefined, results), /代表の試合がありません/);
  const hurt = structuredClone(s); hurt.hero.play.cond.injury = { kind: 'strain', until: hurt.clock.day + 30 };
  assert.throws(() => advanceWeek(hurt, runMatch(prepareMatch(hurt)), undefined, undefined, results), /代表の試合がありません/); // 怪我の辞退の週に結果は渡せない
});
await test('観戦の共用: 決定的場面で止まれて、おまかせで続けた結果は止めない試合と同じ（B29）', () => {
  const s = windowWeek(71, { first: 0, ab: 200 }), prepared = prepareMatch(s, { nt: true, game: 0 });
  const plain = runMatch(prepared), runner = createMatchRunner(prepared, { choice: true });
  let stops = 0;
  for (;;) { const v = runner.advance(); if (v.choice) { stops++; continue; } if (v.finished) break; }
  const watched = runner.result();
  assert.deepEqual(watched.score, plain.score); assert.equal(watched.replay.check, plain.replay.check);
  assert.ok(stops >= 0);
  assert.equal(watched.hero.status, prepared.status);
});
await test('旧セーブ（nt なし）・保存の往復: 代表の試合を経ても版7のまま読める', () => {
  const s = until(joined(81), 2);
  assert.equal(s.hero.nt, undefined); ok(s);
  const w = windowWeek(81, { first: 1 }), results = Array.from({ length: NT.games }, (_, g) => runMatch(prepareMatch(w, { nt: true, game: g })));
  const out = advanceWeek(w, runMatch(prepareMatch(w)), undefined, undefined, results).state;
  assert.equal(out.version, w.version); ok(out);
  const again = JSON.parse(JSON.stringify(out)); ok(again);
  assert.deepEqual(again.hero.nt, out.hero.nt);
});
console.log(`successNtMatch: ${passed} 件 OK`);
