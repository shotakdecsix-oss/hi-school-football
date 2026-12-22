import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {changeWeek,processTrainingDay,recordTrainingMatch,menuForDay} from '../training.js';
import {ownPlayers} from '../players.js';
import {baseSetup,prepareFriendly} from '../friendly.js';
import {MatchSession,EVENT} from '../matchSession.js';
import {createMatch,run,digestMatch} from '../../engine/match.js';
import {seedWhere} from './seedSearch.js';
const meanFatigue=s=>ownPlayers(s).reduce((a,p)=>a+p.play.cond.fatigue,0)/36;
const initial=newGame(91);
for(const p of ownPlayers(initial))p.play.cond.fatigue=40;
function simulate(menu,intensity,days=1,restDays=[]){
  let s=changeWeek(initial,Array.from({length:7},(_,i)=>({menu:restDays.includes(i)?'rest':menu,intensity})));
  for(let i=0;i<days;i++){s.clock.day++;processTrainingDay(s,s.clock.day-1);}
  return s;
}
assert.equal(meanFatigue(simulate('pass','normal')),46);
assert.equal(meanFatigue(simulate('pass','hard')),54);
assert.equal(meanFatigue(simulate('running','hard')),72);
assert.equal(meanFatigue(simulate('rest','normal')),8);
const hard=simulate('pass','hard',84),mixed=simulate('pass','normal',84,[2,6]);
const growth=s=>ownPlayers(s).reduce((sum,p)=>sum+p.play.ab.reduce((a,n,k)=>a+n-initial.persons[p.id].play.ab[k],0),0);
assert.ok(growth(mixed)>growth(hard));assert.ok(meanFatigue(mixed)<meanFatigue(hard));
console.log(`OK 疲労40から1日: 通常パス46/高強度54/高強度走72/休養8。84日パス（通常5休2対高強度7）成長合計 ${growth(mixed)} > ${growth(hard)}、疲労 ${meanFatigue(mixed)} < ${meanFatigue(hard)}（内部単位）`);
const setup=baseSetup(initial),input=prepareFriendly(initial,setup).input;
// 最初のシュートがある試合を探す（特定のシードに頼らない。B135 で先発が変わった。v65 では最初のシュートが 12000 tick より後になることがあり 24000 まで見る）
input.seed=seedWhere(input.seed,seed=>new MatchSession({...input,seed}).advance(24000,{[EVENT.SHOT]:true}).events.at(-1)?.[1]===EVENT.SHOT,{label:'coachFeedback: 24000tick以内のシュート'});
const watched=new MatchSession(input);let v,slow=0,fast=0,firstSlow=null;
for(let i=0;i<1800;i++){
  v=watched.watch(600,2,24000,{});if(v.chance){slow++;firstSlow??=v.frame.t;}else fast++;
  if(v.frame.t>=24000)break;
}
assert.ok(slow>0&&fast>0);assert.equal(v.frame.t,24000);
const firstShot=new MatchSession(input).advance(24000,{[EVENT.SHOT]:true}).events.at(-1)[0];
assert.equal(firstSlow,firstShot-3*20+2);
watched.tactics({pressPower:.5});watched.substitute(1,0);
for(let i=0;i<1500;i++){v=watched.watch(600,1,30000,{});if(v.frame.t>=30000)break;}
assert.equal(v.frame.t,30000);
const direct=createMatch(v.input);run(direct,30000);
assert.equal(digestMatch(watched.match),digestMatch(direct));
const stop=new MatchSession(input);let stopped;
for(let i=0;i<3000;i++){stopped=stop.watch(600,2,Infinity,{[EVENT.SHOT]:true});if(stopped.stopped)break;}
assert.equal(stopped.stopped,EVENT.SHOT);
console.log(`OK 自動観戦はチャンス前から低速・通常高速・指定時刻・シュート停止。先読み後の指示/交代を含む通し再生digest一致（低速${slow}回/通常${fast}回）`);

watched.advance(Infinity);run(direct,Infinity);
assert.equal(watched.result().check,digestMatch(direct));
assert.deepEqual(watched.result().events,new MatchSession(v.input).advance(Infinity).events);
console.log('OK 先読み/指示/交代を経ても90分完了のdigest/全イベントが通し再生と一致');
