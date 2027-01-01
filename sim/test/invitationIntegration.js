import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {createSeason,settleCompetitions,simpleResult,eligibleFor,prepareOfficial,resolveOtherMatches} from '../competitions.js';
import {baseSetup,validMatchInput} from '../friendly.js';
import {KANAGAWA_REAL,FUKUOKA_REAL,TOKYO_REAL} from '../seasonProfile.js';
import {loadPref} from '../prefs.js';
import {checkState} from '../check.js';
import {calendar} from '../clock.js';
import {campReason} from '../clubActivities.js';
import {serialize,deserialize,unpack} from '../save.js';
import {readFileSync} from 'node:fs';
import {advanceDay} from '../advance.js';
import {invitationDays} from '../invitationCup.js';
import {dayFromDate} from '../clock.js';
import {startNextSeason} from '../seasonTransition.js';
import {nextStanding} from '../standing.js';
import {legacyOf} from '../legacy.js';
import {admissionChance} from '../recruiting.js';
import {practiceCandidates,competitionProgress} from '../coach.js';

const fixture=JSON.parse(readFileSync(new URL('../fixtures/v33.json',import.meta.url),'utf8'));
const oldState=unpack(fixture);assert.equal(oldState.meta.schemaVersion,34);
assert.deepEqual(oldState.persons,fixture.world.persons);assert.deepEqual(oldState.matches,fixture.world.matches);
const continued=advanceDay(oldState,{force:true});assert.equal(continued.advanced,true);
assert.deepEqual(deserialize(serialize(continued.state)),continued.state);
const s=createSeason(newGame(123),KANAGAWA_REAL), cups=Object.values(s.comps).filter(c=>c.code==='invitation');
assert.equal(cups.length,23);assert.equal(new Set(cups.flatMap(c=>c.teams)).size,184);
assert.equal(Object.values(s.schools).filter(x=>x.invitationGuest).length,6);
const guestCups=cups.filter(c=>c.teams.some(id=>s.schools[id].invitationGuest));
assert.equal(guestCups.length,6);assert.ok(guestCups.every(c=>c.invitation.level===0));
const guestIds=new Set(Object.values(s.schools).filter(x=>x.invitationGuest).map(x=>x.id));
assert.ok(guestIds.size===6);
for(const c of Object.values(s.comps).filter(c=>c.code!=='invitation'))assert.ok(c.teams.every(id=>!guestIds.has(id)),`${c.code}: 招待校が混入`);
assert.ok(practiceCandidates(s).every(x=>!guestIds.has(x.id)),'招待校が練習試合の候補に混入');
const reloaded=deserialize(serialize(s));assert.deepEqual(Object.values(reloaded.schools).filter(x=>x.invitationGuest),Object.values(s.schools).filter(x=>x.invitationGuest));
assert.deepEqual(Object.values(reloaded.comps).filter(c=>c.code==='invitation'),cups);
const own=cups.find(c=>c.teams.includes(s.ownSchool));assert.ok(own);
const days=invitationDays(2026);assert.deepEqual(own.plan.days,days);
// 予選中の順位は組の中の順位で出す（通しの番号にしない）
const played=structuredClone(s),ownCup=played.comps[own.id];ownCup.table=ownCup.teams.map(id=>[id,1,0,1,0,1,1,1]);
for(const [at,text] of [[0,'A組 1位'],[3,'A組 4位'],[4,'B組 1位'],[7,'B組 4位']]){
  played.ownSchool=ownCup.teams[at];assert.equal(competitionProgress(played,ownCup),text);
}
ownCup.status='complete';assert.equal(competitionProgress(played,ownCup),'8位');

// 日付が4日目へ飛んでも、予選確定前の仮カードを消化しない。
const skipped=structuredClone(s);skipped.clock.day=days[3];resolveOtherMatches(skipped);
for(const c of Object.values(skipped.comps).filter(c=>c.code==='invitation')){
  if(c.teams.includes(skipped.ownSchool)){assert.ok(c.rounds[3].every(id=>!skipped.matches[id].res));}
  else {assert.equal(c.status,'complete');assert.equal(new Set(c.rounds[3].flatMap(id=>[skipped.matches[id].home,skipped.matches[id].away])).size,8);}
}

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
// 招待校の専用IDも、実際の対戦入力に正しく渡せる。
const guestMatchState=structuredClone(matchState),gm=guestMatchState.matches[ownFirst.id],guestId=[...guestIds][0];
if(gm.home===guestMatchState.ownSchool)gm.away=guestId;else gm.home=guestId;
const guestSession=prepareOfficial(guestMatchState,baseSetup(guestMatchState,eligibleFor(guestMatchState,gm)),gm.id);
assert.ok(validMatchInput(guestSession.input));assert.ok(guestSession.input.teams[1].players.every(p=>p.id.startsWith(`${guestId}:`)));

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
const noPrize=structuredClone(s);noPrize.comps[own.id].status='active';
const original=nextStanding(noPrize,2026),candidate=Object.values(s.persons).find(p=>p.school===s.ownSchool&&p.play).id;
for(const t of [s,noPrize])Object.assign(t.persons[candidate].pers,{local:45,coop:40,amb:50});
const baseChance=admissionChance(noPrize,candidate,2027);assert.ok(baseChance>0&&baseChance<100);
for(const [rank,prize] of [[1,1],[2,.5],[3,.2],[4,.2],[5,0],[8,0]]){
  const t=structuredClone(s),comp=t.comps[own.id],row=comp.table.find(r=>r[0]===t.ownSchool);
  comp.table=comp.table.filter(r=>r[0]!==t.ownSchool);comp.table.splice(rank-1,0,row);
  assert.equal(nextStanding(t,2026),Math.min(100,+(original+prize).toFixed(1)));
  assert.equal(legacyOf(t,2028).invitationPts,prize);
  assert.equal(legacyOf(t,2028).bonus,legacyOf(noPrize,2028).bonus+prize);
  assert.equal(legacyOf(t,2027).invitationPts,0);
  assert.equal(admissionChance(t,candidate,2027),baseChance);
  assert.equal(admissionChance(t,candidate,2028),admissionChance(noPrize,candidate,2028)+prize);
  assert.equal(nextStanding(t,2026,dayFromDate(2027,2,5)),nextStanding(noPrize,2026,dayFromDate(2027,2,5)));
}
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
for(const [pref,profile,total,fill] of [['fukuoka',FUKUOKA_REAL,120,5],['tokyo',TOKYO_REAL,296,2]]){
  await loadPref(pref);
  const state=createSeason(newGame(7,{pref,schoolKind:'public',level:'standard'}),profile);
  const comps=Object.values(state.comps).filter(c=>c.code==='invitation');
  assert.equal(new Set(comps.flatMap(c=>c.teams)).size,total);
  const guest=Object.values(state.schools).filter(x=>x.invitationGuest);
  assert.equal(guest.length,fill);assert.ok(guest.every(x=>x.pref!==pref));
  assert.deepEqual(checkState(state),[]);
}
console.log('OK 招待杯: 23組368試合・順位報酬・入部発表の維持・他県・年度更新・保存・合宿の重複防止');
