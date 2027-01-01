// B104: 勝ち残っている大会の、まだ組まれていない回戦の日は合宿を予約できない。
// 再現例（神奈川・弱小公立）: 総体本戦の1回戦が不戦勝で、7/24 開始の合宿に 7/26 の2回戦が後から入っていた。
import assert from 'node:assert/strict';
import {newSeasonState,prepareStart,stepDay} from '../session.js';
import {dueMatch,resolveOtherMatches,processRetirement,seasonCompetitions} from '../competitions.js';
import {campReason,coachAction} from '../clubActivities.js';
import {dayFromDate} from '../clock.js';
import {readReports} from './reportHelpers.js';
import {seedWhere} from './seedSearch.js';

const start={pref:'kanagawa',schoolKind:'public',level:'weak'};await prepareStart(start);
const settle=(s,win)=>{const m=dueMatch(s);if(!m)return false;const h=m.home===s.ownSchool;m.res={h:h===win?2:1,a:h===win?1:2,pk:null,et:false};resolveOtherMatches(s);processRetirement(s);return true;};
const until=(s,day,win=()=>true)=>{while(s.clock.day<day||dueMatch(s)){s=readReports(s);if(!settle(s,win(s)))s=stepDay(s,{force:true}).state;}return readReports(s);};
const d24=dayFromDate(2026,7,24);let s;
const seed=seedWhere(3,n=>{
  const candidate=until(newSeasonState(n,start),d24);
  const cup=seasonCompetitions(candidate).find(c=>c.code==='interhighNational');
  if(!cup?.bracket[0].some(x=>x.bye===candidate.ownSchool))return false;
  s=candidate;return true;
},{max:80,label:'総体本戦1回戦が不戦勝'});
const cup=seasonCompetitions(s).find(c=>c.code==='interhighNational');
assert.ok(cup.bracket[0].some(x=>x.bye===s.ownSchool),'再現の前提: 1回戦が不戦勝');
assert.ok(cup.teams.every(id=>!s.schools[id].invitationGuest),'総体本戦に招待校を混ぜない');
assert.match(campReason(s),/7月26日に次の回戦/);
assert.throws(()=>coachAction(s,'camp'),/次の回戦/);
// 2回戦で敗退した後は、大会の残りの日があっても予約できる
const lost=until(structuredClone(s),dayFromDate(2026,7,27),()=>false);
const after=seasonCompetitions(lost).find(c=>c.code==='interhighNational');
assert.notEqual(after.status,'complete','前提: 大会はまだ続いている');
assert.equal(campReason(lost),'');
console.log(`OK 合宿とまだ組まれていない回戦（B104、種${seed}）`);
