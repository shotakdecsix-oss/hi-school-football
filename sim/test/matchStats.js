import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { prepareFriendly, baseSetup, matchRecord } from '../friendly.js';
import { MatchSession } from '../matchSession.js';
import { createMatch, run, digestMatch } from '../../engine/match.js';
import { serialize, deserialize } from '../save.js';
import { checkState } from '../check.js';
import { completeFriendly } from '../friendly.js';
import { validMatchStats, expandStats, displayStats, compactOnTarget, STATS_MAX_BYTES } from '../matchStats.js';

const state = newGame(842), input = prepareFriendly(state, baseSetup(state)).input;
input.seed = 5; const min = n => n * 1200;

// 統計を取っても結果は変わらない（チェック値が、統計なしの素のエンジンと一致）
const plain = createMatch(structuredClone(input)); run(plain, Infinity);
const s1 = new MatchSession(input); const v = s1.advance(Infinity, {});
assert.ok(v.finished && v.stats, '終わった試合には stats が付く');
assert.equal(s1.result().check, digestMatch(plain), '統計の有無でチェック値が一致');
assert.equal(JSON.stringify(s1.result().stats), JSON.stringify(v.stats));
// 途中の view には付けない（計算を増やさない）
const s2 = new MatchSession(input); assert.equal(s2.advance(min(10), {}).stats, undefined);

// 要約: 形・大きさ・展開
const c = v.stats; assert.ok(validMatchStats(c, input));
const size = JSON.stringify(c).length; assert.ok(size < STATS_MAX_BYTES * .6, `大きさ ${size}`);
console.log('stats bytes', size);
const e = expandStats(JSON.parse(JSON.stringify(c)));
assert.equal(e.teams.length, 2); assert.ok(e.teams[0].players.length >= 11);
assert.ok(Math.abs(e.poss[0] + e.poss[1] - 1) < .02, '保持率の和は1');
for (const T of e.teams) {
  assert.equal(T.heat.length, 260);
  const heatSec = T.heat.reduce((a, b) => a + b, 0), playerSec = T.players.reduce((n, p) => n + p.min * 60, 0);
  assert.ok(Math.abs(heatSec - playerSec) / playerSec < .05, `ヒートマップの合計≒出場時間 ${heatSec} ${playerSec}`);
  assert.ok(T.players.every(p => p.heat && p.heat.length === 260));
  assert.ok(Math.abs(T.stats.dist - T.players.reduce((n, p) => n + p.dist, 0)) < T.players.length, '距離: チームの合計＝選手の和');
}
// 試合の記録に添える・読み込める。古い記録（stats なし）はそのまま
const rec = matchRecord(s1.result()); assert.ok(rec.stats && validMatchStats(rec.stats, input));
const old = { ...rec }; delete old.stats; assert.ok(validMatchStats(old.stats, input), 'stats なしは有効');
assert.ok(!validMatchStats({ ...rec.stats, v: 2 }, input)); assert.ok(!validMatchStats({ ...rec.stats, teams: [rec.stats.teams[0]] }, input));
{ const bad = structuredClone(rec.stats); bad.teams[0].p[0].id = 'nobody'; assert.ok(!validMatchStats(bad, input), '知らない選手'); }
{ const bad = structuredClone(rec.stats); bad.teams[0].heat.h = bad.teams[0].heat.h.slice(1); assert.ok(!validMatchStats(bad, input), 'ヒートマップの長さ'); }
{ const bad = structuredClone(rec.stats); bad.teams[0].p[0].v[0] = NaN; assert.ok(!validMatchStats(bad, input)); }
assert.deepEqual(JSON.parse(JSON.stringify(rec)).stats, rec.stats, 'JSONで往復できる');

// 交代で試合を作り直しても統計が続く（記録は変えるが、積算が消えない）
const s3 = new MatchSession(input); s3.advance(min(30), {});
s3.substitute(3, 0); s3.advance(Infinity, {});
const fin = s3.view().stats; const e3 = expandStats(fin);
assert.ok(e3.teams[0].stats.dist > 0 && e3.teams[0].players.length >= 12, '交代で入った選手の行がある');
const out = e3.teams[0].players.find(p => p.id === input.teams[0].players[3].id);
assert.ok(out && out.min > 15 && out.min < 45, '下がった選手の出場時間は交代まで ' + out?.min);
// 保存・読込・検査（自校の練習試合として保存）
{ const st = newGame(842), ses = prepareFriendly(st, baseSetup(st)), ms = new MatchSession(ses.input); ms.advance(Infinity, {});
  const done = completeFriendly(st, ses, ms.result()), loaded = deserialize(serialize(done)), own = Object.values(loaded.matches)[0].own;
  assert.deepEqual(checkState(loaded), []); assert.ok(own.stats && validMatchStats(own.stats, ses.input), '保存した記録に stats が残る');
  const noStats = structuredClone(done); delete Object.values(noStats.matches)[0].own.stats;
  assert.deepEqual(checkState(deserialize(serialize(noStats))), [], 'stats の無い古い記録も読める');
  const broken = structuredClone(done); Object.values(broken.matches)[0].own.stats.teams.pop();
  assert.ok(checkState(broken).length > 0, '壊れた stats は検査で見つかる'); }
// 試合中のスタッツパネル（liveStats）: 途中で何度取っても試合は変わらず、記録の再生でも同じ数字、終了時は最終の要約と一致
{ const a = new MatchSession(structuredClone(input)), b = new MatchSession(structuredClone(input));
  a.advance(min(30), {}); const mid1 = JSON.stringify(a.liveStats()); a.liveStats(); a.liveStats();
  b.advance(min(30), {}); assert.equal(JSON.stringify(b.liveStats()), mid1, '再生（同じ入力）で同じ数字・取り出しの回数に関係しない');
  assert.ok(validMatchStats(JSON.parse(mid1), input), '途中経過も保存形式と同じ形');
  const va = a.advance(Infinity, {}), vb = b.advance(Infinity, {});
  assert.equal(digestMatch(a.match), digestMatch(b.match), '途中で取っても結果は同じ');
  assert.equal(JSON.stringify(a.liveStats()), JSON.stringify(va.stats), '終了時は最終の要約と一致');
  assert.equal(JSON.stringify(va.stats), JSON.stringify(vb.stats));
  const e = expandStats(JSON.parse(mid1)); assert.ok(e.teams[0].players.length >= 11 && e.poss[0] > 0, '途中でも保持率・選手が出る'); }
// B132: 画面の枠内 = 相手のセーブ + 自分の得点（オウンゴール除く）。シュート数は超えない
{ const d = displayStats(expandStats(c));
  d.teams.forEach((T, k) => {
    const scored = T.players.reduce((n, p) => n + p.goals, 0), want = Math.min(T.stats.shots, scored + d.teams[1 - k].stats.saves);
    assert.equal(T.stats.sot, want); assert.equal(compactOnTarget(c, k), want);
    assert.ok(T.players.every(p => p.sot >= p.goals));
  });
  assert.equal(compactOnTarget({ teams: [{ s: { sot: 3 } }, { s: { sot: 6 } }] }, 1), 6, '項目の無い記録は sot のまま'); }
console.log('matchStats: ok');
