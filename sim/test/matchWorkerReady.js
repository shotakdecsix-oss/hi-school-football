// 試合ワーカー: 準備前に届いた最初の 'start' を失わず、最初のコマまで返すこと（高校監督の試合開始が止まった不具合 2026-12-03 の回帰試験）。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { newGame } from '../state.js';
import { createSeason, nextOwnMatch, prepareOfficial } from '../competitions.js';
import { baseSetup } from '../friendly.js';

const source = await readFile(new URL('../matchWorker.js', import.meta.url), 'utf8');
assert.ok(!/^\s*import\s/m.test(source), 'matchWorker.js は静的 import を持たない（受信口を先に開く）');

const world = createSeason(newGame(4)), fixture = nextOwnMatch(world), day = structuredClone(world);
day.clock.day = fixture.day;
const input = prepareOfficial(day, baseSetup(day), fixture.id).input;

const replies = new Map(), waiting = new Map();
globalThis.self = { postMessage(m) { replies.set(m.id, m); waiting.get(m.id)?.(m); } };
await import('../matchWorker.js');
assert.equal(typeof self.onmessage, 'function', '読み込み直後に受信口が開いている');
const ask = (msg) => new Promise((resolve) => { waiting.set(msg.id, resolve); self.onmessage({ data: msg }); });
// 準備を待たずに続けて送る（実機の MatchClient と同じ）
const [ping, start] = await Promise.all([ask({ id: 1, type: 'ping' }), ask({ id: 2, type: 'start', input: structuredClone(input), day: fixture.day })]);
assert.equal(ping.value, 1);
assert.ok(!start.error, start.error);
assert.ok(start.value?.frame && start.value.players, '最初のコマ（選手・時計）が返る');
const adv = await ask({ id: 3, type: 'advance', until: 20, stops: {} });
assert.ok(!adv.error && adv.value.frame.t >= 20, adv.error);
const bad = await ask({ id: 4, type: 'nope' });
assert.ok(bad.error, '不明な操作はエラーで返る');
console.log('matchWorkerReady ok');
