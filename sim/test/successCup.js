// サクセス B31: カップ戦（ルヴァン杯・天皇杯）。日程・組み合わせ・記録・保存・起用。特定のシードで起きる結果には頼らない。
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek, prepareMatch, runMatch, cupFixture } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { pack, serialize, deserialize } from '../success/save.js';
import { cupBracket, cupDraw, cupWon, cupResults } from '../success/cup.js';
import { CUPS, CUP_STAGES, CUP_FIELD, CUP_OFFSET, MATCH_OFFSET, ROUNDS, DAYS_PER_WEEK, TRAIN_DAYS } from '../success/consts.js';
import { ownIndex } from '../success/state.js';
import { HERO_ID } from '../success/player.js';
import { ENGINE_VERSION } from '../../engine/consts.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK successCup: ${name}`); passed++; }
const ok = (s) => assert.deepEqual(checkSuccess(s), []);
const joined = (seed) => joinClub(newSuccess(seed), newSuccess(seed).offers[0].id);
// 本戦は仮の結果（エンジンなし）。カップ戦の週は結果を渡さないと簡易の結果（主人公の出番なし）になる
function quick(s) {
  const p = prepareMatch(s);
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1], hero: { status: p.status, min: 0, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } });
}
// カップ戦の結果も仮にする（主人公は出ない）。score は [自クラブ, 相手]
function fakeCup(s, own = 1, opp = 0, pk = null) {
  const p = prepareMatch(s, { cup: true });
  if (p.simple) return runMatch(p); // 出られない週は簡易の結果
  return { season: p.season, round: p.round, plan: p.plan, score: [own, opp], ...(pk ? { pk } : {}), hero: { status: p.status, min: 0, stats: null, cues: [] }, judge: null, lateDefense: 0,
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } };
}
const season = (seed, cupResult) => {
  let s = joined(seed);
  const log = [];
  while (s.phase === 'season') {
    const p = prepareMatch(s), tie = cupFixture(s);
    const out = advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1], hero: { status: p.status, min: 0, stats: null, cues: [] },
      replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }, undefined, tie && cupResult ? cupResult(s) : undefined);
    if (out.cup) log.push(out.cup);
    s = out.state;
  }
  return { s, log };
};

