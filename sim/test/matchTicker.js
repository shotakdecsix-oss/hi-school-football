// 進行の刻み（ui/matchTicker.js）と前半終了の停止。4モードの Worker を本物で動かし、速さを変えても、止めても、結果が同じことを見る。
import assert from 'node:assert/strict';
import { stepTicks, sendWatch, resumeLabel, HALF_STOPS, STEP_MS } from '../../ui/matchTicker.js';
import { newGame } from '../state.js';
import { baseSetup, prepareFriendly } from '../friendly.js';
import { newSuccess } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { prepareMatch as prepareSuccess } from '../success/match.js';
import { newPro } from '../pro/state.js';
import { prepareMatch as preparePro } from '../pro/match.js';
import { newNational, setSquad } from '../national/save.js';
import { beginCycle } from '../national/cycle.js';
import { autoCall } from '../national/squad.js';
import { prepareCycleMatch } from '../../ui/nationalPlay.js';
import { EV } from '../../engine/consts.js';

assert.equal(STEP_MS, 50);
assert.deepEqual([1, 2, 5, 10].map(stepTicks), [1, 2, 5, 10]); // ×n = 1回（50ms）に n tick（20tick=1秒）
assert.deepEqual([resumeLabel(0, false), resumeLabel(600, false), resumeLabel(54000, true)], ['試合開始', '再開', '後半へ']);

const waiting = new Map();
let serial = 0;
const before = globalThis.self;
globalThis.self = { postMessage: (m) => { const p = waiting.get(m.id); if (!p) return; waiting.delete(m.id); if (m.error) p.reject(new Error(m.error)); else p.resolve(m.value); } };
async function load(path) {
  self.onmessage = null;
  await import(path + '?matchTicker');
  const handle = self.onmessage;
  return (type, args = {}) => new Promise((resolve, reject) => { const id = ++serial; waiting.set(id, { resolve, reject }); handle({ data: { id, type, ...args } }); });
}
const hs = await load('../matchWorker.js'), success = await load('../../ui/successWorker.js'), pro = await load('../../ui/proWorker.js');

// speed で最後まで見る。前半終了で返事の stopped が HALF になる回数を数える
async function watch(send, speed, extra = {}) {
  let v, halves = 0;
  for (let i = 0; !v?.finished; i++) {
    assert.ok(i < 300000, '試合が終わらない');
    v = await sendWatch(send, speed, { stops: HALF_STOPS, trail: 0, ...extra });
    if (v.stopped === EV.HALF) { halves++; assert.equal(v.events.filter((e) => e[1] === EV.HALF).length, 1); }
  }
  return { halves, events: v.events, score: v.frame.score, shots: v.shots };
}
const state = newGame(842), input = prepareFriendly(state, baseSetup(state)).input;
const s = newSuccess(1), career = joinClub(s, s.offers[0].id);
let nt = newNational(2, { mode: 'history' });
nt = beginCycle(setSquad(nt, autoCall(nt.pool, 'friendly', { seed: nt.seed, key: '1:0' }), 'friendly'));
const modes = [
  ['高校', hs, async () => hs('start', { input }), { chanceSpeed: 2 }],
  ['サクセス', success, async () => success('live', { prepared: prepareSuccess(career), play: false }), {}],
  ['J', pro, async () => pro('open', { prepared: preparePro(newPro(7, { clubName: '試験FC' })) }), {}],
  ['代表', pro, async () => pro('open', { prepared: prepareCycleMatch(nt) }), {}],
];
for (const [name, send, open, extra] of modes) {
  await open(); const slow = await watch(send, 30, extra);
  await open(); const fast = await watch(send, 600, extra);
  assert.equal(slow.halves, 1, `${name}: 前半終了で1回止まる`);
  assert.equal(fast.halves, 1, `${name}: 前半終了で1回止まる`);
  assert.deepEqual(fast, slow, `${name}: ×30 と ×600 で試合が違う`);
  console.log(`OK ${name}: 前半終了で1回停止・×30 と ×600 が同じ（${slow.score.join('-')}・シュート ${slow.shots.join('-')}）`);
}
globalThis.self = before;
