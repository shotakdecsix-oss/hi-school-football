import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {dayFromDate,calendar} from '../clock.js';
import {checkState} from '../check.js';
import {deserialize,serialize} from '../save.js';
import {buyEquipment,equipmentMonth,slotOf} from '../equipment.js';
import {VENDOR_VISITS,VENDOR_RESERVE,pickOffer,recordVendorVisit,validVendorVisit,vendorStatus} from '../vendorVisit.js';
import {EQUIP_PRICE} from '../../data/equipment-upgrades.js';

const at=(s,y,m,d)=>{const x=structuredClone(s);x.clock.day=dayFromDate(y,m,d);return x;};
const base=(seed=5,budget=60)=>{const s=newGame(seed);s.club.finance.budget=budget;return s;};
const visits=s=>s.inbox.filter(n=>n.kind==='vendor');
// 来訪日: 年4回（5/12・8/22・11/10・1/18）。それ以外の日は来ない。二重にならない。同じ状態なら同じ結果。
const s0=base();
for(const v of VENDOR_VISITS){
  const y=v.m>=4?2026:2027,x=at(s0,y,v.m,v.d);recordVendorVisit(x);recordVendorVisit(x);
  assert.equal(visits(x).length,1,`${v.id}: 1件`);assert.equal(visits(x)[0].need,false);assert.ok(validVendorVisit(visits(x)[0]));
  const y2=at(s0,y,v.m,v.d);recordVendorVisit(y2);assert.deepEqual(visits(y2)[0].params,visits(x)[0].params,'決定的');
  assert.deepEqual(checkState(deserialize(serialize(x))),[],'保存・検査を通る');
  const off=at(s0,y,v.m,v.d+1);recordVendorVisit(off);assert.equal(visits(off).length,0,'来訪日以外は来ない');
}
// equipmentMonth（毎日の処理）から呼ばれ、1年(2026/4/1〜2027/3/31)を日ごとに回して頻度を数える
function countYear(s) {
  let x=structuredClone(s);const out=[];
  for(let d=dayFromDate(2026,4,1);d<=dayFromDate(2027,3,31);d++){x.clock.day=d;equipmentMonth(x);}
  return visits(x);
}
// 受信箱の検査（高校モード）: 正しい売り込みは通り、改ざんは弾く。無い（旧セーブ）なら従来どおり
{const x=at(s0,2026,5,12);recordVendorVisit(x);assert.deepEqual(checkState(x),[]);
 const t=structuredClone(x);t.inbox.find(n=>n.kind==='vendor').params.price=-1;assert.ok(checkState(t).includes('業者のお知らせが不正です'));
 const u=structuredClone(x);u.inbox.find(n=>n.kind==='vendor').params.itemId='nothing';assert.ok(checkState(u).includes('業者のお知らせが不正です'));
 const w=structuredClone(x);w.inbox=w.inbox.filter(n=>n.kind!=='vendor');assert.deepEqual(checkState(w),[]);}
const full=countYear(base(5,500));
assert.ok(full.length>=3&&full.length<=4,`年3〜4回（実測 ${full.length}）`);
assert.equal(new Set(full.map(n=>n.params.visit)).size,full.length);
// 予算が足りないときは出ない（修理も買えない額）
const poor=base(5,EQUIP_PRICE.repair-1);
assert.equal(countYear(poor).length,0,'予算不足なら来ない');
assert.equal(pickOffer(poor,2026,'spring'),null);
// 買えるが残りが少ないときは、購入・強化は出ない（予算 < 価格+残し）
const thin=base(5,8+VENDOR_RESERVE-1);assert.equal(pickOffer(thin,2026,'spring'),null,'買うと残りが少ない提案は出さない');
// 予算が十分なら、提案は買える範囲に収まり、加点が増えない（上限）物は出さない
for(let seed=1;seed<=12;seed++){
  const s=base(seed,40),o=pickOffer(s,2026,'spring');
  assert.ok(o&&o.price<=40-VENDOR_RESERVE,'提案は予算内');assert.equal(o.kind,'buy');
}
// 劣化した物があれば、手入れを優先（整備時期 > 消耗）。購入しても勝手に買わない（予算は変わらない）
let w=buyEquipment(base(5,60),'shoes','shoes_1');w.club.gear.shoes.condition='due';
const o=pickOffer(w,2026,'autumn');assert.equal(o.kind,'repair');assert.equal(o.slot,'shoes');assert.equal(o.price,EQUIP_PRICE.repair);
const before=w.club.finance.budget;const x=at(w,2026,11,10);recordVendorVisit(x);assert.equal(x.club.finance.budget,before,'お知らせだけ。自動購入しない');
// 状況の確認: 提案後に買うと「導入済み」
let t=at(base(5,60),2026,5,12);recordVendorVisit(t);const p=visits(t)[0].params;
assert.equal(vendorStatus(t,p).open,true);
t=buyEquipment(t,p.slot,p.itemId);assert.equal(vendorStatus(t,p).open,false);
// 旧セーブ（お知らせなし・gear なし・finance なし）でも壊れない
const old=newGame(7);delete old.club.gear;assert.deepEqual(checkState(deserialize(serialize(old))),[]);equipmentMonth(old);recordVendorVisit(at(old,2026,5,12));
const nofin=at(newGame(8),2026,5,12);delete nofin.club.finance;recordVendorVisit(nofin);assert.equal(visits(nofin).length,0);
// 不正な内容は弾く（UIは読み込みエラー表示にする）
const bad={need:false,params:{...p,slot:'x'}};assert.equal(validVendorVisit(bad),false);assert.equal(validVendorVisit({need:false,params:{...p,vendor:99}}),false);
console.log(`OK 業者の売り込み（年${full.length}回・予算不足で来ない・自動購入なし・旧セーブ）`);
