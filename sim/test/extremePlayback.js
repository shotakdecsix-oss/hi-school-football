import assert from 'node:assert/strict';
import { createMatch, digestMatch, run } from '../../engine/match.js';
import { XT_BASE, XT_CAP } from '../../engine/extreme.js';
import { sampleInput } from '../../engine/sample.js';
import { COMBOS } from '../../data/combos.js';
import { RULES } from '../../data/rules.js';
import { dayFromDate } from '../clock.js';
import { matchRecord, replayInput, validExtremeRecap } from '../friendly.js';
import { MatchSession, EVENT, extremeUnlock } from '../matchSession.js';
import { MatchPlayback } from '../matchPlayback.js';
import { seedWhere } from './seedSearch.js';

const beforeUnlock = dayFromDate(2027, 9, 30), afterUnlock = dayFromDate(2027, 10, 1);
assert.deepEqual(extremeUnlock(beforeUnlock), [false, true]);
assert.deepEqual(extremeUnlock(afterUnlock), [true, true]);

const comboTraits = [...new Set(COMBOS.flatMap(c => [c.a, c.b]))];
function matchInput(seed) {
  const input = sampleInput(seed, { rules: RULES.interhigh });
  for (const team of input.teams) {
    team.bench = team.bench.slice(0, 7);
    const players = [...team.players, ...team.bench];
    for (const [i, p] of players.entries()) Object.assign(p, { name: p.id, no: i + 1, fam: .99,
      ...(i > 0 ? { traits: [comboTraits[(2 * i) % comboTraits.length], comboTraits[(2 * i + 1) % comboTraits.length]] } : {}) });
    team.link = players.flatMap((p, i) => players.slice(i + 1).map(q => [p.id, q.id, .95]));
  }
  return input;
}

const alsoC = e => e.k === 0 && e.kind === 'TC' && e.n <= XT_CAP && e.beaten >= XT_BASE.beaten && e.xg >= XT_BASE.xg;
let reference;
const seed = seedWhere(100001, n => {
  const session = new MatchSession(matchInput(n), {day: afterUnlock});
  session.advance(Infinity);
  reference = session.result();
  return reference.extreme.slice(1).some(alsoC);
}, {label: '先行する認定があり、Cでも成立するTC場面'});
const input = matchInput(seed);
const scene = reference.extreme.slice(1).find(alsoC);

const plain = createMatch(input);
run(plain);
assert.equal(reference.check, digestMatch(plain), '認定の有無で結果は同じ');
assert.deepEqual(reference.events, plain.log);

const session = new MatchSession(input, {day: afterUnlock}), playback = new MatchPlayback(session);
const advance = (until, observe = false) => playback.advance({until, observe});
const first = advance(scene.start - 1);
assert.equal(first.scoutTiming.count, 0, '早送りでは先読みしない');
const seen = advance(scene.start, true);
assert.equal(seen.extremeActive, 'special', '開始tickからTCの表示');
assert.equal(seen.extreme, undefined, '観戦中に詳細を渡さない');
assert.ok(seen.scoutTiming.count && seen.scoutTiming.total >= seen.scoutTiming.max);
const before = playback.intervene('tactics', {tactics: {tempo: -1}});
const queued = playback.intervene('sub', {slot: 5, bench: 1});
assert.equal(before.pendingActions, 1);
assert.equal(queued.pendingActions, 2);
assert.deepEqual(queued.input.changes, []);
const onShot = playback.advance({speed: 1, chanceSpeed: 1, target: scene.start + 1, observe: true});
assert.equal(onShot.frame.t, scene.start + 1);
assert.equal(onShot.pendingActions, 2, 'チャンス低速でも保留中');
const done = advance(Infinity);
assert.equal(done.scoutTiming.count, onShot.scoutTiming.count, '終了まででは先読みを再開しない');
assert.equal(done.pendingActions, 0);
const result = session.result();
assert.equal(result.input.changes[0].t, scene.shot + 1);
assert.equal(result.input.changes[1].t, scene.shot + 2, 'シュート後に交代を予約する');
assert.ok(result.events.some(e => e[1] === EVENT.SUB && e[5] === 1));
assert.deepEqual(result.extreme.filter(e => e.shot <= scene.shot), reference.extreme.filter(e => e.shot <= scene.shot), '交代による作り直しでも認定が残る');

const record = {day: afterUnlock, own: JSON.parse(JSON.stringify(matchRecord(result)))};
assert.ok(validExtremeRecap(record.own.extreme));
assert.deepEqual(record.own.extreme, result.extreme);
const playbackInput = replayInput(record);
assert.equal(playbackInput.unlockT, undefined, '解禁はエンジンの入力・保存項目に入れない');
const replay = new MatchSession(playbackInput, {day: record.day});
replay.advance(Infinity);
assert.equal(replay.result().check, result.check, '操作のある試合も再生で一致');
assert.deepEqual(replay.result().extreme, result.extreme, '認定も再生で一致');

const watched = new MatchSession(input, {day: afterUnlock}), next = new MatchPlayback(watched);
const aimed = next.advance({until: scene.start, observe: true});
next.intervene('tactics', {tactics: {tempo: -1}});
next.intervene('sub', {slot: 5, bench: 1});
const resumed = next.advance({until: scene.shot + 1, observe: true});
assert.equal(resumed.pendingActions, 0);
assert.equal(resumed.scoutTiming.count, aimed.scoutTiming.count + 3, '到達時と各操作の反映後に先読みを更新');
next.advance({until: Infinity});
assert.equal(watched.result().check, result.check, '観戦を続けても早送りしても一致');
assert.deepEqual(watched.result().extreme, result.extreme);

const lockedSession = new MatchSession(input, {day: beforeUnlock});
const lockedPlayback = new MatchPlayback(lockedSession);
const seenLocked = lockedPlayback.advance({until: scene.start, observe: true});
assert.equal(seenLocked.extremeActive, 'active', '先読みでも解禁前の自校はCだけ');
lockedPlayback.advance({until: Infinity});
const locked = lockedSession.result();
assert.equal(locked.check, reference.check);
assert.ok(locked.extreme.filter(e => e.k === 0).every(e => e.kind === 'C'));
assert.ok(locked.extreme.some(e => e.k === 0 && e.shot === scene.shot && e.kind === 'C'));
assert.deepEqual(locked.extreme.filter(e => e.k === 1), reference.extreme.filter(e => e.k === 1), '相手校は初年度から判定');
const lockedRecord = {day: beforeUnlock, own: matchRecord(locked)};
const lockedReplay = new MatchSession(replayInput(lockedRecord), {day: lockedRecord.day});
lockedReplay.advance(Infinity);
assert.deepEqual(lockedReplay.result().extreme, locked.extreme);

console.log('OK 連携の認定・観戦・保留・早送り・記録再生');
