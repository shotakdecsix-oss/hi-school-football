import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {dayFromDate} from '../clock.js';
import {financeMonth} from '../finance.js';
import {processTrainingDay,changeWeek} from '../training.js';
import {advanceDay} from '../advance.js';
import {ownPlayers,primaryPosition} from '../players.js';
import {buyEquipment,upgradeEquipment,repairEquipment,setStandardUse,equipBonus,equipActions,equipmentMonth,dueSlots,slotOf,slotBonus,validEquipment,recordEquipmentUse} from '../equipment.js';
import {EQUIP_PRICE,EQUIP_CAP,ENV_CAP,ITEMS} from '../../data/equipment-upgrades.js';
import {AB} from '../../engine/abil.js';

const base=()=>{const s=newGame(5);s.club.finance.budget=100;return s;};
// 標準品: 加点0・保存項目なし
let s=base();assert.equal(s.club.gear,undefined);assert.equal(equipBonus(s,'physical'),0);assert.deepEqual(checkState(s),[]);
assert.deepEqual(s.club.equipment,[],'既存の club.equipment は触らない');
// 購入: 予算から引く・二重購入の防止・予算不足
let b=buyEquipment(s,'shoes','shoes_1');assert.equal(b.club.finance.budget,100-EQUIP_PRICE.buy);assert.equal(s.club.finance.budget,100,'元は不変');
assert.equal(equipBonus(b,'physical'),0.05);assert.equal(equipBonus(b,'basic'),0);
assert.throws(()=>buyEquipment(b,'shoes','shoes_1'),/購入済み/);
assert.throws(()=>buyEquipment(s,'shoes','gear_tech'),/購入できません/);
const poor=base();poor.club.finance.budget=EQUIP_PRICE.buy-1;assert.throws(()=>buyEquipment(poor,'gear','gear_tech'),/不足/);
assert.equal(equipActions(poor,'gear').every(a=>!a.ok),true);assert.equal(equipActions(s,'gear')[0].after,100-EQUIP_PRICE.buy,'支出後の残額を購入前に出せる');
// 器具は重点を選ぶ。枠が重なっても上限
let g=buyEquipment(buyEquipment(s,'gear','gear_body'),'shoes','shoes_1');
assert.equal(equipBonus(g,'physical'),Math.min(EQUIP_CAP,0.10));assert.equal(equipBonus(g,'physical')<=EQUIP_CAP,true);
// アップグレード（高性能／耐久）・購入前は不可
assert.throws(()=>upgradeEquipment(s,'shoes','shoes_pro'),/できる装備がありません/);
assert.deepEqual(equipActions(b,'shoes').map(action=>action.itemId),['shoes_1_plus']);
let u=upgradeEquipment(b,'shoes','shoes_1_plus');assert.equal(u.club.finance.budget,100-EQUIP_PRICE.buy-EQUIP_PRICE.upgrade);assert.equal(equipBonus(u,'physical'),0.055);
assert.equal(ITEMS[slotOf(u,'shoes').itemId].dur,180);
assert.throws(()=>upgradeEquipment(u,'shoes','shoes_tough'),/できる装備がありません/);
assert.throws(()=>upgradeEquipment(b,'shoes','gear_tech_pro'),/できません/);
// 摩耗: 通常練習の使用コマだけ数える（休養・試合・不参加は数えない）。月初に反映・二重処理なし
const wk=Array.from({length:7},()=>({menu:'physical',intensity:'normal'}));
let t=buyEquipment(base(),'shoes','shoes_1');t=changeWeek(t,wk);
const run=(st,days)=>{for(let i=0;i<days;i++){st=advanceDay(st,{force:true}).state;}return st;};
const d0=t.clock.day;let w=run(t,6);const used=w.club.gear.shoes.usesSinceWear;assert.ok(used>=10,'通常練習の使用コマが積もる '+used);
let rest=changeWeek(buyEquipment(base(),'shoes','shoes_1'),Array.from({length:7},()=>({menu:'rest',intensity:'normal'})));rest=run(rest,6);assert.equal(rest.club.gear.shoes.usesSinceWear,0,'休養は数えない');
let tech=changeWeek(buyEquipment(base(),'shoes','shoes_1'),Array.from({length:7},()=>({menu:'pass',intensity:'normal'})));tech=run(tech,6);assert.equal(tech.club.gear.shoes.usesSinceWear,0,'対応しない練習は数えない');
// 月初の反映: 良好→消耗→整備時期。整備時期は標準品と同じ・消耗は半分
const m=buyEquipment(base(),'shoes','shoes_1');const dur=ITEMS.shoes_1.dur;
const set=(use,mo)=>{const x=structuredClone(m);x.club.gear.shoes.usesSinceWear=use;x.club.gear.lastWearMonth=0;x.clock.day=dayFromDate(2026,mo,1);equipmentMonth(x);return x;};
assert.equal(set(dur*0.4,5).club.gear.shoes.condition,'good');const wn=set(dur*0.6,5),du=set(dur,5);
assert.equal(wn.club.gear.shoes.condition,'worn');assert.equal(du.club.gear.shoes.condition,'due');
assert.equal(equipBonus(wn,'physical'),0.025);assert.equal(equipBonus(du,'physical'),0);assert.deepEqual(dueSlots(du),['shoes']);
const again=structuredClone(du);equipmentMonth(again);assert.deepEqual(again,du,'同月の二重処理なし');
// 修理: 耐久だけ回復・level 維持・まとめて一括・良好な物は対象外
du.club.finance.budget=50;const r=repairEquipment(du);assert.equal(r.club.finance.budget,50-EQUIP_PRICE.repair);assert.equal(r.club.gear.shoes.condition,'good');assert.equal(r.club.gear.shoes.usesSinceWear,0);assert.equal(r.club.gear.shoes.level,1);assert.equal(equipBonus(r,'physical'),0.05);
assert.throws(()=>repairEquipment(r),/必要な装備がありません/);
// 標準品の使用の選択（整備時期でも切替・無料・戻せる）
const sd=setStandardUse(wn,'shoes',true);assert.equal(equipBonus(sd,'physical'),0);assert.equal(sd.club.finance.budget,wn.club.finance.budget);assert.equal(equipBonus(setStandardUse(sd,'shoes',false),'physical'),0.025);
// 保存→読み込み・不正な記録の検出・旧セーブ（gear なし）は未購入
assert.deepEqual(checkState(deserialize(serialize(wn))),[]);assert.equal(deserialize(serialize(s)).club.gear,undefined);
const bad=structuredClone(wn);bad.club.gear.shoes.itemId='gear_tech';assert.equal(validEquipment(bad),false);
for(const [itemId,dur,bonus] of [['shoes_pro',120,.06],['shoes_tough',240,.05]]){
  const old=structuredClone(b);
  Object.assign(old.club.gear.shoes,{itemId,level:2,condition:'worn',usesSinceWear:dur/2});
  const loaded=deserialize(serialize(old));
  assert.deepEqual(loaded.club.gear,old.club.gear);
  assert.equal(slotBonus(slotOf(loaded,'shoes')),bonus/2);
  assert.equal(ITEMS[itemId].dur,dur);
  assert.equal(slotBonus(slotOf(repairEquipment(loaded,['shoes']),'shoes')),bonus);
}

