import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {createSeason,eligibleFor,isOwnMatch,prepareOfficial,previewLineups} from '../competitions.js';
import {baseSetup,replayInput} from '../friendly.js';
import {lineupStrength,matchOutlook,recordedOutlook,outlookResult} from '../matchOutlook.js';
import {fixtureScore} from '../../ui/resultOverlay.js';

const favorite = matchOutlook(10, 2);
const underdog = matchOutlook(2, 10);
assert.deepEqual(underdog.score, favorite.score.slice().reverse());
assert.ok(Math.abs(underdog.outcome.reduce((a, b) => a + b) - 1) < 1e-12);
assert.ok(Math.abs(underdog.outcome[2] - favorite.outcome[0]) < 1e-12);
assert.equal(outlookResult(underdog,[0,2],'loss'),'健闘');
assert.equal(outlookResult(underdog,[0,5],'loss'),'完敗');
assert.equal(outlookResult(underdog,[0,3],'loss'),'負け','3点差以上の負けは健闘にしない');
assert.equal(outlookResult(underdog,[0,0],'draw'),'健闘');
assert.equal(outlookResult(underdog,[0,0],'win'),'勝ち（番狂わせ）');
assert.equal(outlookResult(underdog,underdog.score,'loss'),'負け');
assert.equal(outlookResult(matchOutlook(5,5),[0,0],'draw'),'引き分け');
// B238: 互角の予想でも1点差は惜敗、3点差以上だけ完敗
const even=matchOutlook(5,5);
for(const score of [[0,1],[2,3],[1,2]])assert.equal(outlookResult(even,score,'loss'),'惜敗');
assert.equal(outlookResult(even,[0,2],'loss'),'負け');
assert.equal(outlookResult(even,[0,3],'loss'),'完敗');
assert.equal(outlookResult(even,[1,1],'loss'),'PK戦で敗れる');
assert.equal(recordedOutlook(null),null);

const state=createSeason(newGame(32026));
const own=Object.values(state.matches).filter(m=>isOwnMatch(state,m));
for (const away of [false,true]) {
  const fixture=own.find(m=>(m.away===state.ownSchool)===away);
  state.clock.day=fixture.day;
  const setup=baseSetup(state,eligibleFor(state,fixture));
  const p=previewLineups(state,fixture,setup);
  const preview=matchOutlook(lineupStrength(p.own,p.positions),lineupStrength(p.other,p.otherPositions));
  const {input}=prepareOfficial(state,setup,fixture.id);
  const record={...fixture,own:{seed:input.seed,input:{lineups:input.teams,tactics:input.teams.map(t=>t.tactics),changes:[],rules:input.rules}},
    res:{h:0,a:0,pk:away?[3,4]:[4,3]}};
  assert.deepEqual(recordedOutlook(replayInput(record)),preview);
  assert.equal(fixtureScore(record,state.ownSchool).outcome,'win');
}
console.log('OK 下馬評・予想点差での健闘・当日の先発と保存済み記録の一致・PK勝ち');
