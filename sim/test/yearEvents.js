import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {dayFromDate,calendar} from '../clock.js';
import {openRecruiting,recruitmentAction,enrollRecruits,recruitingOpen} from '../recruiting.js';
import {recordYearEvents,intakeResult,nextYearOutlook,captainOutlook,careerOutlook,YEAR_EVENT_KINDS} from '../yearEvents.js';
import {checkState} from '../check.js';
import {deserialize,serialize} from '../save.js';
import {startNextSeason} from '../seasonTransition.js';

const at=(s,y,m,d)=>{const x=structuredClone(s);x.clock.day=dayFromDate(y,m,d);return x;};
let s=openRecruiting(at(newGame(41),2026,11,1));
// 候補に声かけ（視察→声かけを数人。行動は1日1回なので日を進めて繰り返す）
let day=dayFromDate(2026,11,1);
for(const id of s.recruit.pool.slice(0,4)){
  for(const kind of ['scout','invite']){s.clock.day=day++;s.inbox.forEach(e=>{e.done=true});s=recruitmentAction(s,id,kind);}
}
assert.equal(Object.keys(s.recruit.offers).length,4);
// 2月上旬の結果発表（保存なし。年度更新の判定と同じ式）
const feb=at(s,2027,2,5);
assert.equal(recruitingOpen(feb),false);
const list=intakeResult(feb);assert.equal(list.length,4);
const out=nextYearOutlook(feb);
assert.equal(out.joined.length,list.filter(x=>x.joins).length);
assert.equal(Object.values(out.counts).reduce((a,b)=>a+b,0),feb.schools[feb.ownSchool].roster.filter(id=>feb.persons[id].grade<=2&&feb.persons[id].status==='student').length+12,'来年度の人数=在校生の1・2年＋新入生12');
const joinedByRule=enrollRecruits(structuredClone(feb),2027).joined;
assert.deepEqual(joinedByRule.slice().sort(),out.joined.map(j=>j.id).sort(),'先出しと年度更新の入部者が一致');
// 通知: 日付どおりに出て、二重にならない
for(const [m,d,ev] of [[2,5,'result'],[2,15,'captain'],[3,5,'career'],[3,20,'review']]){
  const x=at(s,2027,m,d);recordYearEvents(x);recordYearEvents(x);
  const n=x.inbox.filter(e=>e.kind==='yearEvent');assert.equal(n.length,1);assert.equal(n[0].params.event,ev);assert.equal(n[0].need,false);
  assert.deepEqual(checkState(deserialize(serialize(x))),[]);
}
const none=at(s,2027,2,6);recordYearEvents(none);assert.equal(none.inbox.filter(e=>e.kind==='yearEvent').length,0);
assert.deepEqual(YEAR_EVENT_KINDS,['result','captain','career','review']);
assert.ok(captainOutlook(feb).vacant);assert.ok(careerOutlook(feb).every(x=>typeof x.role==='string'));
// 保存の検査: 不正な種類は拒否
const bad=at(s,2027,2,5);recordYearEvents(bad);bad.inbox.at(-1).params.event='x';assert.ok(checkState(bad).includes('年度のお知らせが不正です'));
// 旧セーブ（通知なし）はそのまま開ける
assert.deepEqual(checkState(deserialize(serialize(newGame(42)))),[]);
console.log('OK 勧誘の結果発表（年度更新と一致）・2〜3月の通知の日付・不正値の拒否');
