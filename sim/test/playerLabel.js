import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {conditionFactor} from '../training.js';
import {AB} from '../../engine/abil.js';
import {formArrow,formPercent} from '../../ui/playerLabel.js';

const s=newGame(42),p=s.persons[s.schools[s.ownSchool].roster[0]];
p.play.cond.fatigue=0;
const arrows=['⬇️','⬇️','↘️','➡️','↗️','⬆️','⬆️'];
p.play.cond.form=0;const base=conditionFactor(p,AB.PAS);
for(let form=-3;form<=3;form++){
  p.play.cond.form=form;
  assert.equal(formArrow(p),arrows[form+3]);
  assert.equal(formPercent(p),Math.round(100+form*20/3)); // 80〜120%（sim/condition.js）
  assert.ok(Math.abs(conditionFactor(p,AB.PAS)/base-(1+form*0.2/3))<1e-12);
}
assert.equal(formPercent({}),null);assert.equal(formArrow({}),'');
console.log('OK 調子の5種類の矢印・実際の試合能力倍率');
