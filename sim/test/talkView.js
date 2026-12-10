// B22-3: 通知優先・長押し停止・話しかけと相談の枠・再読込・覗くの二重適用防止・履歴と週報（画面の表示データ）。
import assert from 'node:assert/strict';
import { advanceDay, eventsToday, nextEventDay } from '../advance.js';
import { checkState } from '../check.js';
import { homePeek, joinPeek, respondToTalk } from '../clubTalk.js';
import { ownPlayers } from '../players.js';
import { deserialize, serialize } from '../save.js';
import { newGame } from '../state.js';
import { TALK, selectTalkLine } from '../talk.js';
import { TALK_LINES, TALK_RESULTS } from '../../data/talkLines.js';
import { introLine, openTalks, peekView, resultView, talkHistory, talkView, weeklyTalkLine } from '../talkView.js';

const original = newGame(31), id = ownPlayers(original)[0].id;
const push = (state, topic, extra = {}) => {
  const copy = structuredClone(state), day = copy.clock.day, nid = extra.id ?? 't' + copy.inbox.length;
  copy.inbox.push({ id: nid, day, kind: 'talk', need: false, done: false,
    params: { player: id, topic, expires: day + TALK.expiresAfter, ...extra.params } });
  return { state: copy, id: nid };
};
const noticeOf = (state, nid) => state.inbox.find(e => e.id === nid);

// 長押し停止: 会話が届いた日は止まり、応じて完了したら止まらない。表示できない会話では止まらない。
// B115: 大事な話（ポジション争い）だけ止める。ほかの会話は止めない。
const imp = push(original, 'positionCompetition');
assert.ok(introLine(imp.state, noticeOf(imp.state, imp.id)), 'ポジション争いの文面が出る');
assert.equal(eventsToday(imp.state), true, '大事な話が届いた日は進行が止まる');
assert.equal(eventsToday(respondToTalk(imp.state, imp.id, 'watch').state), false, '応じたあとは止まらない');
const a = push(original, 'settlingIn');
assert.equal(eventsToday(a.state), false, '大事でない会話では止まらない（ホームに回す）');
const handled = respondToTalk(a.state, a.id, 'watch').state;
assert.equal(eventsToday(handled), false, '応じたあとは止まらない');
assert.ok(nextEventDay(original) === null || nextEventDay(original) > 0);
const broken = structuredClone(imp.state); noticeOf(broken, imp.id).params.player = 'absent';
assert.equal(eventsToday(broken), false, '選手が見つからない会話では止まらない');
const old = structuredClone(imp.state); old.clock.day += TALK.expiresAfter;
assert.equal(eventsToday(old), false, '期限切れの会話は止まらない');

// 表示データ: 台詞は文面データのキー、応じ方は話題の選択肢、無料と行動枠。
const view = talkView(a.state, noticeOf(a.state, a.id));
assert.ok(view.text.length > 0 && !/[{}]/.test(view.text), '差し込みが残らない');
assert.deepEqual(view.choices.map(c => c.id), ['encourage', 'watch']);
assert.ok(view.choices.every(c => !c.paid && !c.disabled), '話しかけは無料');
const consult = push(original, 'playingTime');
const cv = talkView(consult.state, noticeOf(consult.state, consult.id));
assert.deepEqual(cv.choices.map(c => [c.id, c.paid]), [['listen', true], ['encourage', true], ['challenge', true], ['watch', false]]);
const spent = respondToTalk(consult.state, consult.id, 'listen');
assert.deepEqual(spent.state.club.actions.slots, [{ kind: 'talk', target: id }], '相談の応答だけ枠を使う');
const second = push(spent.state, 'workload', { id: 'second' });
assert.ok(talkView(second.state, noticeOf(second.state, 'second')).choices.filter(c => c.paid).every(c => c.disabled), '枠を使ったあとの相談は選べない');
assert.throws(() => respondToTalk(second.state, 'second', 'listen'), /行動は使用済み/);
assert.equal(respondToTalk(second.state, 'second', 'watch').state.club.actions.slots.length, 1, '見守るは無料');
const freeLight = respondToTalk(a.state, a.id, 'encourage');
assert.deepEqual(freeLight.state.club.actions, a.state.club.actions, '話しかけは枠を消費しない');

// 結果の1行は性格×応じ方。効いた中身は言葉で。
const rv = resultView(a.state, noticeOf(a.state, a.id), 'encourage', freeLight.effect);
const type = Object.keys(TALK_RESULTS).find(t => TALK_RESULTS[t].encourage === rv.text);
assert.ok(type, '結果の文は文面データにある'); assert.ok(rv.note.includes('やる気'));
assert.equal(resultView(a.state, noticeOf(a.state, a.id), 'watch', {}).note, '');

