// 選手詳細（代表・J 共通）: 能力の列が全32項目を1回ずつ出すこと。
import assert from 'node:assert/strict';
import {AB} from '../../engine/abil.js';
import {ABILITY_LABELS} from '../../ui/abilityLabels.js';
import {ABILITY_GROUPS} from '../../ui/playerDetail.js';

const keys=ABILITY_GROUPS.flatMap(([,k])=>k);
assert.deepEqual(keys,Object.keys(AB));assert.equal(keys.length,32);
assert.ok(keys.every(k=>ABILITY_LABELS[k]));
assert.deepEqual(ABILITY_GROUPS.map(([n,k])=>[n,k.length]),[['技術',10],['判断',10],['身体',7],['GK',5]]);
console.log('OK 選手詳細の能力32項目');
