import assert from 'node:assert/strict';
import {goalNotices} from '../../ui/goalOverlay.js';

const input = {rules:{half:45,et:15},teams:[0,1].map(k=>({
  players:Array.from({length:11},(_,i)=>({name:`${k}-${i}`})), bench:[{name:`${k}-控え`}]
}))};
const events = [[100,1,0,4,0,0],[150,10,1,2,0,1],[200,1,1,13,0,0],[210,1,0,13,0,1]];
assert.deepEqual(goalNotices(input,events).map(g=>[g.team,g.name,g.ownGoal,g.time]),[
  [0,'0-4',false,'0:05'],[1,'1-控え',false,'0:10'],[0,'1-控え',true,'0:10']
]);
assert.equal(goalNotices(input,events,2).length,2);
assert.equal(goalNotices(input,events,0,100).length,1);
assert.equal(goalNotices(input,events,events.length).length,0);
console.log('OK 得点演出: 自校・相手・交代後・オウンゴール・まとめて取得');
