// B100 段2: 主将の下駄・任命/解任のやる気・特別な番号（保存 版29）・歴代・開始時の 1〜11。状態を直接作る（特定のシードの出来事に頼らない）。
import assert from 'node:assert/strict';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {pack,unpack,serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {ownPlayers,isActivePlayer,changeShirtNumber,assignShirtNumbers,aceNumbers,toggleAceNumber,validAceNumbers,numberHistory,ACE_MAX} from '../players.js';
import {setCaptain} from '../captain.js';
import {captainBoost,captainBoostOf,teamMoodBoostOf,fmgrBoostOf,playerMood,moodMatchFactor,MOOD_CAPTAIN_ON,MOOD_CAPTAIN_OFF,MOOD_ACE_ON,MOOD_ACE_OFF} from '../playerMood.js';
import {baseSetup,engineAbilities} from '../friendly.js';
import {AB} from '../../engine/abil.js';

assert.equal(SCHEMA_VERSION,30);
assert.equal(ACE_MAX,3);
const s0=newGame(11),ps=ownPlayers(s0).filter(isActivePlayer);
const mor=(s,id)=>s.persons[id].play.cond.morale;
const setMor=(s,id,v)=>{s.persons[id].play.cond.morale=v;};

// 1. 新しいゲーム: 特別な番号は [10]、先発は 1〜11、検査が通る
{
  assert.deepEqual(s0.club.aceNos,[10]);assert.deepEqual(checkState(s0),[]);
  for(const seed of [3,11,29]){const s=newGame(seed);
    assert.deepEqual(baseSetup(s).selection.slice(0,11).map(id=>s.persons[id].play.no).sort((a,b)=>a-b),[1,2,3,4,5,6,7,8,9,10,11]);}
}
// 2. 保存と復元・版28からの移行（10番を入れるだけ。背番号・やる気は書き換えない）
{
  const s=toggleAceNumber(s0,7);
  assert.deepEqual(deserialize(serialize(s)),s);
  const d=pack(s0);d.schemaVersion=d.meta.schemaVersion=28;delete d.world.club.aceNos;
  if(d.world.club.training?.ratingModel===SCHEMA_VERSION)d.world.club.training.ratingModel=28;
  const raw=JSON.stringify(d),m=unpack(JSON.parse(raw));
  assert.equal(JSON.stringify(d),raw,'移行で入力を書き換えない');
  assert.equal(m.meta.schemaVersion,SCHEMA_VERSION);assert.deepEqual(m.club.aceNos,[10]);
  assert.deepEqual(m,s0,'版28から移行した状態は、同じ内容の版29と一致');
  assert.deepEqual(checkState(m),[]);
}
// 3. 検査: 範囲 1〜99・重複なし・最大3つ（空は可）
{
  for(const bad of [[0],[100],[10,10],[1,2,3,4],[1.5],'10',null]){const s=structuredClone(s0);s.club.aceNos=bad;assert.ok(checkState(s).includes('特別な背番号が不正です'),String(bad));}
  for(const ok of [[],[7],[1,10,99]]){assert.ok(validAceNumbers(ok));const s=structuredClone(s0);s.club.aceNos=ok;assert.deepEqual(checkState(s),[]);}
}
// 4. 特別な番号の設定・解除（最大3つ。設定・解除だけではやる気は変わらない）
{
  let s=toggleAceNumber(s0,9);s=toggleAceNumber(s,1);assert.deepEqual(aceNumbers(s),[1,9,10]);
  assert.throws(()=>toggleAceNumber(s,7),/3つまで/);
  s=toggleAceNumber(s,10);assert.deepEqual(aceNumbers(s),[1,9]);
  assert.deepEqual(ps.map(p=>mor(s,p.id)),ps.map(p=>mor(s0,p.id)));
}
// 5. 特別な番号を渡す +5・外れる −5（入れ替え・1人ずつ・空き番号への移動）。特別どうしの移動は変えない
{
  const s=structuredClone(s0),ace=ps.find(p=>p.play.no===10),other=ps.find(p=>p.play.no===14);
  setMor(s,ace.id,50);setMor(s,other.id,50);
  const t=changeShirtNumber(s,other.id,10,ace.id);
  assert.equal(mor(t,other.id),50+MOOD_ACE_ON);assert.equal(mor(t,ace.id),50+MOOD_ACE_OFF);
  const u=assignShirtNumbers(s,{[other.id]:10,[ace.id]:14});assert.deepEqual(u.persons,t.persons);
  const used=new Set(ownPlayers(s).map(p=>p.play.no)),free=[...Array(99)].map((_,i)=>i+1).find(n=>n>11&&!used.has(n));
  const v=assignShirtNumbers(s,{[ace.id]:free});assert.equal(mor(v,ace.id),50+MOOD_ACE_OFF);
  const w=toggleAceNumber(s,9),nine=ps.find(p=>p.play.no===9);setMor(w,nine.id,50);
  const x=changeShirtNumber(w,nine.id,10,ace.id);assert.equal(mor(x,nine.id),50);assert.equal(mor(x,ace.id),50);
  // 開始時の割り当て（mood:false）はやる気を変えない
  const y=assignShirtNumbers(s,{[other.id]:10,[ace.id]:14},{mood:false});assert.equal(mor(y,other.id),50);assert.equal(mor(y,ace.id),50);
  // やる気は 0〜100 に収める
  setMor(s,other.id,98);assert.equal(mor(changeShirtNumber(s,other.id,10,ace.id),other.id),100);
}
// 6. 主将: 任命 +5、外す −8（交代でも）、同じ人は何もしない。下駄は 0〜+4（主将なし 0）
{
  const s=structuredClone(s0),[a,b]=ps;setMor(s,a.id,50);setMor(s,b.id,50);
  assert.equal(captainBoostOf(s),0);assert.equal(teamMoodBoostOf(s),fmgrBoostOf(s));
  const t=setCaptain(s,a.id);assert.equal(mor(t,a.id),50+MOOD_CAPTAIN_ON);assert.equal(setCaptain(t,a.id),t);
  const u=setCaptain(t,b.id);assert.equal(mor(u,a.id),50+MOOD_CAPTAIN_ON+MOOD_CAPTAIN_OFF);assert.equal(mor(u,b.id),50+MOOD_CAPTAIN_ON);
  const v=setCaptain(u,null);assert.equal(mor(v,b.id),50+MOOD_CAPTAIN_ON+MOOD_CAPTAIN_OFF);assert.equal(captainBoostOf(v),0);
  assert.deepEqual(checkState(v),[]);
  const mk=(ldr,coop)=>{const p=structuredClone(a);p.play.ab[AB.LDR]=ldr*10;p.pers.coop=coop;return p;};
  assert.equal(captainBoost(mk(15,100)),4);assert.equal(captainBoost(mk(20,100)),4);assert.equal(captainBoost(mk(10,50)),2);
  assert.equal(captainBoost(mk(5,0)),0);assert.equal(captainBoost(mk(1,0)),0);
  const r=structuredClone(a);r.life.now.role='retired-player';assert.equal(captainBoost(r),0);
  const w=structuredClone(t);w.persons[a.id].play.ab[AB.LDR]=150;w.persons[a.id].pers.coop=100;
  assert.equal(captainBoostOf(w),4);assert.equal(teamMoodBoostOf(w),fmgrBoostOf(w)+4);
  assert.equal(playerMood(w.persons[b.id],w.clock.day,teamMoodBoostOf(w)).motivation,Math.min(100,mor(w,b.id)+teamMoodBoostOf(w)));
  // 下駄 +4 の試合の能力: 効く能力だけ ×(1+0.004)。ほかは変わらない
  const p=w.persons[b.id],x=engineAbilities(p,'CM',0),y=engineAbilities(p,'CM',4);
  y.forEach((v,k)=>{if(x[k]>0)assert.ok(Math.abs(v/x[k]-1)<=0.0041,`${k} ${v/x[k]}`);});
  assert.ok(Math.abs(moodMatchFactor(p,4)/moodMatchFactor(p,0)-1)<0.0041);
}
// 7. 歴代: 年度の記録（squad・captain）から。squad の無い年度は archive.numbers から（学年なし）
{
  const s=structuredClone(s0),[a,b,c]=ps;
  s.archive.seasons=[{year:2027,squad:[[b.id,10,'AM',2]],captain:b.id,results:[],awards:[],notes:[]},{year:2026,squad:[[a.id,10,'FW',3]],captain:c.id,results:[],awards:[],notes:[]}];
  s.archive.numbers={2026:{10:a.id},2027:{10:b.id},2028:{10:c.id}};
  assert.deepEqual(numberHistory(s,10),[{year:2026,id:a.id,grade:3,pos:'FW',captain:false},{year:2027,id:b.id,grade:2,pos:'AM',captain:true},{year:2028,id:c.id,grade:null,pos:null,captain:false}]);
  assert.deepEqual(numberHistory(s,77),[]);assert.deepEqual(numberHistory(s0,10),[]);
}
console.log('OK B100 段2 主将と特別な番号');