await test('日程: 2つの大会の週は別・節の範囲内・週の3日目でリーグ戦（5日目）と重ならない・練習日と重ならない', () => {
  const weeks = Object.values(CUPS).flatMap((c) => c.weeks);
  assert.equal(new Set(weeks).size, weeks.length);
  for (const c of Object.values(CUPS)) {
    assert.equal(c.weeks.length, CUP_STAGES.length);
    assert.ok(c.weeks.every((w, i) => Number.isInteger(w) && w >= 0 && w < ROUNDS && (!i || w > c.weeks[i - 1])));
  }
  assert.ok(CUP_OFFSET >= 0 && CUP_OFFSET < DAYS_PER_WEEK && CUP_OFFSET !== MATCH_OFFSET && !TRAIN_DAYS.includes(CUP_OFFSET));
  assert.equal(CUP_FIELD, 2 ** CUP_STAGES.length);
});
await test('組み合わせ: 16クラブ・重複なし・自クラブが入る・毎回同じ・大会ごとに違う並び', () => {
  let differ = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const s = joined(seed), own = ownIndex(s);
    const a = cupDraw(s, 'levain'), b = cupDraw(s, 'emperor');
    assert.equal(new Set(a).size, CUP_FIELD); assert.ok(a.includes(own) && b.includes(own));
    assert.deepEqual(cupDraw(structuredClone(s), 'levain'), a);
    if (a.join() !== b.join()) differ++;
  }
  assert.ok(differ >= 30);
});
await test('トーナメント表: 自クラブの試合が済むまで先は組まない・他クラブの結果は毎回同じ・勝者が次の段階へ', () => {
  const s = joined(5), b = cupBracket(s, 'levain');
  assert.equal(b.stages.length, 1);
  assert.equal(b.stages[0].ties.length, CUP_FIELD / 2);
  assert.equal(b.next.stage, 0); assert.equal(b.next.week, CUPS.levain.weeks[0]);
  assert.deepEqual(cupBracket(structuredClone(s), 'levain'), b);
  const others = b.stages[0].ties.filter((t) => !t.own);
  assert.equal(others.length, CUP_FIELD / 2 - 1);
  for (const t of others) assert.ok(t.winner === t.home || t.winner === t.away);
  assert.equal(cupFixture(s), null); // 開幕前（1節目の週は 0）。ルヴァン杯の1回戦は第6節の週
});
await test('同点の勝敗: 90分で同点ならPK。PKの記録が無い簡易の結果は毎回同じ抽選', () => {
  const s = joined(6), tie = { cup: 'levain', stage: 0, home: 1, away: 2, isHome: true };
  assert.equal(cupWon(s, tie, [2, 1], null), true); assert.equal(cupWon(s, tie, [0, 1], null), false);
  assert.equal(cupWon(s, tie, [1, 1], [4, 3]), true); assert.equal(cupWon(s, tie, [1, 1], [3, 4]), false);
  const a = cupWon(s, tie, [1, 1], null);
  assert.equal(cupWon(structuredClone(s), tie, [1, 1], null), a);
  // ホーム・アウェーが入れ替わっても、同じクラブが勝つ
  assert.equal(cupWon(s, { ...tie, isHome: false }, [1, 1], null), !a);
});
await test('1季（仮の結果）: 大会ごとに段階が順に並ぶ・負けたら終わり・保存の検査を通る・週ごとに2試合が重ならない', () => {
  for (const seed of [11, 12, 13]) {
    for (const [name, cupResult] of [['勝ち続ける', (s) => fakeCup(s, 2, 0)], ['初戦で負ける', (s) => fakeCup(s, 0, 1)], ['PKで勝つ', (s) => fakeCup(s, 1, 1, [5, 4])]]) {
      const { s, log } = season(seed, cupResult);
      ok(s);
      for (const id of Object.keys(CUPS)) {
        const rec = s.cupMatches.filter((m) => m.cup === id);
        rec.forEach((m, i) => { assert.equal(m.stage, i); assert.equal(m.week, CUPS[id].weeks[i]); if (i) assert.ok(rec[i - 1].won); });
        // 出られない週（簡易の結果）は仮の結果を渡せないので、それ以外の試合だけ、渡した結果のとおりになる
        const given = rec.filter((m) => !m.simple);
        if (name === '勝ち続ける') assert.ok(given.every((m) => m.won));
        if (name === '初戦で負ける') assert.ok(given.every((m) => !m.won) && rec.every((m, i) => i === rec.length - 1 || m.won));
        assert.equal(cupBracket(s, id).champion, rec.length === CUP_STAGES.length && rec.every((m) => m.won));
        assert.equal(cupBracket(s, id).out, rec.length && !rec.at(-1).won ? rec.length - 1 : null);
      }
      assert.equal(log.length, s.cupMatches.length);
      const weeks = s.cupMatches.map((m) => m.week); assert.equal(new Set(weeks).size, weeks.length);
      assert.equal(cupResults(s).length, 2);
    }
  }
});
await test('出番なしのカップ戦: 評価・ゲージを動かさず、疲労などは週の更新に合流する', () => {
  let s = joined(21);
  while (!cupFixture(s)) s = quick(s).state;
  const before = structuredClone(s), out = quick(s);
  assert.ok(out.cup); assert.equal(out.cup.hero.min, 0); assert.equal(out.cup.report, null);
  assert.equal(out.cup.won, out.cup.score[0] > out.cup.score[1] || out.cup.score[0] === out.cup.score[1]);
  ok(out.state);
  assert.deepEqual(before, s); // 元の状態は変えない
});
await test('保存: 記録つきで保存→復元が一致し、続きも一致・記録の改ざん（週・段階・抜け・勝敗）は弾く', () => {
  let s = joined(31);
  while (s.cupMatches.length < 2 && s.phase === 'season') s = quick(s).state;
  assert.ok(s.cupMatches.length >= 1);
  const loaded = deserialize(serialize(s));
  assert.deepEqual(loaded, s);
  assert.deepEqual(quick(loaded).state, quick(s).state);
  const bad = (f) => { const t = structuredClone(s); f(t); return checkSuccess(t).length > 0; };
  assert.ok(bad((t) => { t.cupMatches[0].week += 1; }));
  assert.ok(bad((t) => { t.cupMatches[0].stage = 2; }));
  assert.ok(bad((t) => { t.cupMatches = []; }));
  assert.ok(bad((t) => { t.cupMatches[0].won = !t.cupMatches[0].won; if (t.cupMatches[0].score[0] === t.cupMatches[0].score[1]) t.cupMatches[0].pk = [1, 0]; }));
  assert.ok(bad((t) => { delete t.cupMatches; }));
  assert.throws(() => pack({ ...s, round: 3 }));
});
await test('先発の起用: ルヴァン杯は通常の先発11人の外の選手を多く使い、リーグ戦で出られない主人公が先発する週がある（天皇杯は通常と同じ）', () => {
  let changed = 0, gain = 0, benchWeeks = 0, emperorSame = 0, n = 0;
  const ids = (p) => p.lineups[0].starters.map((x) => x.id);
  for (let seed = 100; seed < 160; seed++) {
    let s = joined(seed);
    while (s.round < CUPS.levain.weeks[0]) s = quick(s).state;
    const league = prepareMatch(s), cup = prepareMatch(s, { cup: true }), base = new Set(ids(league));
    n++; changed += ids(cup).filter((id) => !base.has(id)).length;
    if (league.status !== 'start' && league.status !== 'injured') { benchWeeks++; if (cup.status === 'start') gain++; }
    while (s.round < CUPS.emperor.weeks[0]) s = quick(s).state;
    if (ids(prepareMatch(s)).join() === ids(prepareMatch(s, { cup: true })).join()) emperorSame++;
  }
  console.log(`  ルヴァン杯: 通常の先発から入れ替わった選手 平均 ${(changed / n).toFixed(1)}人・リーグ戦で先発でない週の主人公が先発 ${gain}/${benchWeeks}・天皇杯の先発11人がリーグ戦と同じ ${emperorSame}/${n}`);
  assert.ok(changed / n >= 2);
  assert.ok(gain > 0);
  assert.ok(emperorSame >= n * 0.9);
});
await test('エンジンでカップ戦: 規定（延長・PK）で動き、同点なら PK の勝者と記録が合う・保存の検査を通る', () => {
  let s = joined(41);
  while (s.round < CUPS.emperor.weeks[0]) s = quick(s).state;
  const prepared = prepareMatch(s, { cup: true });
  assert.equal(prepared.input.rules.ko, true); assert.equal(prepared.input.rules.et, CUPS.emperor.rules.et);
  const played = runMatch(prepared);
  assert.equal(played.round, s.round);
  if (!prepared.simple && played.score[0] === played.score[1]) assert.ok(played.pk && played.pk[0] !== played.pk[1]);
  const out = advanceWeek(s, undefined, undefined, played);
  assert.equal(out.cup.cup, 'emperor');
  assert.equal(out.cup.won, played.score[0] !== played.score[1] ? played.score[0] > played.score[1] : played.pk ? played.pk[0] > played.pk[1] : out.cup.won);
  ok(out.state);
  assert.throws(() => advanceWeek(s, undefined, undefined, { ...played, round: played.round + 1 }), /カップ戦の結果/);
  const other = quick(s); // 結果を渡さずに本戦だけ渡した週は簡易のカップ戦
  assert.ok(other.cup.simple || other.cup.hero.min === 0);
});
console.log(`successCup: ${passed} 件通過`);
