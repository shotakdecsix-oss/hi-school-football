import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {dayFromDate} from '../clock.js';
import {financeMonth,groundGrowth} from '../finance.js';
import {processTrainingDay,changeWeek} from '../training.js';
import {advanceDay} from '../advance.js';
import {ownPlayers,primaryPosition} from '../players.js';
import {equipBonus,equipMenus,cappedTargets,validEquipment} from '../equipment.js';
import {EQUIP_SLOTS,PLANS,planItem,equipSubOf,planCost,setEquipPlan} from '../equipPlans.js';
import {equipOutlook} from '../equipOutlook.js';
import {EQUIP_CAP,ENV_CAP} from '../../data/equipment-upgrades.js';
import {AB} from '../../engine/abil.js';

const base=(budget=100,savings=0)=>{const s=newGame(5);Object.assign(s.club.finance,{budget,savings});return s;};
const month=(s,m,y=2026)=>{const x=structuredClone(s);x.clock.day=dayFromDate(y,m,1);financeMonth(x);return x;};
const choose=(s,plan)=>Object.entries(plan).reduce((x,[slot,level])=>setEquipPlan(x,slot,level),s);
const all=level=>Object.fromEntries(EQUIP_SLOTS.map(slot=>[slot,level]));

// 使っていない部は何も保存せず、月次処理でも引かれない
const none=base();assert.equal(none.club.equipSub,undefined);assert.equal(equipBonus(none,'physical'),0);
const noneNext=month(none,5);assert.equal(noneNext.club.equipSub,undefined);assert.equal(noneNext.club.finance.budget,110);
// 段階の変更は翌月の月次処理から。元の状態は変えない
const picked=setEquipPlan(none,'shoes',2);
assert.equal(none.club.equipSub,undefined);assert.equal(equipBonus(picked,'physical'),0);assert.equal(picked.club.finance.budget,100);
const may=month(picked,5);
assert.equal(equipBonus(may,'physical'),PLANS.shoes.bonus[2]);assert.equal(may.club.finance.budget,100+10-PLANS.shoes.price[2]);
const twice=structuredClone(may);financeMonth(twice);assert.deepEqual(twice,may,'同月の二重引きなし');
const june=month(may,6);assert.equal(june.club.finance.budget,may.club.finance.budget+10-PLANS.shoes.price[2],'毎月引く');
const lowered=setEquipPlan(june,'shoes',0);
assert.equal(equipBonus(lowered,'physical'),PLANS.shoes.bonus[2],'下げても今月は効く');
assert.equal(equipBonus(month(lowered,7),'physical'),0);assert.equal(month(lowered,7).club.finance.budget,june.club.finance.budget+10);
assert.throws(()=>setEquipPlan(none,'shoes',4));assert.throws(()=>setEquipPlan(none,'x',1));assert.throws(()=>setEquipPlan(none,'gear',1,'x'));
// 段階ごとの加点は上限内。全部強でも EQUIP_CAP を超えない
for(const level of [1,2,3])for(const focus of ['tech','body']){
  let s=choose(base(500),all(level));s=month(setEquipPlan(s,'gear',level,focus),5);
  for(const menu of ['basic','pass','shoot','defense','physical','running','setplay','tactics','scrimmage','rest'])
    for(const key of ['SPD','PAS','SHT','GKC'])for(const keeper of [false,true])assert.ok(equipBonus(s,menu,key,keeper)<=EQUIP_CAP);
}
// 枠ごとの対象
for(const [slot,menu,ability,keeper] of [['gkGloves','defense','GKC',true],['reboundBoard','pass','PAS',false],['shotTarget','shoot','SHT',false]]){
  const s=month(setEquipPlan(base(),slot,3),5);
  assert.equal(equipBonus(s,menu,ability,keeper),PLANS[slot].bonus[3]);
  assert.equal(equipBonus(s,menu,ability,!keeper),0);assert.equal(equipBonus(s,menu,'SPD',keeper),0);assert.equal(equipBonus(s,'rest',ability,keeper),0);
  assert.ok(planItem(slot).menus.includes(menu));
  const start=changeWeek(base(),Array.from({length:7},()=>({menu,intensity:'normal'}))),equipped=structuredClone(start);
  equipped.club.equipSub=structuredClone(s.club.equipSub);
  processTrainingDay(start,0);processTrainingDay(equipped,0);
  const player=ownPlayers(start).find(p=>(primaryPosition(p)==='GK')===keeper);
  assert.ok(equipped.club.training.progress[player.id].points[AB[ability]]>start.club.training.progress[player.id].points[AB[ability]],slot);
}
// 払えない月は用具の効果だけ止まる。段階は下がらず、払えれば戻る。ほかの固定費は止めない
const rich=month(choose(base(500),all(3)),5),cost=planCost(equipSubOf(rich).now);
const poor=structuredClone(rich);Object.assign(poor.club.finance,{budget:0,savings:0});
const stopped=month(poor,6);
assert.equal(stopped.club.equipSub.stopped,true);assert.equal(stopped.club.finance.active,true);assert.equal(stopped.club.finance.budget,10,'払えない月は引かない');
assert.equal(equipBonus(stopped,'physical'),0);assert.equal(equipMenus(stopped).size,0);assert.deepEqual(stopped.club.equipSub.now,rich.club.equipSub.now);
assert.deepEqual(checkState(stopped).filter(e=>e.includes('装備')),[]);
const back=structuredClone(stopped);back.club.finance.budget=cost;
assert.equal(month(back,7).club.equipSub.stopped,false);assert.ok(equipBonus(month(back,7),'physical')>0);
const bySavings=structuredClone(poor);bySavings.club.finance.savings=cost;
const paid=month(bySavings,6);assert.equal(paid.club.equipSub.stopped,true,'積立金からは払わない');assert.equal(paid.club.finance.savings,cost);assert.equal(paid.club.finance.budget,10);
// 見通し: 払えなくなる月を返す。足りる組み合わせは null
const out=equipOutlook(choose(base(60),all(3)));assert.ok(out&&out.months>=2&&out.months<12,JSON.stringify(out));
assert.equal(equipOutlook(setEquipPlan(base(),'shotTarget',1)),null);assert.equal(equipOutlook(base()),null);
const untouched=choose(base(60),all(3)),copy=structuredClone(untouched);equipOutlook(untouched);assert.deepEqual(untouched,copy,'見通しは状態を変えない');
// 旧セーブ: level 1→弱、2→中、標準品の使用→なし。読み込みは版を変えない
const gearItem=(itemId,level,extra={})=>({itemId,level,condition:'due',usesSinceWear:200,...extra});
const old=base();old.club.gear={lastWearMonth:1,shoes:gearItem('shoes_pro',2),gear:gearItem('gear_body',1),gkGloves:gearItem('gk_gloves_1',1,{std:true})};
const loaded=deserialize(serialize(old));
assert.deepEqual(checkState(loaded),[]);assert.deepEqual(loaded.club.gear,old.club.gear);assert.equal(loaded.club.equipSub,undefined);
assert.deepEqual(equipSubOf(loaded).now,{shoes:2,gear:1,gkGloves:0,reboundBoard:0,shotTarget:0,focus:'body'});
assert.equal(equipBonus(loaded,'physical'),Math.min(EQUIP_CAP,PLANS.shoes.bonus[2]+PLANS.gear.bonus[1]));
const migrated=month(loaded,5);
assert.equal(migrated.club.gear,undefined);assert.equal(migrated.club.finance.budget,100+10-PLANS.shoes.price[2]-PLANS.gear.price[1],'過去の支出は返さず、月額だけ引く');
assert.deepEqual(deserialize(serialize(migrated)).club.equipSub,migrated.club.equipSub);
assert.equal(setEquipPlan(loaded,'shoes',3).club.gear,undefined);
const bad=structuredClone(migrated);bad.club.equipSub.now.shoes=9;assert.equal(validEquipment(bad),false);
// 上限のため増えない段階を知らせる
assert.ok(cappedTargets(setEquipPlan(setEquipPlan(none,'gear',3,'body'),'shoes',3),'shoes',3).some(t=>t.menu==='physical'));
assert.deepEqual(cappedTargets(setEquipPlan(none,'shoes',1),'shoes',1),[]);
// 効果: 用具なし・停止中は従来と同じ（ビット一致）。ありは増え、ENV_CAP を超えない
const train=(st,days)=>{st=changeWeek(st,Array.from({length:7},()=>({menu:'physical',intensity:'normal'})));for(let i=0;i<days;i++)st=advanceDay(st,{force:true}).state;return st;};
const total=st=>ownPlayers(st).reduce((a,p)=>a+st.club.training.progress[p.id].points.reduce((x,y)=>x+y,0),0);
const withPlan=(st,plan,flag=false)=>{const x=structuredClone(st),p={...equipSubOf(x).now,...plan};x.club.equipSub={now:p,next:{...p},stopped:flag};return x;};
const A=train(base(),3),Z=train(withPlan(base(),all(0)),3),S=train(withPlan(base(),all(3),true),3),B=train(withPlan(base(),{shoes:1}),3);
assert.deepEqual(Z.club.training.progress,A.club.training.progress);assert.deepEqual(S.club.training.progress,A.club.training.progress);
assert.ok(total(B)>total(A)*1.02&&total(B)<total(A)*1.08);
const turf=base(500,500);turf.schools[turf.ownSchool].facility=3;
const gA=total(train(turf,3)),gB=total(train(withPlan(turf,{...all(3),focus:'body'}),3));
assert.ok(gB/gA<=ENV_CAP/groundGrowth(turf)+0.002,`人工芝＋用具の上限 ${gB/gA}`);
// 年度更新をまたいでも壊れない
const yearEnd=month(choose(base(300,100),all(2)),4,2027);
assert.deepEqual(checkState(yearEnd).filter(e=>/装備|運営|資金/.test(e)),[]);assert.equal(yearEnd.club.equipSub.stopped,false);assert.equal(yearEnd.club.equipSub.now.shoes,2);
console.log('equipment ok',(total(B)/total(A)).toFixed(3),(gB/gA).toFixed(3));
