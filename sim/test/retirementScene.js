// 引退の日のアニメーション（ui/retirement.js）: 立ち位置と見た目の取り出し。状態は変えない。
import assert from 'node:assert/strict';
import {newSeasonState} from '../session.js';
import {retireSeniors} from '../generation.js';
import {retirementCast,retirementLayout} from '../../ui/retirement.js';

for(let n=1;n<=40;n++)for(const portrait of [false,true]){
  const {slots,captain,width,top}=retirementLayout(n,portrait);
  assert.equal(slots.length,n);
  assert.equal(slots[captain].y,Math.max(...slots.map(s=>s.y)),'主将は前の段');
  assert.equal(new Set(slots.map(s=>`${s.x},${s.y}`)).size,n,'同じ場所に立たない');
  const half=(portrait?width:844)/2;
  assert.ok(slots.every(s=>Math.abs(s.x-422)+30*s.scale<=half),`横にはみ出さない ${n} ${portrait}`);
  assert.ok(top>0||portrait,`縦にはみ出さない ${n}`);
}
const state=newSeasonState(20261223);
assert.ok(retireSeniors(state));
const report=state.inbox.findLast(e=>e.kind==='retirement'), before=JSON.stringify(state);
const cast=retirementCast(state,report);
assert.equal(cast.length,report.params.players.length);
const record=state.archive.retired[report.params.year];
for(const p of cast)assert.equal(record.nos[p.no],p.id,'引退時の背番号');
assert.equal(cast.filter(p=>p.captain).length,record.captain?1:0);
assert.equal(JSON.stringify(state),before,'状態を変えない');
console.log('OK retirementScene: layout, cast');
