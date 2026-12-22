// B135: 自動選出は、代わりがいる限り本職と2列違う位置に置かない
import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {automaticLineup,slotPositions} from '../friendly.js';
import {primaryPosition} from '../players.js';

const LINE={GK:0,CB:1,LB:1,RB:1,DM:2,CM:2,AM:2,LW:3,RW:3,FW:3};
for(const level of ['weak','standard','strong'])for(let seed=100;seed<120;seed++){
  const state=newGame(seed,{pref:'kanagawa',schoolKind:'public',level}),slots=slotPositions('4-4-2'),ids=automaticLineup(state);
  assert.equal(new Set(ids).size,ids.length);
  ids.slice(0,11).forEach((id,i)=>{const pos=primaryPosition(state.persons[id]);assert.equal(pos==='GK',slots[i]==='GK');assert.ok(Math.abs(LINE[pos]-LINE[slots[i]])<2,`${level} ${seed} ${slots[i]}←${pos}`);});
}
console.log('OK 自動選出: 本職と2列違う先発なし（3段階×20校）');
