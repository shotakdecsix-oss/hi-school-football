import assert from 'node:assert/strict';
import { bracketPath } from '../../ui/cupBracket.js';
const node = (a, b, winner) => ({ sides: [{id:a}, {id:b}], winner });
assert.deepEqual(bracketPath([{nodes:[node('a','b','b'),node('c','d','c')]},{nodes:[node('b','c','c')]}], 'a'), [0,0]);
assert.deepEqual(bracketPath([{nodes:[node('a','b','a')]},{nodes:[node('a','c',null)]}], 'a'), [0,0]);
assert.deepEqual(bracketPath([{nodes:undefined},{nodes:[node('a','b','a')]}], 'a'), [-1,0]);
assert.deepEqual(bracketPath([{nodes:[node('a','b','a')]}], 'z'), [-1]);
console.log('OK 大会表 自チームの山・敗退後・途中登場');
