import assert from 'node:assert/strict';
import {fixtureScore,resultCue,resultInfo,weekMatches} from '../../ui/resultOverlay.js';
import {topChanges} from '../../ui/seasonReview.js';
import {newGame} from '../state.js';
import {createSeason,processRetirement,seasonCompetitions} from '../competitions.js';
import {ownPlayers} from '../players.js';
import {retirementCeremony} from '../ceremonies.js';
import {EVENT} from '../matchSession.js';
const base = {competition: '選手権予選', ko: true, final: false, reward: '決勝進出', seniors: ['山田', '佐藤'], color: '#f2c200'};
const w = resultCue(base, [2, 1], [0, 0]); assert.equal(w.type, 'win'); assert.equal(w.special, false); assert.equal(w.score, '2 - 1');
const f = resultCue({...base, final: true, reward: '優勝'}, [1, 0], null); assert.equal(f.type, 'win'); assert.ok(f.special && f.title === '優勝！' && f.sub === '優勝');
const pkW = resultCue(base, [1, 1], [4, 3]); assert.equal(pkW.type, 'win'); assert.match(pkW.score, /PK 4 - 3/);
const pkL = resultCue(base, [0, 0], [2, 4]); assert.equal(pkL.type, 'lose');
const l = resultCue(base, [0, 2], null); assert.equal(l.type, 'lose'); assert.equal(l.title, '敗退'); assert.match(l.sub, /大会はここまで/); assert.doesNotMatch(l.sub, /最後の試合/);
const many = resultCue({...base, seniors: ['木村 信也', '木村 颯太', '津田 誠司', '近藤 蓮'], retires: () => true}, [0, 2], null);
assert.match(many.sub, /木村 信也・木村 颯太・津田 誠司ら3年生にとって/); assert.doesNotMatch(many.sub, /近藤/);
const lg = {...base, ko: false}; assert.equal(resultCue(lg, [1, 1], null).type, 'draw'); const ll = resultCue(lg, [0, 1], null); assert.equal(ll.title, '敗戦'); assert.equal(ll.sub, '');
assert.equal(resultCue(null, [1, 0], null), null, '練習試合（info なし）は出さない');

for(const code of ['interhigh','championship','national']) {
  const state=createSeason(newGame(182)), own=state.ownSchool;
  const cup=seasonCompetitions(state).find(c=>c.code==='championship');
  const comp=code==='national'?{...cup,id:'national-test',code,teams:[own],champion:null}:seasonCompetitions(state).find(c=>c.code===code);
  state.comps[comp.id]=comp;
  const senior=ownPlayers(state).find(p=>p.grade===3);
  const match={comp:comp.id,home:comp.teams.find(id=>id!==own)||'opponent',away:own,day:state.clock.day,round:0,rules:{ko:true}};
  const info=resultInfo(state,match,[senior.id]), retires=code!=='interhigh';
  assert.deepEqual(info.seniors,[senior.name.join(' ')],'敗退の演出はフルネーム');
  const pk=code==='national'?[3,5]:null;
  const score=pk?[1,1]:[0,5];
  assert.equal(resultCue(info,score,pk).sub.includes('最後の試合'),retires,code);
  match.res={h:score[1],a:score[0],pk:pk&&[pk[1],pk[0]]};
  state.matches.retirementTest=match;
  assert.equal(processRetirement(state),retires,code);
  const report=state.inbox.find(e=>e.kind==='retirement');
  if(retires){
    const ceremony=retirementCeremony(state,report);
    assert.equal(ceremony.lastMatch,match);
    assert.equal(ceremony.cards.length,12);
    const card=ceremony.cards.find(c=>c.player.id===senior.id);
    assert.equal(card.apps,0);
    assert.equal(card.highlight,null);
    assert.ok(card.quote);
    const input={teams:[{players:[{id:senior.id}],bench:[]},{players:[],bench:[]}],rules:{half:40}};
    match.own={input,sum:{ev:[[100,EVENT.GOAL,0,0,-1,0],[200,EVENT.FULL]]}};
    const withStats=retirementCeremony(state,report).cards.find(c=>c.player.id===senior.id);
    assert.deepEqual([withStats.apps,withStats.goals,withStats.highlight.isMom],[1,1,true]);
    assert.equal(withStats.highlight.match,match);
  }else assert.equal(report,undefined);
}

{ // B138: 勝ち上がりの補足と、週報の今週の試合
  const win=resultCue({...base,next:'準決勝',names:['自校','相手'],stage:'準々決勝'},[2,1],null);
  assert.equal(win.sub,'準決勝へ進出'); assert.deepEqual(win.card.names,['自校','相手']); assert.equal(win.card.goals,'2 - 1');
  assert.equal(resultCue({...base,ko:false,next:''},[1,0],null).sub,'');
  const state=createSeason(newGame(182)), own=state.ownSchool, day=state.clock.day;
  const cup=seasonCompetitions(state).find(c=>c.code==='championship'), other=cup.teams.find(id=>id!==own);
  state.matches.w={id:'w',comp:cup.id,home:other,away:own,day,round:1,res:{h:0,a:1},rules:{ko:true}};
  const [row]=weekMatches(state,day,day+7);
  assert.deepEqual([row.outcome,row.label],['win','1 - 0']); assert.match(row.progress,/へ進出$/);
  state.matches.w.res={h:2,a:0}; assert.match(weekMatches(state,day,day+7)[0].progress,/で敗退$/);
  assert.equal(weekMatches(state,day+1,day+7).length,0);
}

const away={home:'h',away:'a'};
for(const [res,label,outcome] of [
  [{h:1,a:2},'2 - 1','win'],[{h:5,a:0},'0 - 5','loss'],[{h:1,a:1},'1 - 1','draw'],
  [{h:1,a:1,pk:[3,5]},'1 - 1（PK 5 - 3）','win'],[{h:1,a:1,pk:[5,3]},'1 - 1（PK 3 - 5）','loss']
]) {
  const result=fixtureScore({...away,res},'a');
  assert.deepEqual([result.label,result.outcome],[label,outcome]);
}
assert.deepEqual(topChanges([['p1',0,10,11],['p1',0,11,14],['p1',1,20,22],['p2',1,20,24]],1),
  [{id:'p1',total:6,list:[[0,4],[1,2]]}]);
console.log('resultCue: ok');
import {readFileSync} from 'node:fs';
const src = readFileSync(new URL('../../ui/matches.js', import.meta.url), 'utf8');
assert.ok(/if\(!view\?\.finished\|\|resultSeen\.current\|\|replay\|\|record\|\|!resultAnim\)return/.test(src), '記録の再生・保存済み・設定オフ・2回目は出さない');
assert.ok(/session\.resultInfo=practice\?null:/.test(src), '練習試合は情報を作らない（出したければここを変える）');
console.log('resultCue guards: ok');
