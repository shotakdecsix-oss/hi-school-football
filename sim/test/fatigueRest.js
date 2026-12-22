// B140: 試合前の疲労の警告と入れ替えの提案
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { baseSetup } from '../friendly.js';
import { fatigueSwaps, applyFatigueSwap, fatigueLevel } from '../fatigueRest.js';

const state = newGame(842), setup = baseSetup(state);
for (const id of setup.selection) state.persons[id].play.cond.fatigue = 10;
assert.deepEqual(fatigueSwaps(state, setup), [], '疲労がなければ出さない');
assert.deepEqual([fatigueLevel(10), fatigueLevel(50), fatigueLevel(70)], ['', 'mid', 'high']);
for (const id of setup.selection.slice(0, 11)) state.persons[id].play.cond.fatigue = 90;
const rows = fatigueSwaps(state, setup);
assert.equal(rows.length, 11, '疲労大の先発を全部出す');
const picks = rows.filter(r => r.inId);
assert.ok(picks.length > 0, '代わりの控えがある');
assert.equal(new Set(picks.map(r => r.inId)).size, picks.length, '控えは一人一回');
const next = applyFatigueSwap(setup, picks[0]);
assert.equal(next.selection[picks[0].slot], picks[0].inId);
assert.equal(next.selection[picks[0].bench], picks[0].outId);
assert.equal(setup.selection[picks[0].slot], picks[0].outId, '元の指定は変えない');
assert.equal(fatigueSwaps(state, setup, () => false).filter(r => r.inId).length, 0, '出場できない控えは出さない');
console.log(`OK 試合前の疲労の警告（提案 ${picks.length}人）`);
