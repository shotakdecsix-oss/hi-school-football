import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {conditionFactor} from '../training.js';
import {AB} from '../../engine/abil.js';
import {formArrow,formPercent} from '../../ui/playerLabel.js';
import {commentary,EVENT} from '../matchSession.js';

const s=newGame(42),p=s.persons[s.schools[s.ownSchool].roster[0]];
p.play.cond.fatigue=0;
const arrows=['⬇️','⬇️','↘️','➡️','↗️','⬆️','⬆️'];
p.play.cond.form=0;const base=conditionFactor(p,AB.PAS);
for(let form=-3;form<=3;form++){
  p.play.cond.form=form;
  assert.equal(formArrow(p),arrows[form+3]);
  assert.equal(formPercent(p),100+form);
  assert.ok(Math.abs(conditionFactor(p,AB.PAS)/base-formPercent(p)/100)<1e-12);
}
assert.equal(formPercent({}),null);assert.equal(formArrow({}),'');
const players=Array.from({length:11},(_,i)=>({id:`a${i}`,name:`選手${i}`})),incoming={id:'b0',name:'控え'};
const input={teams:[{players,bench:[incoming]},{players,bench:[]}]};
const lines=commentary(input,[[0,EVENT.SHOT,0,0],[1,EVENT.SUB,0,0,0,1],[2,EVENT.SHOT,0,0]]);
assert.deepEqual(lines.map(x=>x.involved.map(y=>y.id)),[['a0'],['a0','b0'],['b0']]);
assert.equal(players[0].id,'a0');
console.log('OK 調子の5種類の矢印・実際の試合能力倍率');
