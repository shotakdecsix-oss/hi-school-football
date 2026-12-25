import assert from 'node:assert/strict';
import { advanceDay, eventsToday } from '../advance.js';
import { checkState } from '../check.js';
import { homePeek, joinPeek, respondToTalk } from '../clubTalk.js';
import { coachAction } from '../clubActivities.js';
import { famOf, linkOf, pairKey } from '../cohesion.js';
import { baseSetup, saveBaseSetup } from '../friendly.js';
import { ownPlayers } from '../players.js';
import { deserialize, serialize } from '../save.js';
import { newGame, SCHEMA_VERSION } from '../state.js';
import { TALK, TALK_TOPICS, peekDays, selectPeek, selectTalk, selectTalkLine, talkCandidates, talkEffect } from '../talk.js';

const activeFacts = { day: 20, weekStart: 14, recent: [], players: [{ id: 'a', grade: 1, daysSinceJoining: 20,
  recovered: true, afterMatch: 'goal', playingTime: 30, workload: 30, daysSinceFormation: 13, fam: .599, rival: true, starter: true }] };
const topics = facts => talkCandidates(facts).map(c => c.topic);
assert.deepEqual(topics(activeFacts), ['returnFromInjury', 'afterMatch', 'settlingIn', 'playingTime', 'workload', 'newFormation', 'positionCompetition']);
assert.deepEqual(topics({ ...activeFacts, matchIn: 2 }), ['afterMatch', 'beforeBigMatch', 'settlingIn']);
assert.deepEqual(topics({ ...activeFacts, matchIn: 1 }), ['afterMatch', 'settlingIn']);
assert.deepEqual(topics({ ...activeFacts, matchIn: 0 }), []);
assert.deepEqual(topics({ ...activeFacts, blocked: true }), []);
assert.deepEqual(topics({ ...activeFacts, recent: [{ day: 14, player: 'a', topic: 'newFormation' }] }), []);
assert.deepEqual(topics({ ...activeFacts, recent: [{ day: -7, player: 'a', topic: 'newFormation' }] }), // 選手の間隔の内
  []);
// 別の選手に出した話題は topicGap の間は出さない。出場機会とポジション争いは同じ中身なので一緒に外す。
const other = (day, topic) => topics({ ...activeFacts, recent: [{ day, player: 'b', topic }] });
assert.ok(!other(-7, 'newFormation').includes('newFormation'));
assert.ok(other(-8, 'newFormation').includes('newFormation'));
for (const topic of ['playingTime', 'positionCompetition']) {
  assert.ok(!other(13, topic).includes('playingTime') && !other(13, topic).includes('positionCompetition'));
  assert.ok(other(13, topic).includes('workload'));
}
assert.ok(!topics({ ...activeFacts, players: [{ ...activeFacts.players[0], fam: TALK.unfamiliar }] }).includes('newFormation'));
assert.ok(!topics({ ...activeFacts, players: [{ ...activeFacts.players[0], daysSinceFormation: TALK.formationDays }] }).includes('newFormation'));

const players = Array.from({ length: 16 }, (_, i) => ({ id: 'p' + i, playingTime: 50, rival: true }));
const recent = [];
for (let day = 0; day < 140; day++) {
  const weekStart = Math.floor(day / 7) * 7, facts = { day, weekStart, seed: 8, players, recent };
  const candidate = selectTalk(facts);
  assert.deepEqual(selectTalk({ ...facts, players: players.toReversed() }), candidate);
  if (!candidate) continue;
  assert.ok(!recent.some(e => e.player === candidate.player && day - e.day < TALK.playerGap ||
    e.topic === candidate.topic && day - e.day < TALK.topicGap));
  recent.push({ ...candidate, day });
  assert.equal(selectTalk(facts), null);
  assert.ok(recent.filter(e => e.day >= weekStart).length <= TALK.perWeek);
}
assert.ok(recent.length > 0);
const priorities = Array.from({ length: 16 }, (_, seed) => selectTalk({ ...activeFacts, seed })).filter(Boolean);
assert.ok(priorities.length > 0 && priorities.every(c => c.topic === 'returnFromInjury'));
assert.ok(Array.from({ length: 16 }, (_, seed) => selectTalk({ ...activeFacts, seed, matchIn: 2 })).filter(Boolean)
  .every(c => c.topic === 'beforeBigMatch'));

