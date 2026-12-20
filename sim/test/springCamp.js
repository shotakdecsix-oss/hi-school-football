import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {calendar,dayFromDate} from '../clock.js';
import {createSeason} from '../competitions.js';
import {ownPlayers,isActivePlayer} from '../players.js';
import {recordCampDay,recordCampOpen,campReason,campWindow,campName,coachAction,isCampDay,CAMP_DAYS,CAMP_BREAK_MIN} from '../clubActivities.js';
import {acknowledgeReport} from '../seasonReview.js';
import {checkState} from '../check.js';
import {serialize,deserialize} from '../save.js';

// 春合宿（SHO指摘26）: 3月にも、夏合宿と同じ効果で年1回。夏に手配済みでも春は手配できる。
assert.equal(campWindow(dayFromDate(2026,7,20)),'summer');assert.equal(campWindow(dayFromDate(2026,8,29)),'summer');assert.equal(campWindow(dayFromDate(2026,8,30)),'');
assert.equal(campWindow(dayFromDate(2027,3,1)),'spring');assert.equal(campWindow(dayFromDate(2027,3,29)),'spring');assert.equal(campWindow(dayFromDate(2027,3,30)),'');
assert.equal(campWindow(dayFromDate(2026,6,1)),'');assert.equal(campName(dayFromDate(2027,3,5)),'春合宿');assert.equal(campName(dayFromDate(2026,8,5)),'夏合宿');

// 合宿の案内: 夏と春で別に1回ずつ
let s=createSeason(newGame(11));
s.clock.day=dayFromDate(2026,7,20);recordCampOpen(s);recordCampOpen(s);
s.clock.day=dayFromDate(2027,3,1);recordCampOpen(s);recordCampOpen(s);
const opens=s.inbox.filter(e=>e.kind==='campOpen');
assert.equal(opens.length,2);assert.deepEqual(opens.map(e=>e.params.period||'summer'),['summer','spring']);
assert.deepEqual(checkState(s),[]);

// 夏に手配済みでも、春は手配できる。春を手配したらもう手配できない
const summerStart=dayFromDate(2026,8,3);
s.club.training.camp={start:summerStart,attendance:{}};
const day=Array.from({length:29},(_,i)=>dayFromDate(2027,3,1)+i).find(d=>{s.clock.day=d;return campReason(s)==='';});
assert.ok(day,'3月に手配できる日がある');
s.clock.day=day;
const booked=coachAction(s,'camp');
assert.equal(booked.club.training.camp.start,day);assert.ok(isCampDay(booked,day)&&isCampDay(booked,day+2)&&!isCampDay(booked,day+3));
const again=structuredClone(booked);again.club.actions={day:0,slots:[]};again.clock.day=day;
assert.match(campReason(again),/春合宿は手配済み/);
assert.match(campReason(Object.assign(structuredClone(s),{clock:{...s.clock,day:dayFromDate(2027,3,30)}})),/空いている3日間/);

// 効果は夏と同じ（全日参加の5〜6人が飛躍）。報告は春合宿の日付で届く
const ids=ownPlayers(booked).filter(isActivePlayer).map(p=>p.id);
for(let d=0;d<CAMP_DAYS;d++){booked.clock.day=day+d;recordCampDay(booked,day+d,ids);}
const rep=booked.inbox.findLast(e=>e.kind==='camp'),n=rep.params.players.length;
assert.ok(n===CAMP_BREAK_MIN||n===CAMP_BREAK_MIN+1,`人数 ${n}`);assert.equal(calendar(rep.day).month,3);
assert.deepEqual(checkState(booked),[]);assert.deepEqual(deserialize(serialize(booked)),booked);
acknowledgeReport(booked,opens[1].id);
console.log(`OK 春合宿: 期間・案内・夏と別枠・飛躍${n}人`);
