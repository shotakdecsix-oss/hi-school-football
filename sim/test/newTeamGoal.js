// 新チームの目標と今年の表彰（SHO 2026-12-26）。
import assert from 'node:assert/strict';
import {newSeasonState} from '../session.js';
import {serialize,deserialize} from '../save.js';
import {retireSeniors} from '../generation.js';
import {seasonCompetitions} from '../competitions.js';
import {calendar,dayFromDate} from '../clock.js';
import {newTeamOptions,chooseNewTeamGoal,newTeamGoalOf,newTeamGoalOpen,homeGoalTargets} from '../newTeamGoal.js';
import {goalOptions,chooseGoal,validateCoach,syncCoach} from '../coach.js';
import {finalizeGoal,goalPromptNeeded,judgeTarget} from '../yearGoals.js';
import {legacyOf,poolBonus} from '../legacy.js';
import {seasonReview} from '../seasonReview.js';
import {yearAwards} from '../yearAwards.js';

const base=syncCoach(newSeasonState(20261223)),year=calendar(base.clock.day).season,own=base.ownSchool;
assert.deepEqual(newTeamOptions(base),[],'引退前は選べない');
// 6月に引退
const june=structuredClone(base);june.clock.day=dayFromDate(year,6,14);assert.ok(retireSeniors(june));
const options=newTeamOptions(june);assert.ok(options.length>=2,'県リーグと新人戦が選べる');
assert.ok(options.some(o=>o.key.startsWith('best')));
const picked=chooseNewTeamGoal(june,options[0].key);
assert.equal(newTeamGoalOf(picked).newTeam,true);assert.ok(validateCoach(picked));
const again=chooseNewTeamGoal(picked,options.at(-1).key);
assert.equal(again.club.coach.goal.targets.filter(t=>t.newTeam).length,1,'選び直しは入れ替え');
assert.equal(goalPromptNeeded(base),true,'4月は勧める');
assert.equal(goalPromptNeeded(june),false,'引退後は4月の目標を勧めない');
// 今のセーブと同じ形式で読み書きできる
assert.deepEqual(newTeamGoalOf(deserialize(serialize(picked))),newTeamGoalOf(picked));
assert.doesNotThrow(()=>deserialize(serialize(june)),'未選択');
// 引退後の公式戦の結果が出たら変えられない
const played=structuredClone(picked),lg=seasonCompetitions(played).find(c=>c.code==='league');
const match=Object.values(played.matches).filter(m=>m.comp===lg.id&&(m.home===own||m.away===own)&&!m.res).sort((a,b)=>a.day-b.day).find(m=>m.day>june.clock.day);
match.res={h:1,a:0};
assert.equal(newTeamGoalOpen(played),false);assert.deepEqual(newTeamOptions(played),[]);
assert.throws(()=>chooseNewTeamGoal(played,options[0].key));
// 新人戦の目標を選ぶ→敗退→ホームに未達で残る。4月の目標の敗退は隠す
const rk=seasonCompetitions(june).find(c=>c.code==='rookie');
const lostState=chooseNewTeamGoal(june,options.find(o=>o.key.startsWith('best')).key);
lostState.club.coach.goal.targets.push({comp:rk.id,kind:'wins',value:9});
lostState.matches.lostTest={id:'lostTest',comp:rk.id,home:own,away:rk.teams.find(t=>t!==own),round:1,day:june.clock.day+1,res:{h:0,a:1}};
const shown=homeGoalTargets(lostState);
assert.equal(shown.length,1);assert.equal(shown[0].newTeam,true);
assert.equal(judgeTarget(lostState,shown[0]).status,'missed');
// 冬に引退（大会が終わっている）: 選ぶものが無い。表彰は出る
const winter=structuredClone(base);winter.clock.day=dayFromDate(year+1,1,5);
for(const c of seasonCompetitions(winter))c.status='complete';
assert.ok(retireSeniors(winter));assert.deepEqual(newTeamOptions(winter),[]);assert.equal(newTeamGoalOf(winter),null);
const review=seasonReview(winter),awards=yearAwards(winter,review,true);
assert.ok(awards.growth.length<=3&&awards.tally&&awards.prev===null);
assert.equal(finalizeGoal(structuredClone(base),year)?.final.result.some(r=>r.newTeam)??false,false,'未選択でも進める');
// 4月の目標が一部達成・一部敗退: 予算の判定は4月の目標だけで今までと同じ
const april=chooseGoal(base,goalOptions(base)[0].level);
assert.ok(april.club.coach.goal.targets.length>=2);
const comps=seasonCompetitions(april);
const run=(withTeam,allWin)=>{
  const s=structuredClone(april);
  if(withTeam)s.club.coach.goal.targets.push({comp:comps.find(c=>c.code==='league').id,kind:'rank',value:20,newTeam:true});
  for(const t of s.club.coach.goal.targets.filter(t=>!t.newTeam)){t.kind='rank';t.value=20;t.comp=comps.find(c=>c.code==='league').id;}
  if(!allWin)s.club.coach.goal.targets.unshift({comp:comps.find(c=>c.code==='championship').id,kind:'wins',value:9});
  const c=s.comps[comps.find(c=>c.code==='league').id];c.status='complete';c.table=c.teams.map(id=>[id,18,1,0,0,1,0,3]);
  return {s,rec:finalizeGoal(s,year)};
};
assert.equal(run(false,true).rec.final.reward.amount,run(true,true).rec.final.reward.amount);
assert.ok(run(true,true).rec.final.reward.amount>0);
assert.equal(run(true,false).rec.final.reward.items.some(i=>i.what==='結果の目標'),false,'敗退した目標は判定に残る');
// +2 は翌年度に勧誘する選手から（判定直後の4月には使わない）
const {s}=run(true,false);
assert.equal(legacyOf(s,year+1).goalPts,0);assert.equal(legacyOf(s,year+2).goalPts,2);assert.equal(legacyOf(s,year+3).goalPts,0);
assert.ok(legacyOf(s,year+2).bonus<=15);assert.equal(legacyOf(s,year+2).base,legacyOf(s,year+1).base);assert.ok(poolBonus(s)>=0);
console.log('OK 新チームの目標と今年の表彰');
