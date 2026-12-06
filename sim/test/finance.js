import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {deserialize,serialize} from '../save.js';
import {checkState} from '../check.js';
import {dayFromDate} from '../clock.js';
import {FINANCE,FMGR_MONTHLY,fmgrMonthly,financeMonth,upgradeGround,groundGrowth,nextGroundUpgrade} from '../finance.js';
import {venueOf} from '../venue.js';
import {processTrainingDay} from '../training.js';
import {MatchSession} from '../matchSession.js';
import {replayInput} from '../friendly.js';
import {ENGINE_VERSION} from '../../engine/consts.js';

const raw=readFileSync(new URL('../fixtures/v19-match.json',import.meta.url),'utf8'),before=JSON.parse(raw),s=deserialize(raw);
assert.equal(s.meta.schemaVersion,SCHEMA_VERSION);assert.deepEqual(s.persons,before.world.persons);assert.deepEqual(s.matches,before.world.matches);
assert.equal(s.schools[s.ownSchool].facility,0);assert.equal(venueOf(s,null,1,s.ownSchool),'yard');
const record=Object.values(s.matches).find(m=>m.own);
// エンジンの版が違う記録は再生しない（ui/matches.js は要約だけ表示する）。版が同じときだけ通しの再生がチェック値と一致する。
if(record.own.engine===ENGINE_VERSION){const replay=new MatchSession(replayInput(record));replay.advance(Infinity);assert.equal(replay.result().check,record.own.check);}
else assert.ok(record.own.engine<ENGINE_VERSION&&record.own.sum&&typeof record.own.check==='string','別の版の試合記録は要約と値を保持');
assert.ok(replayInput(record).changes.some(c=>c.type==='injsub'),'旧v19の負傷交代記録を保持');
assert.deepEqual(checkState(deserialize(serialize(s))),[]);
let pub=newGame(1),pri=newGame(1,{pref:'kanagawa',schoolKind:'private',level:'weak'});
assert.equal(pub.schools[pub.ownSchool].facility,0);assert.equal(pri.schools[pri.ownSchool].facility,2);
assert.equal(pri.club.finance.budget,FINANCE.private.annual+FINANCE.private.monthly-FINANCE.maintenance[2]/12,'新規開始月の維持費');
assert.throws(()=>upgradeGround(pub),/不足/);
assert.equal(groundGrowth(pri),1.03);
assert.equal(nextGroundUpgrade(pri).step,1,'既存の専用グラウンドを引き継ぐ');
assert.equal(nextGroundUpgrade(pri).target,3);
pub.club.finance.savings=3600;
for(const [price,count,target,start,increment] of [[240,5,2,1,.006],[300,8,3,1.03,.00375]]){
  for(let step=1;step<=count;step++){
    const offer=nextGroundUpgrade(pub),school=pub.schools[pub.ownSchool],savings=pub.club.finance.savings;
    assert.deepEqual([offer.price,offer.step,offer.count,offer.target],[price,step,count,target]);
    const result=upgradeGround(pub);
    assert.equal(result.club.finance.savings,savings-price);
    assert.equal(pub.club.finance.savings,savings,'元の状態は不変');
    assert.equal(result.schools[pub.ownSchool].facility,step===count?target:school.facility);
    assert.ok(Math.abs(groundGrowth(result)-(start+step*increment))<1e-12);
    assert.equal(result.club.finance.groundStep,step===count?undefined:step);
    pub=deserialize(serialize(result));
  }
}
assert.equal(pub.club.finance.savings,0);
assert.equal(groundGrowth(pub),1.06);
assert.equal(nextGroundUpgrade(pub),null);
assert.throws(()=>upgradeGround(pub),/これ以上/);
pub.clock.day=dayFromDate(2026,5,1);financeMonth(pub);const once=structuredClone(pub);financeMonth(pub);assert.deepEqual(pub,once,'同月の二重計上なし');
const annual=newGame(7);for(let m=5;m<=16;m++){annual.clock.day=dayFromDate(2026+(m>12?1:0),(m-1)%12+1,1);financeMonth(annual);}
assert.equal(annual.club.finance.savings,FINANCE.public.annual+FINANCE.public.monthly*12,'年度末に残額を積立へ');
assert.equal(annual.club.finance.budget,FINANCE.public.annual+FINANCE.public.monthly,'新年度予算と4月分');
const a=newGame(4),b=structuredClone(a);b.schools[b.ownSchool].facility=3;
a.club.training.overrides[0]={menu:'pass',intensity:'normal',pm:{menu:'pass',intensity:'normal'}};b.club.training.overrides[0]=structuredClone(a.club.training.overrides[0]);
a.clock.day=b.clock.day=1;processTrainingDay(a,0);processTrainingDay(b,0);
const id=a.schools[a.ownSchool].roster[0];assert.ok(b.club.training.progress[id].points.some((x,k)=>x>a.club.training.progress[id].points[k]),'練習に効果');
b.club.finance.active=false;assert.equal(groundGrowth(b),1,'停止中の効果は0');
const poor=newGame(5);poor.schools[poor.ownSchool].facility=3;poor.club.finance.budget=0;poor.club.finance.savings=0;
const monthly=FINANCE.public.monthly;try{FINANCE.public.monthly=0;poor.clock.day=dayFromDate(2026,5,1);financeMonth(poor);assert.equal(poor.club.finance.active,false);assert.equal(groundGrowth(poor),1);assert.equal(poor.club.finance.savings,0);}finally{FINANCE.public.monthly=monthly;}
const fallback=newGame(8);fallback.schools[fallback.ownSchool].facility=3;fallback.club.finance.budget=0;fallback.club.finance.savings=5;
try{FINANCE.public.monthly=0;fallback.clock.day=dayFromDate(2026,5,1);financeMonth(fallback);assert.equal(fallback.club.finance.savings,2);assert.equal(fallback.club.finance.active,true);}finally{FINANCE.public.monthly=monthly;}
// B52 女性マネージャーの固定費
{
  const a=newGame(21),b=structuredClone(a);b.club.fmgr={day:b.clock.day,n:1};
  assert.equal(fmgrMonthly(a),0);assert.equal(fmgrMonthly(b),FMGR_MONTHLY);
  for(const x of [a,b]){x.clock.day=dayFromDate(2026,5,1);financeMonth(x);}
  assert.equal(a.club.finance.budget-b.club.finance.budget,FMGR_MONTHLY,'いる月だけ毎月の費用が引かれる（なしは従来どおり）');
  const c=structuredClone(b);financeMonth(c);assert.deepEqual(c.club.finance,b.club.finance,'同月の二重引きなし');
  const p=newGame(22);p.club.fmgr={day:p.clock.day,n:1};p.club.finance.budget=0;p.club.finance.savings=FMGR_MONTHLY-1;
  const m=FINANCE.public.monthly;try{FINANCE.public.monthly=0;p.clock.day=dayFromDate(2026,5,1);financeMonth(p);assert.equal(p.club.finance.active,false,'払えない月は他の固定費と同じく停止');assert.equal(p.club.finance.savings,FMGR_MONTHLY-1,'払えない月は引かれない');}finally{FINANCE.public.monthly=m;}
  assert.deepEqual(checkState(b),[]);
}
const broken=structuredClone(s);broken.club.finance.savings=-1;assert.ok(checkState(broken).includes('運営の記録が不正です'));
console.log('OK 旧v19試合・会場・人物保持、予算・整備・月次重複防止と練習効果');
