// 女性マネージャーの段階的な効果（sim/managerPerks.js）。
import assert from 'node:assert/strict';
import {activeManagers,careRecovery,careInjury,freeOpponentScout,supportGain,scoutGain,discoverRate} from '../managerPerks.js';
const at=(n,active=true)=>({club:{fmgr:n?{day:0,n}:null,finance:{active}}});
const row=s=>[activeManagers(s),careRecovery(s),careInjury(s),freeOpponentScout(s),supportGain(s),scoutGain(s),discoverRate(s)];
assert.deepEqual(row(at(0)),[0,0,1,false,1,25,35]);
assert.deepEqual(row(at(1)),[1,4,.8,false,1,34,35]);
assert.deepEqual(row(at(2)),[2,4,.8,true,1,50,35]);
assert.deepEqual(row(at(3)),[3,4,.8,true,1.05,100,50]);
assert.deepEqual(row(at(3,false)),row(at(0))); // 費用が払えない月は止まる
console.log('OK マネージャーの段階効果');
