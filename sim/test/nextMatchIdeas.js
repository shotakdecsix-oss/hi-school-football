import assert from 'node:assert/strict';
import {EV, SP} from '../../engine/consts.js';
import {nextMatchIdeas} from '../matchReview.js';
const shots={st:{shots:[3,8]}};
assert.deepEqual(nextMatchIdeas(shots,[0,2]),[
  {fact:'シュートは自校が3本、相手が8本。',tab:'スタイル',action:'攻撃のスタイルを見る'},
  {fact:'失点は2点。',tab:'ポジショニング',action:'守備の配置を見る'},
]);
assert.deepEqual(nextMatchIdeas(undefined,[1,0]),[{fact:'失点は0点。',tab:'ポジショニング',action:'守備の配置を見る'}]);
assert.deepEqual(nextMatchIdeas({st:{shots:[1,null]}},undefined),[]);
const ev=[[10,EV.RESTART,SP.CORNER,12],[20,EV.SHOT,1,12,.3,0,0,0],[30,EV.GOAL,1,12,-1,0],[100,EV.FULL]];
const sum={...shots,ev};
assert.equal(nextMatchIdeas(sum,[0,1])[1].detail,'相手のCKの直後に1失点。');
assert.equal(nextMatchIdeas(sum,[0,2])[1].detail,undefined);
assert.equal(nextMatchIdeas({...sum,ev:ev.slice(0,-1)},[0,1])[1].detail,undefined);
assert.equal(nextMatchIdeas({ev:[[10,EV.GOAL,1,12,-1,0],[100,EV.FULL]]},[0,1])[0].detail,undefined);
assert.equal(nextMatchIdeas({st:{shots:[2,2]}},null).length,1);
assert.equal(nextMatchIdeas({ev:[null,[100,EV.FULL]]},[0,1])[0].detail,undefined);
console.log('ok: 試合後の次に試す操作');
