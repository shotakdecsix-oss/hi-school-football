// B219: 引退後の山場（新人戦・県リーグの昇降格）の画面用の読み取り。状態は変えない。
import assert from 'node:assert/strict';
import {newSeasonState} from '../session.js';
import {retireSeniors} from '../generation.js';
import {seasonCompetitions} from '../competitions.js';
import {autumnInfo,leagueRace,ownAutumnResult,CRUNCH_LEFT} from '../../ui/autumnInfo.js';

const state=newSeasonState(20261223),own=state.ownSchool;
const comps=seasonCompetitions(state),lg=comps.find(c=>c.code==='league');
assert.equal(autumnInfo(state),null,'引退前の序盤は出さない');

// 10校の表を作る: 自校を rank 位、残り left 試合に
function league(tier,rank,left,points,status='active'){
  const others=lg.teams.filter(id=>id!==own),ids=[...others.slice(0,rank-1),own,...others.slice(rank-1)];
  return {...lg,tier,status,table:ids.map((id,i)=>[id,18-left,0,0,0,0,0,points[i]])};
}
const pts=[30,27,24,21,18,15,12,9,6,3];
const mid=leagueRace(state,league(2,3,2,pts));
assert.equal(mid.word,'残留圏');assert.equal(mid.gap,'1位まで勝点6');assert.equal(mid.stake,'昇格がかかる','勝点6差・残り2試合はまだ届く');
assert.equal(leagueRace(state,league(2,5,2,pts)).stake,null,'上も下も届かない');
assert.equal(leagueRace(state,league(2,9,2,pts)).stake,'残留がかかる');
assert.equal(leagueRace(state,league(2,9,2,pts)).gap,'8位まで勝点3');
assert.equal(leagueRace(state,league(2,1,CRUNCH_LEFT+1,pts)).stake,null,'序盤は強調しない');
assert.equal(leagueRace(state,league(2,1,0,pts,'complete')).word,'昇格決定');
assert.equal(leagueRace(state,league(2,10,0,pts,'complete')).word,'降格決定');
assert.equal(leagueRace(state,league(5,2,0,pts,'complete')).word,'昇格は年度末の組間比較');
assert.equal(leagueRace(state,league(0,1,0,pts,'complete')).word,'残留決定','K1は昇格なし');
assert.equal(leagueRace(state,league(5,10,1,pts)).stake,null,'最下段に降格はない');

assert.ok(retireSeniors(state));
const before=JSON.stringify(state),info=autumnInfo(state);
assert.equal(info.retired,true);
assert.equal(info.league.name,lg.name);
assert.ok(info.rookie,'新人戦の状況を出す');
assert.equal(ownAutumnResult(state,comps.find(c=>c.code==='championship').id),null);
assert.equal(JSON.stringify(state),before,'状態を変えない');
console.log('OK autumn: 引退後の山場の表示');
