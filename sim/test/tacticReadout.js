import assert from 'node:assert/strict';
import {EV} from '../../engine/consts.js';
import {tacticReadout} from '../tacticReadout.js';

const team={tactics:{line:1,pressZone:1}}, stats={tklW:4,int:9};
const input={teams:[team,{}],changes:[
  {t:40,k:1,type:'tac',tactics:{line:-1}},
  {t:60,k:0,type:'tac',tactics:{line:0,pressZone:1}},
  {t:90,k:0,type:'tac',tactics:{line:1,pressPower:1}},
  {t:90,k:0,type:'tac',tactics:{line:-1,pressPower:1}},
]};
const events=[[30,EV.OFFSIDE,1],[40,EV.OFFSIDE,0],[58,EV.OFFSIDE,1],[60,EV.OFFSIDE,1],[90,EV.OFFSIDE,1]];
const before=structuredClone({input,events,stats});
assert.deepEqual(tacticReadout(input,events,stats,60),{
  line:[{height:1,ticks:[30,58]}],press:{zone:1,power:0,changed:false,tackles:4,interceptions:9}
});
assert.deepEqual(tacticReadout(input,events,stats),{
  line:[{height:1,ticks:[30,58]},{height:-1,ticks:[90]}],press:{zone:1,power:0,changed:true,tackles:4,interceptions:9}
});
assert.deepEqual({input,events,stats},before);
assert.deepEqual(tacticReadout({teams:[{}]},events,stats),{line:[],press:null});
assert.equal(tacticReadout({teams:[team]},[],null).press.interceptions,null);
assert.deepEqual(tacticReadout({teams:[team],changes:[{t:0,k:0,type:'tac',tactics:{}}]},events,stats),{line:[],press:null});
console.log('OK 指示別のオフサイド時刻、途中変更・同tick・相手側の扱い、既存スタッツの参照');
