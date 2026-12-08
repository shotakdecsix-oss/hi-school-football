// B92 N1: 県データ経由にしても、神奈川の新規開始と1年後の年度替わりが変更前（main 979658a）と1ビットも変わらない。
// 変更前の値は state の JSON の sha256 で持つ。自校の試合は既知の得点を入れる（seasonTransition.js の finishYear と同じ）。
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {newSeasonState,nextSeasonState} from '../session.js';
import {dueMatch,resolveOtherMatches,processRetirement} from '../competitions.js';
import {advanceDay} from '../advance.js';
import {seasonEnded} from '../seasonReview.js';
import {readReports} from './reportHelpers.js';

const sha=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex');
function finishYear(s){
  while(!seasonEnded(s)){
    s=readReports(s);
    const m=dueMatch(s);
    if(m){const home=m.home===s.ownSchool;m.res={h:home?2:1,a:home?1:2,pk:null,et:false};resolveOtherMatches(s);processRetirement(s);}
    else{const r=advanceDay(s);assert.equal(r.advanced,true);s=r.state;}
  }
  return readReports(s);
}
const EXPECTED={
  7:['7d82e5e436d8f9cb7d168f0f514c0e42a32d4d6860492ee39f761703a0d62fa6','d0a0980ccb35485eb95e287566fa1ba37d34b7f7ba259ec71bcca8e5f920c343'],
  11:['bacf12f1f7fe47a998c484de8a19d7b1acdf9c2c98a9961248f9e858ae68b257','a1e01726a1651f920101a665b1348b246e414237dae37b309075116e8713b2d2'],
  100001:['ddbac98077b11c2013be55c31958aea5b9b834f2c12fc1b7977e041bec9a0306','cc901317a0c9aaae26a8c8eee1cdfb946b46bcb48abec700ae4bc6d8b26cbe0b']
};
const start={pref:'kanagawa',schoolKind:'public',level:'weak'},times=[];
for(const seed of [7,11,100001]){
  let t=performance.now();const s0=newSeasonState(seed,start);const tNew=performance.now()-t;
  const s1=finishYear(structuredClone(s0));
  t=performance.now();const s2=nextSeasonState(s1);const tNext=performance.now()-t;
  const got=[sha(s0),sha(s2)];times.push({seed,new:Math.round(tNew),next:Math.round(tNext)});
  if(process.env.PRINT)console.log(seed,JSON.stringify(got));
  else assert.deepEqual(got,EXPECTED[seed],`種${seed}: 変更前と同じ state`);
}
if(process.env.PRINT||process.env.TIMES)console.log(JSON.stringify(times));
console.log('ok prefParity');