const lineFacts = { seed: 3, day: 2, speaker: 'a', name: '試験', grade: '1', position: 'GK',
  formation: '4-4-2', lines: ['{name} {grade} {position} {formation}', '{opponent}', '{unknown}'] };
assert.deepEqual(selectTalkLine(lineFacts), { template: lineFacts.lines[0], text: '試験 1 GK 4-4-2' });
assert.equal(selectTalkLine({ ...lineFacts, lines: ['{opponent}'] }), null);
assert.equal(selectTalkLine({ ...lineFacts, opponent: '相手', recent: [lineFacts.lines[0]] }).text, '相手');
assert.equal(selectTalkLine({ ...lineFacts, lines: [] }), null);
assert.deepEqual(selectTalkLine({ ...lineFacts, peek: true,
  lines: [['{name}', '{opponent}'], ['{name}', '{formation}']] }).text, ['試験', '4-4-2']);
for (let seed = 0; seed < 10; seed++) {
  const facts = { seed, weekStart: 7, practiceDays: [7, 8, 9, 10, 11, 12, 13] };
  const dates = peekDays(facts);
  assert.ok(dates.length >= TALK.peekMin && dates.length <= TALK.peekMax);
  assert.ok(dates.every(d => facts.practiceDays.includes(d)));
  assert.deepEqual(peekDays({ ...facts, practiceDays: facts.practiceDays.toReversed() }), dates);
  assert.deepEqual(peekDays({ ...facts, practiceDays: [] }), []);
  assert.deepEqual(peekDays({ ...facts, practiceDays: facts.practiceDays.filter(d => !dates.includes(d)) }), []);
}
assert.equal(selectPeek({ seed: 5, day: 10, pairs: [{ ids: ['b', 'a'], bothStart: true, link: .199 }] }).topic, 'newPair');
assert.equal(selectPeek({ seed: 5, day: 10, pairs: [{ ids: ['a', 'b'], bothStart: true, link: .2 }] }), null);

const types = ['competitive', 'careful', 'jolly', 'diligent', 'steady', 'leader'];
for (const personality of types) {
  for (const [topic, { choices, consultation }] of Object.entries(TALK_TOPICS)) {
    for (const choice of choices) {
      const fx = talkEffect({ topic, choice, personality, moraleRoom: 100, encouragement: 6, listening: 30,
        concernValue: 10, pair: { ids: ['a', 'b'], sameGrade: true, room: 1 }, familiarityRoom: 1 });
      if (choice === 'watch') assert.deepEqual(fx, {});
      if (fx.morale !== undefined) assert.ok(fx.morale >= 0 && fx.morale <= (consultation ? 6 : 5));
      if (fx.relief !== undefined) assert.ok(fx.relief >= 0 && fx.relief <= 10);
      if (fx.driveDays !== undefined) assert.ok([4, 7, 11].includes(fx.driveDays));
      if (fx.link) assert.ok(fx.link.gain > 0 && fx.link.gain <= .04);
      if (fx.fam !== undefined) assert.ok(fx.fam > 0 && fx.fam <= .02);
    }
  }
}
assert.equal(talkEffect({ topic: 'returnFromInjury', choice: 'challenge', personality: 'competitive' }).driveDays, 11);
assert.equal(talkEffect({ topic: 'returnFromInjury', choice: 'challenge', personality: 'careful' }).driveDays, 4);