// 再読込: 同じ状態から同じ表示。保存して読み直しても同じ。
const reload = deserialize(serialize(a.state));
assert.deepEqual(talkView(reload, noticeOf(reload, a.id)), view);
assert.equal(openTalks(reload).length, 1);
assert.equal(openTalks(handled).length, 0);

// 同じ選手・同じ話題の直近2回と重複しない（届いた順）。
const day0 = push(original, 'playingTime', { id: 'n0' }).state;
const mk = (state, nid, day) => { const c = structuredClone(state); c.clock.day = day;
  c.inbox.push({ id: nid, day, kind: 'talk', need: false, done: true, params: { player: id, topic: 'playingTime', expires: day + 3 } }); return c; };
let chain = day0; chain.inbox.find(e => e.id === 'n0').done = true;
chain = mk(chain, 'n1', 20); chain = mk(chain, 'n2', 40); chain = mk(chain, 'n3', 60);
const picked = ['n0', 'n1', 'n2', 'n3'].map(n => introLine(chain, noticeOf(chain, n)).template);
const lines = TALK_LINES.playingTime[Object.keys(TALK_LINES.playingTime).find(t => TALK_LINES.playingTime[t].includes(picked[0]))];
if (lines.length >= 3) assert.ok(new Set(picked.slice(0, 3)).size === 3 && picked[3] !== picked[2] && picked[3] !== picked[1]);
else for (let i = 1; i < picked.length; i++) assert.ok(picked[i] !== picked[i - 1] || lines.length === 1, '直前と同じ文を避ける');

// 覗く: 二重適用しない・再読込で同じ・欠ける値の候補は出さない。
const peekState = Array.from({ length: 28 }, (_, i) => ({ ...original, clock: { day: 35 + i } })).find(s => homePeek(s)?.canJoin);
assert.ok(peekState);
const pv = peekView(peekState);
assert.ok(pv && pv.canJoin && pv.lines.length === 2 && pv.lines.every(l => l.text && !/[{}]/.test(l.text)));
assert.deepEqual(peekView(deserialize(serialize(peekState))).lines.map(l => l.text), pv.lines.map(l => l.text));
const joined = joinPeek(peekState, pv.cand).state;
assert.equal(peekView(joined)?.canJoin ?? false, false, '間に入ったあとは再び入れない');
assert.throws(() => joinPeek(joined, pv.cand), /間に入れる会話がありません/);
assert.deepEqual(deserialize(serialize(joined)).club.talkLinks, joined.club.talkLinks);
assert.equal(selectTalkLine({ seed: 1, day: 1, speaker: 'x', peek: true, lines: [['{name}、頼む', 'ああ']], name: '' }), null, '1行でも値が欠ける覗きは候補にしない');

// 履歴（直近6件・新しい順）と週報の1行。
let hist = original;
for (let i = 0; i < 8; i++) { const n = push(hist, 'settlingIn', { id: 'h' + i, params: {} }); n.state.clock.day = i * 8;
  noticeOf(n.state, n.id).day = i * 8; noticeOf(n.state, n.id).params.expires = i * 8 + 3;
  hist = respondToTalk(n.state, n.id, i % 2 ? 'watch' : 'encourage').state; }
const list = talkHistory(hist.persons[id]);
assert.equal(list.length, 6); assert.ok(list[0].day > list.at(-1).day);
assert.deepEqual(list.map(h => h.topic), Array(6).fill('1年の馴染み'));
const week = structuredClone(handled); week.clock.day = 10;
week.persons[id].play.talk = { hist: [[6, 'playingTime', 'listen'], [8, 'workload', 'watch'], [2, 'afterMatch', 'encourage']] };
const [p1, p2] = ownPlayers(week).slice(1, 3).map(p => p.id);
week.club.talkLinks = { [[p1, p2].sort().join('|')]: 9 };
const line = weeklyTalkLine(week, { day: 10 });
assert.ok(line.includes('1回') && line.includes('出場機会') && !line.includes('疲れ') && line.includes('連携が少し深まった'), line);
assert.equal(weeklyTalkLine(original, { day: 10 }), null);
assert.deepEqual(checkState(hist), []);

// 日進行で届いた会話が表示できる（長押しは届いた日に止まる）。
let run = original, stoppedOnTalk = false;
for (let d = 0; d < 60 && !stoppedOnTalk; d++) {
  const step = advanceDay(run); run = step.state;
  const todays = run.inbox.filter(n => n.kind === 'talk' && n.day === run.clock.day);
  if (todays.length) { stoppedOnTalk = step.stop && !!talkView(run, todays[0]); break; }
}
assert.ok(stoppedOnTalk, '届いた日に stop が立ち、表示データが作れる');
console.log('OK 部員との交流の画面: 長押し停止・枠・再読込・覗く二重適用・履歴・週報');