for(const [slot,item,menu,ability,keeper] of [
  ['gkGloves','gk_gloves','defense','GKC',true],
  ['reboundBoard','rebound_board','pass','PAS',false],
  ['shotTarget','shot_target','shoot','SHT',false],
]){
  const bought=buyEquipment(base(),slot,item+'_1');
  assert.equal(bought.club.finance.budget,92);
  assert.equal(equipBonus(bought,menu,ability,keeper),0.02);
  assert.equal(equipBonus(bought,menu,ability,!keeper),0);
  assert.equal(equipBonus(bought,menu,'SPD',keeper),0);
  assert.equal(equipBonus(bought,'rest',ability,keeper),0);
  const upgraded=upgradeEquipment(bought,slot,item+'_plus');
  assert.equal(upgraded.club.finance.budget,80);
  assert.equal(equipBonus(upgraded,menu,ability,keeper),0.025);
  assert.deepEqual(deserialize(serialize(upgraded)).club.gear,upgraded.club.gear);
  recordEquipmentUse(upgraded,[menu],!keeper,keeper);
  assert.equal(slotOf(upgraded,slot).usesSinceWear,0,'対象の選手が不参加');
  recordEquipmentUse(upgraded,[menu],keeper,!keeper);
  assert.equal(slotOf(upgraded,slot).usesSinceWear,1);

  const start=changeWeek(base(),Array.from({length:7},()=>({menu,intensity:'normal'})));
  const equipped=buyEquipment(start,slot,item+'_1');
  processTrainingDay(start,0);processTrainingDay(equipped,0);
  const player=ownPlayers(start).find(p=>(primaryPosition(p)==='GK')===keeper);
  const points=state=>state.club.training.progress[player.id].points;
  assert.ok(points(equipped)[AB[ability]]>points(start)[AB[ability]],item);
  assert.equal(points(equipped)[AB.SPD],points(start)[AB.SPD],item);
}
assert.equal(equipActions(g,'gkGloves')[0].capped[0].menu,'defense');
const turfForWarning=structuredClone(u);
turfForWarning.schools[turfForWarning.ownSchool].facility=3;
assert.deepEqual(equipActions(turfForWarning,'gkGloves')[0].capped,[],'人工芝でも5.5%の靴との併用には余地がある');
Object.assign(turfForWarning.club.gear.shoes,{itemId:'shoes_pro'});
assert.deepEqual(equipActions(turfForWarning,'gkGloves')[0].capped,[{menu:'defense',abilities:['GKC','GKR','GK1']}]);
// 効果: 装備なしの練習結果は従来と同じ・装備ありは増える・上限（ENV_CAP）を超えない
const train=(st,days)=>{st=changeWeek(st,Array.from({length:7},()=>({menu:'physical',intensity:'normal'})));for(let i=0;i<days;i++)st=advanceDay(st,{force:true}).state;return st;};
const pts=st=>ownPlayers(st).reduce((a,p)=>a+st.club.training.progress[p.id].points.reduce((x,y)=>x+y,0)+p.play.ab.reduce((x,y)=>x+y,0)*0,0);
const baseS=train(base(),3),withS=train(buyEquipment(base(),'shoes','shoes_1'),3);
const A=pts(baseS),B=pts(withS);assert.ok(B>A*1.02&&B<A*1.08,`装備ありの練習ポイント ${B} / なし ${A}`);
const ground=newGame(5);ground.schools[ground.ownSchool].facility=3;ground.club.finance.budget=100;ground.club.finance.savings=100;
const gA=pts(train(ground,3)),gB=pts(train(buyEquipment(buyEquipment(ground,'shoes','shoes_1'),'gear','gear_body'),3));assert.ok(gB/gA<=ENV_CAP/1.06+0.002,`人工芝＋装備の上限 ${gB/gA}`);
console.log('equipment ok',(B/A).toFixed(3),(gB/gA).toFixed(3));
