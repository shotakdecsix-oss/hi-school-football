import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {dayFromDate} from '../clock.js';
import {recruitingOpen,recruitmentAction,discoverRecruit,openRecruiting} from '../recruiting.js';
import {QUARTERS,quarterOf,nextEvents,yearCycle} from '../yearCycle.js';

const at=(s,y,m,d)=>{const x=structuredClone(s);x.clock.day=dayFromDate(y,m,d);return x;};
const s=newGame(31);
// 視察・勧誘は10月〜翌1月末
for(const [y,m,d,open] of [[2026,9,30,false],[2026,10,1,true],[2026,12,31,true],[2027,1,31,true],[2027,2,1,false],[2027,3,31,false],[2027,4,1,false]])
  assert.equal(recruitingOpen(at(s,y,m,d)),open,`${y}-${m}-${d}`);
const jan=openRecruiting(at(s,2027,1,31));assert.ok(jan.recruit.pool.length>0,'1月31日までは候補が出る');
const feb=at(jan,2027,2,1);
assert.throws(()=>recruitmentAction(feb,feb.recruit.pool[0],'scout'),/1月末/);
assert.throws(()=>discoverRecruit(feb),/1月末/);
// 候補は2月以降も残り、年度更新で入部の決定に使われる
assert.ok(feb.recruit.pool.length>0);
// 四半期
assert.equal(QUARTERS.length,4);
assert.deepEqual(QUARTERS.flatMap(q=>q.months).sort((a,b)=>a-b),[1,2,3,4,5,6,7,8,9,10,11,12]);
for(const [m,name] of [[4,'4〜6月'],[7,'7〜9月'],[12,'10〜12月'],[2,'1〜3月']])assert.equal(quarterOf(m).name,name);
// 次の予定3つ（日付順・年またぎ）
const dec=at(s,2026,12,5),ev=nextEvents(dec);
assert.equal(ev.length,3);assert.ok(ev.every((e,i)=>i===0||ev[i-1].day<=e.day));
assert.ok(nextEvents(at(s,2027,1,10),9).some(e=>e.id==='recruitClose'));
const mar=nextEvents(at(s,2027,3,25),9);assert.ok(mar.some(e=>e.id==='transition'));
assert.ok(nextEvents(at(s,2027,3,31),1)[0].id==='transition'||nextEvents(at(s,2027,3,31),1)[0].id==='match');
assert.ok(nextEvents(at(s,2027,4,1),3).length===3,'年度更新の翌日も3つ出る');
assert.equal(yearCycle(dec).quarter.name,'10〜12月');
console.log('OK 勧誘は1月末で閉じる・四半期の暦・次の予定3つ');
