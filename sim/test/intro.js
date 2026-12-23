// 就任と主力紹介（ui/intro.js、B235）。実データから作るだけで状態を変えないこと。エンジンは回さない。
import assert from 'node:assert/strict';
import {newSeasonState,prepareStart,openState,changeState} from '../session.js';
import {chooseGoal} from '../coach.js';
import {PERSONALITY} from '../personality.js';
import {setCaptain} from '../captain.js';
import {introData,INTRO_MS} from '../../ui/intro.js';
import {INTRO_LINES} from '../../data/introLines.js';

assert.deepEqual(Object.keys(INTRO_LINES).sort(),Object.keys(PERSONALITY).sort());
assert.ok(INTRO_MS.reduce((a,b)=>a+b,0)<=45000,'自動の場面は45秒以内（目標を入れて60秒以内）');
for(const [seed,level,schoolKind] of [[1,'weak','public'],[2,'strong','private']]){
  const start={pref:'kanagawa',schoolKind,level,schoolName:''};await prepareStart(start);
  const state=openState(newSeasonState(seed,start)),before=JSON.stringify(state),data=introData(state);
  assert.equal(JSON.stringify(state),before);
  assert.equal(data.school.name,state.schools[state.ownSchool].name);
  assert.ok(data.school.count>0&&data.school.league&&data.school.pref);
  assert.equal(data.captain.title,'主将候補');assert.equal(data.captain.grade,3);
  assert.equal(data.stars.length,3);assert.ok(data.stars.every(c=>c.player.id!==data.captain.player.id&&c.line));
  assert.equal(data.goals.length,3);
  for(const g of data.goals)assert.equal(changeState(state,s=>chooseGoal(s,g.level)).club.coach.goal.label,g.label);
  const named=introData(setCaptain(state,data.stars[0].player.id));
  assert.equal(named.captain.title,'主将');assert.equal(named.captain.player.id,data.stars[0].player.id);
}
console.log('OK intro: 就任と主力紹介の内容（状態を変えない・目標は部の選択肢）');