const original = newGame(31);
assert.equal(original.meta.schemaVersion, SCHEMA_VERSION);
assert.equal(original.club.lineup.formationChangedDay, undefined);
assert.equal(original.club.talkLinks, undefined);
assert.ok(ownPlayers(original).every(p => p.play.talk === undefined));
const restored = deserialize(serialize(original));
assert.deepEqual(restored, original);
assert.deepEqual(advanceDay(restored), advanceDay(original));
const id = ownPlayers(original)[0].id;
const notice = (state, topic) => {
  const copy = structuredClone(state), day = copy.clock.day;
  copy.inbox.push({ id: 'talk-test', day, kind: 'talk', need: false, done: false,
    params: { player: id, topic, expires: day + TALK.expiresAfter } });
  return copy;
};
const light = notice(original, 'settlingIn');
assert.equal(eventsToday(light), false); // 会話は長押し進行を止めない
const reply = respondToTalk(light, 'talk-test', 'encourage');
assert.ok(reply.effect.morale > 0 && reply.effect.morale <= 5);
assert.equal(reply.state.persons[id].play.cond.form, light.persons[id].play.cond.form);
assert.deepEqual(reply.state.club.actions, light.club.actions);
assert.deepEqual(reply.state.persons[id].play.talk.hist, [[0, 'settlingIn', 'encourage']]);
assert.deepEqual(checkState(reply.state), []);
assert.throws(() => respondToTalk(reply.state, 'talk-test', 'encourage'), /会話がありません/);
assert.throws(() => coachAction(reply.state, 'meeting', id), /会話で励ましました/);
assert.throws(() => respondToTalk(coachAction(light, 'meeting', id), 'talk-test', 'encourage'), /効果が残っています/);
assert.deepEqual(respondToTalk(deserialize(serialize(light)), 'talk-test', 'encourage'), reply);
let expired = light;
for (let d = 0; d < TALK.expiresAfter; d++) expired = advanceDay(expired, { force: true }).state;
assert.equal(expired.inbox.find(e => e.id === 'talk-test').done, true);

let formation = saveBaseSetup(original, { ...baseSetup(original), formation: '4-3-3' });
assert.equal(formation.club.lineup.formationChangedDay, 0);
formation = saveBaseSetup({ ...formation, clock: { day: 2 } }, baseSetup(formation));
assert.equal(formation.club.lineup.formationChangedDay, 0);
formation = notice(formation, 'newFormation');
const watched = respondToTalk(formation, 'talk-test', 'watch');
assert.deepEqual(watched.effect, {});
assert.deepEqual(watched.state.club.actions, formation.club.actions);
const assigned = respondToTalk(formation, 'talk-test', 'assign');
assert.equal(assigned.state.club.actions.slots[0].kind, 'talk');
assert.ok(assigned.effect.fam > 0 && assigned.effect.fam <= .02);
assert.ok(Math.abs(famOf(assigned.state, id) - famOf(formation, id) - assigned.effect.fam) < 1e-9);
assert.deepEqual(checkState(assigned.state), []);
assert.deepEqual(deserialize(serialize(assigned.state)), assigned.state);
const badSlot = structuredClone(assigned.state);
badSlot.club.actions.slots[0].target = 'absent';
assert.ok(checkState(badSlot).includes('交流の行動枠が不正です'));
const badNotice = structuredClone(formation);
badNotice.inbox.at(-1).params.topic = 'unknown';
assert.ok(checkState(badNotice).includes('交流のお知らせが不正です'));

const peekState = Array.from({ length: 28 }, (_, i) => ({ ...original, clock: { day: 35 + i } }))
  .find(s => homePeek(s)?.canJoin);
assert.ok(peekState);
const peek = homePeek(peekState);
assert.deepEqual(homePeek(deserialize(serialize(peekState))), peek);
const joined = joinPeek(peekState, peek), key = pairKey(...peek.ids);
assert.equal(joined.state.club.talkLinks[key], peekState.clock.day);
assert.equal(linkOf(joined.state, ...peek.ids), joined.effect.link.gain);
assert.deepEqual(deserialize(serialize(joined.state)), joined.state);
assert.throws(() => joinPeek(joined.state, peek), /間に入れる会話がありません/);
const cool = structuredClone(peekState);
cool.club.talkLinks = { [key]: cool.clock.day - TALK.pairGap + 1 };
assert.equal(homePeek(cool).canJoin, false);
cool.club.talkLinks[key]--;
assert.equal(homePeek(cool).canJoin, true);

let advanced = original;
for (let day = 0; day < 30 && !advanced.inbox.some(n => n.kind === 'talk'); day++) advanced = advanceDay(advanced).state;
assert.ok(advanced.inbox.some(n => n.kind === 'talk'));
assert.deepEqual(checkState(advanced), []);
console.log('OK 部員との交流: 決定性・頻度・相性と上限・冷却・版21の保存・日進行');
