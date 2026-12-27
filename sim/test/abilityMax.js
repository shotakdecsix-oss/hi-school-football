// 調子の上乗せで能力が 20 を超えても試合入力が通る（2026-12-26）。
import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {baseSetup,prepareFriendly,validMatchInput,ABILITY_MAX} from '../friendly.js';
import {createMatch,run} from '../../engine/match.js';
const s=newGame(20261226),input=prepareFriendly(s,baseSetup(s)).input;
const set=v=>{const x=structuredClone(input);x.teams[0].players[5].ab[0]=v;return x;};
assert.ok(validMatchInput(set(20.28)));
assert.ok(validMatchInput(set(ABILITY_MAX)));
assert.ok(!validMatchInput(set(ABILITY_MAX+.1)));
const m=createMatch(set(ABILITY_MAX));run(m,200);assert.equal(m.t,200);
console.log('OK 能力の上限');
