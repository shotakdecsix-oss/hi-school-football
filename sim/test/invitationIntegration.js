import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {createSeason,settleCompetitions,simpleResult,eligibleFor,prepareOfficial} from '../competitions.js';
import {baseSetup,validMatchInput} from '../friendly.js';
import {KANAGAWA_REAL} from '../seasonProfile.js';
import {checkState} from '../check.js';
import {calendar} from '../clock.js';
import {campReason} from '../clubActivities.js';
import {serialize,deserialize} from '../save.js';
import {invitationDays} from '../invitationCup.js';
import {dayFromDate} from '../clock.js';
import {startNextSeason} from '../seasonTransition.js';

const s=createSeason(newGame(123),KANAGAWA_REAL), cups=Object.values(s.comps).filter(c=>c.code==='invitation');
assert.equal(cups.length,23);assert.equal(new Set(cups.flatMap(c=>c.teams)).size,184);
assert.equal(Object.values(s.schools).filter(x=>x.invitationGuest).length,6);
const own=cups.find(c=>c.teams.includes(s.ownSchool));assert.ok(own);
const days=invitationDays(2026);assert.deepEqual(own.plan.days,days);
// 旧セーブの3月途中で既に合宿中なら、予定を壊さず後ろの空き4日へ動かす。
const old=structuredClone(s);
for(const c of Object.values(old.comps).filter(c=>c.code==='invitation')){for(const id of c.rounds.flat())delete old.matches[id];delete old.comps[c.id];}
for(const school of Object.values(old.schools).filter(x=>x.invitationGuest))delete old.schools[school.id];
old.clock.day=dayFromDate(2027,3,26);old.club.training.camp={start:dayFromDate(2027,3,25),attendance:{}};
settleCompetitions(old);
const recovered=Object.values(old.comps).filter(c=>c.code==='invitation');
assert.equal(recovered.length,23);assert.deepEqual(recovered[0].plan.days.map(d=>calendar(d).date),[28,29,30,31]);
assert.deepEqual(checkState(old),[]);
assert.equal(own.rounds.flat().length,16);assert.ok(own.rounds.every(r=>r.length===4));
assert.equal(eligibleFor(s,s.matches[own.rounds[0][0]])({grade:3,play:{cond:{injury:null}}}),false);
const ownFirst=own.rounds[0].map(id=>s.matches[id]).find(m=>m.home===s.ownSchool||m.away===s.ownSchool);
const matchState=structuredClone(s);matchState.clock.day=days[0];
const setup=baseSetup(matchState,eligibleFor(matchState,ownFirst));
assert.ok(setup.selection.every(id=>matchState.persons[id].grade<=2));
const session=prepareOfficial(matchState,setup,ownFirst.id);
assert.equal(session.input.rules.subs,7);assert.equal(session.input.rules.half,40);assert.equal(session.input.rules.ko,false);
assert.ok(validMatchInput(session.input));
for(let d=0;d<4;d++){
  s.clock.day=days[d];
  for(const c of cups)for(const [i,id] of c.rounds[d].entries()){
    const m=s.matches[id];m.res=i===0?(d===3?{h:0,a:0,pk:[5,4],et:false}:{h:1,a:1,pk:null,et:false}):simpleResult(s,m);
  }
  settleCompetitions(s);
  for(const c of cups){
    assert.equal(new Set(c.rounds[d].map(id=>s.matches[id]).flatMap(m=>[m.home,m.away])).size,8);
    assert.ok(c.rounds[d].every(id=>s.matches[id].day===days[d]));
  }
  if(d===2)assert.ok(cups.every(c=>c.invitation.finalized));
}
assert.ok(cups.every(c=>c.status==='complete'&&c.champion));
assert.ok(cups.every(c=>c.champion===s.matches[c.rounds[3][0]].home));
assert.deepEqual(checkState(s),[]);
assert.equal(deserialize(serialize(s)).comps[own.id].champion,own.champion);
const day=calendar(days[0]);assert.deepEqual([day.month,day.date],[3,25]);
// 試合日の予約があるため、合宿を同じ日に始められない。
s.clock.day=days[0];assert.match(campReason(s),/試合/);
// 他大会を消化した状態を用意し、3月31日の年度更新を通す。
s.clock.day=dayFromDate(2027,3,31);s.club.training.lastDay=s.clock.day-1;
for(const c of Object.values(s.comps))if(c.profile&&c.season===2026&&c.code!=='invitation'){
  for(const id of c.rounds.flat())if(!s.matches[id].res)s.matches[id].res=simpleResult(s,s.matches[id]);
  c.status='complete';if(c.kind==='cup')c.champion=c.teams[0];
}
for(const item of s.inbox)item.done=true;
const promoted=cups.find(c=>c.invitation.level===2).champion;
const next=startNextSeason(s),nextCups=Object.values(next.comps).filter(c=>c.code==='invitation'&&c.season===2027);
assert.equal(nextCups.length,23);assert.equal(nextCups.find(c=>c.teams.includes(promoted)).invitation.level,1);
assert.deepEqual(checkState(next),[]);
console.log('OK 招待杯: 23組の全368試合・4日間・決勝進出・保存・春合宿の重複防止');
