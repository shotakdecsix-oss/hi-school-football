// B115: 割り込みの出し方（大事な話だけポップアップ）が、保存済みの記録から毎回同じに決まること。
import assert from 'node:assert/strict';
import { advanceDay, eventsToday } from '../advance.js';
import { IMPORTANT_TALK, interruptMode } from '../interrupts.js';
import { ownPlayers } from '../players.js';
import { deserialize, serialize } from '../save.js';
import { newGame } from '../state.js';
import { TALK } from '../talk.js';
import { TOPIC_LABELS } from '../talkView.js';

const base = newGame(115), pid = ownPlayers(base)[0].id;
const state = structuredClone(base), day = state.clock.day;
for (const topic of Object.keys(TOPIC_LABELS))
  state.inbox.push({ id: 'b115-' + topic, day, kind: 'talk', need: false, done: false,
    params: { player: pid, topic, expires: day + TALK.expiresAfter } });
state.inbox.push({ id: 'b115-bd', day, kind: 'birthday', need: false, done: false, params: { players: [pid] } });

// 分け方: 大事な話はポジション争い・大一番の前だけ。誕生日はホーム。
const modes = s => Object.fromEntries(s.inbox.filter(e => interruptMode(e)).map(e => [e.id, interruptMode(e)]));
const m = modes(state);
for (const topic of Object.keys(TOPIC_LABELS))
  assert.equal(m['b115-' + topic], IMPORTANT_TALK.includes(topic) ? 'popup' : 'home', topic);
assert.equal(m['b115-bd'], 'home');
assert.equal(interruptMode({ kind: 'growth' }), null);

// 保存→読み込みで同じ分岐・同じ停止になる（毎回同じ）。
const restored = deserialize(serialize(state));
assert.deepEqual(modes(restored), m);
assert.deepEqual(modes(deserialize(serialize(restored))), m);
assert.equal(eventsToday(restored), eventsToday(state));

// 大事でない会話と誕生日だけなら長押し進行は止まらない。大事な話が1つあれば止まる。
const light = structuredClone(state);
light.inbox = light.inbox.filter(e => interruptMode(e) !== 'popup');
assert.equal(eventsToday(light), false, '大事でない会話・誕生日では止まらない');
assert.equal(eventsToday(state), true, '大事な話があれば止まる');
assert.equal(advanceDay(light).advanced, true);
console.log('OK B115 割り込みの出し方: 分け方・保存後も同じ・長押し停止');
