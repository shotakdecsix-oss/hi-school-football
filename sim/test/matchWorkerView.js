// 観戦の計算（Worker）と、共通の試合演出（ui/matchEffects.js）のつなぎ目。本物の Worker と consume を Node で動かす。
// 代表・Jリーグはキックオフから試合終了まで、画面（proMatch.js）と同じ順（watch → consume）で流す。試合の結果には触らない。
import assert from 'node:assert/strict';
import {h, render} from '../../ui/vendor/preact-htm.js';
import {useMatchEffects} from '../../ui/matchEffects.js';
import {newGame} from '../state.js';
import {baseSetup, prepareFriendly} from '../friendly.js';
import {newSuccess} from '../success/state.js';
import {joinClub} from './successJoin.js';
import {prepareMatch as prepareSuccess} from '../success/match.js';
import {newPro} from '../pro/state.js';
import {prepareMatch as preparePro, runMatch} from '../pro/match.js';
import {ownPlayers} from '../players.js';
import {newNational, setSquad} from '../national/save.js';
import {beginCycle} from '../national/cycle.js';
import {autoCall} from '../national/squad.js';
import {prepareCycleMatch} from '../../ui/nationalPlay.js';
import {EV} from '../../engine/consts.js';

// Worker を読み込み、画面と同じ形（{id, type, ...}）で呼べるようにする。返事の受け口は全 Worker で1つ（id で分ける）
const waiting = new Map();
let serial = 0;
globalThis.self = {postMessage: (m) => {
  const p = waiting.get(m.id);
  if (!p) return;
  waiting.delete(m.id);
  if (m.error) p.reject(new Error(m.error)); else p.resolve(m.value);
}};
async function load(path) {
  self.onmessage = null;
  await import(path + '?matchWorkerView'); // 他の試験が読み込み済みでも、別の実体を読んで受け口を取る
  const handle = self.onmessage;
  return (type, args = {}) => new Promise((resolve, reject) => {
    const id = ++serial;
    waiting.set(id, {resolve, reject});
    handle({data: {id, type, ...args}});
  });
}
const workers = {
  高校: await load('../matchWorker.js'),
  サクセス: await load('../../ui/successWorker.js'),
  代表とJ: await load('../../ui/proWorker.js'),
};

// 本物の useMatchEffects を、何も描かない部品の中で取り出す（DOM は使わない。render が document と比べるので、空のものを一時だけ置く）
const fakeRender = (node, root) => {
  globalThis.document ??= {};
  render(node, root);
  delete globalThis.document;
};
function mountEffects() {
  let effects;
  const root = {nodeType: 1, childNodes: [], firstChild: null};
  fakeRender(h(() => { effects = useMatchEffects(); return null; }, {}), root);
  return {get: () => effects, close: () => fakeRender(null, root)};
}

// 共通の演出が読む項目
const NEEDED = ['frame', 'events', 'input', 'finished', 'shots', 'cues'];
// 決定機の先読み（coming）が届くまで観戦を進める。項目がそろっていることも毎回確かめる
async function checkView(name, send, first) {
  let v = first, coming = false;
  for (let i = 0; i < 20000 && !coming && !v.finished; i++) {
    v = await send();
    const missing = NEEDED.filter((k) => v[k] === undefined);
    assert.deepEqual(missing, [], `${name}: Worker の返事に無い項目`);
    coming = !!v.coming;
  }
  assert.ok(coming, `${name}: 決定機の先読み（coming）が画面に届かない`);
}

// 高校
{
  const state = newGame(842), input = prepareFriendly(state, baseSetup(state)).input;
  const first = await workers.高校('start', {input});
  await checkView('高校', () => workers.高校('watch', {speed: 10, chanceSpeed: 2, observe: true, stops: {}, trail: 0}), first);
}
// サクセス
{
  const s = newSuccess(1), state = joinClub(s, s.offers[0].id);
  const first = await workers.サクセス('live', {prepared: prepareSuccess(state), play: false});
  await checkView('サクセス', () => workers.サクセス('watch', {speed: 10, trail: 0}), first);
}

// 代表・J: キックオフから試合終了まで
async function watchAll(name, prepared, speed) {
  const send = workers.代表とJ, effects = mountEffects();
  let v = await send('open', {prepared}), seen = 0;
  const kinds = new Set();
  const persons = Object.fromEntries(prepared.rosters[0].map((p) => [p.id, p])), names = ['自校', prepared.opponent];
  for (let i = 0; !v.finished; i++) {
    assert.ok(i < 20000, `${name}: 試合が終わらない`);
    v = await send('watch', {speed, trail: 16});
    const missing = NEEDED.filter((k) => v[k] === undefined);
    assert.deepEqual(missing, [], `${name}: Worker の返事に無い項目`);
    effects.get().consume(v, {from: seen, speed, persons, names});
    seen = v.events.length;
    await null;
    for (const s of effects.get().fx.queue) kinds.add(s.kind);
    // 画面の演出は時間で消えるので、ここでは毎回消して順番待ちを空ける
    if (effects.get().fx.queue.length) { effects.get().fx.clear(); await null; }
  }
  assert.ok(v.events.some((e) => e[1] === EV.HALF), `${name}: ハーフタイムが無い`);
  const result = await send('result');
  assert.deepEqual(result, runMatch(prepared), `${name}: 観戦と「結果だけ」で結果が違う`);
  effects.close();
  for (const k of ['ht', 'ft']) assert.ok(kinds.has(k), `${name}: ${k} の演出が出ていない`);
  return {kinds, subs: v.events.filter((e) => e[1] === EV.SUB).length};
}

// 代表: 初戦を ×30。この種は、CPU の交代で試合を作り直した直後の決定機（先読みが消える所）を通る
{
  let s = newNational(2, {mode: 'history'});
  s = beginCycle(setSquad(s, autoCall(s.pool, 'friendly', {seed: s.seed, key: '1:0'}), 'friendly'));
  const r = await watchAll('代表', prepareCycleMatch(s), 30);
  assert.ok(r.subs > 0);
}
// Jリーグ: ×10（決定機・見せ場の帯も通る速さ）
{
  const school = newGame(63, {pref: 'kanagawa', schoolKind: 'public', level: 'strong'});
  const grads = ownPlayers(school).slice(0, 12).map((p) => p.id);
  for (const id of grads) {
    const p = school.persons[id];
    p.status = 'graduate'; p.school = null; p.grade = null; p.life.now = {kind: 'graduate', org: null, role: 'professionalFootball'};
    p.life.log.push([2026, 'graduation', {day: 0, school: school.ownSchool}]);
    school.schools[school.ownSchool].roster = school.schools[school.ownSchool].roster.filter((i) => i !== id);
    delete p.play.traitProgress;
    (school.archive.alumni ??= {})[id] = {grad: {year: 2026, score: 100, rank: 'S', role: 'professionalFootball', nr: 20, ab: [...p.play.ab]},
      cur: {age: 18, lv: 1, nt: 0, score: 100, role: 'professionalFootball', year: 2026}, log: [[2026, 1, 0, 100, '']]};
  }
  const r = await watchAll('Jリーグ', preparePro(newPro(7, {school, ids: grads, clubName: '試験FC'})), 10);
  assert.ok(r.kinds.has('chance'), 'Jリーグ: 決定機の演出が出ていない');
}
console.log('OK 観戦の Worker と試合演出（代表・J はキックオフから終了まで）');
delete globalThis.self;
