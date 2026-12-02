import assert from 'node:assert/strict';
import {
  TALK_LINES, TALK_CHOICES, TALK_RESULTS, PEEK_LINES, PEEK_CHOICES, formatTalkLine,
} from '../../data/talkLines.js';
import { PERSONALITY } from '../personality.js';
import { POSITIONS } from '../players.js';
import { FORMATIONS } from '../../data/formations.js';
import { REAL_SCHOOLS } from '../../data/real-schools.js';
import { COMMUNITY, J1, J2, J3, OVERSEAS_MID, OVERSEAS_TOP, OVERSEAS_GIANT } from '../../data/destinations.js';

const longest = labels => labels.reduce((max, label) => label.length > max.length ? label : max);
const display = {
  name: '架空選手表示名見本',
  grade: '1年',
  position: longest(POSITIONS),
  formation: longest(Object.keys(FORMATIONS)),
  opponent: longest(REAL_SCHOOLS.map(([name]) => name)),
};

const clubs = [...COMMUNITY, ...J1, ...J2, ...J3, ...OVERSEAS_MID, ...OVERSEAS_TOP, ...OVERSEAS_GIANT]
  .map(name => name.replace(/（[^）]*）$/, ''));
const people = ['三浦知良', '中田英寿', '三笘薫', '久保建英', '本田圭佑', 'リオネルメッシ', 'クリスティアーノロナウド'];
const slurs = ['ガイジ', 'キチガイ', '池沼', 'めくら', 'つんぼ', 'どもり', 'かたわ', '非国民'];
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu, '');
const forbidden = [...clubs, ...people, ...slurs].map(word => [word, normalize(word)]);
const usedKeys = new Set();

function checkLine(template, limit, label) {
  assert.equal(typeof template, 'string', label);
  assert.ok(template.trim() && !/[\r\n]/.test(template), label);
  const staticText = template.replace(/\{[a-z]+\}/g, '');
  assert.doesNotMatch(staticText, /[{}｛｝]/, `差し込みの記法: ${label}`);
  for (const [, key] of template.matchAll(/\{([a-z]+)\}/g)) {
    assert.ok(Object.hasOwn(display, key), `未定義の差し込み: ${label} {${key}}`);
    usedKeys.add(key);
    const missing = { ...display };
    delete missing[key];
    assert.equal(formatTalkLine(template, missing), null, `値が欠けた場合: ${label} {${key}}`);
  }
  const rendered = formatTalkLine(template, display);
  assert.equal(typeof rendered, 'string', label);
  assert.doesNotMatch(rendered, /[{}｛｝]/, label);
  assert.ok([...rendered].length <= limit, `${limit}字を超過: ${label}「${rendered}」`);
  const normalized = normalize(staticText);
  for (const [word, token] of forbidden) {
    assert.ok(!normalized.includes(token), `禁止語「${word}」: ${label}`);
  }
}

const topics = [
  'playingTime', 'workload', 'afterMatch', 'returnFromInjury',
  'beforeBigMatch', 'settlingIn', 'newFormation', 'positionCompetition',
];
const types = Object.keys(PERSONALITY);
const choices = ['listen', 'encourage', 'challenge', 'assign', 'watch'];
const peekTopics = ['newPair', 'sameGrade', 'upperLower', 'rivals'];
const checkKeys = (map, keys) => assert.deepEqual(Object.keys(map).sort(), [...keys].sort());

checkKeys(TALK_LINES, topics);
const intros = [];
for (const topic of topics) {
  checkKeys(TALK_LINES[topic], types);
  for (const type of types) {
    const lines = TALK_LINES[topic][type];
    assert.ok(Array.isArray(lines) && lines.length >= 2, `${topic}/${type}`);
    for (const line of lines) {
      checkLine(line, 40, `${topic}/${type}`);
      assert.ok((line.match(/[。！？](?=.+)/g) ?? []).length <= 1, `${topic}/${type}: ${line}`);
      intros.push(line);
    }
  }
}
assert.equal(new Set(intros).size, intros.length, '導入の重複');

checkKeys(TALK_CHOICES, choices);
for (const choice of choices) checkLine(TALK_CHOICES[choice], 15, choice);
checkKeys(TALK_RESULTS, types);
for (const type of types) {
  checkKeys(TALK_RESULTS[type], choices);
  for (const choice of choices) checkLine(TALK_RESULTS[type][choice], 30, `${type}/${choice}`);
}

checkKeys(PEEK_CHOICES, ['join', 'watch']);
for (const [choice, label] of Object.entries(PEEK_CHOICES)) checkLine(label, 15, choice);
checkKeys(PEEK_LINES, peekTopics);
for (const topic of peekTopics) {
  const scenes = PEEK_LINES[topic];
  assert.ok(Array.isArray(scenes) && scenes.length >= 5, topic);
  assert.equal(new Set(scenes.map(scene => JSON.stringify(scene))).size, scenes.length, topic);
  for (const scene of scenes) {
    assert.ok(Array.isArray(scene) && scene.length >= 2 && scene.length <= 4, topic);
    for (const line of scene) checkLine(line, 30, topic);
  }
}

assert.deepEqual(usedKeys, new Set(Object.keys(display)));
assert.equal(formatTalkLine('{name}と{opponent}', display), `${display.name}と${display.opponent}`);
for (const name of [undefined, null, 1, '', ' ']) assert.equal(formatTalkLine('{name}', { name }), null);
assert.equal(formatTalkLine('{name}', Object.create({ name: display.name })), null);
assert.equal(formatTalkLine('{name}', null), null);
assert.equal(formatTalkLine('{unknown}', { unknown: '表示' }), null);
assert.equal(formatTalkLine('差し込みなし。'), '差し込みなし。');

console.log('OK B22-1 部員との交流の文面');
