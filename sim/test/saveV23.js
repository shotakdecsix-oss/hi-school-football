// 版23（B55 女性マネージャーの複数人化）: club.fmgr に人数 n。版22→23の移行（n=1）、0〜4人の境界、逓減、固定費の月次、保存→読み込み。
// 状態を直接作る。特定のシードに頼らない。
import assert from 'node:assert/strict';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {pack,unpack,unpackBundle,serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {advanceDay} from '../advance.js';
import {ownPlayers} from '../players.js';
import {welcomeFemaleManager,dismissFemaleManager,femaleManagerCount,hasFemaleManager} from '../captain.js';
import {playerMood,reviewPlayerMood,moodTrainingFactor,moodMatchFactor,moodAffectsAbility,FMGR_BOOST,FMGR_MAX,fmgrBoost,fmgrBoostOf} from '../playerMood.js';
import {engineAbilities,prepareFriendly,baseSetup} from '../friendly.js';
import {primaryPosition} from '../players.js';
import {FMGR_MONTHLY,fmgrMonthly,financeMonth,FINANCE} from '../finance.js';
import {dayFromDate} from '../clock.js';
import {readReports} from './reportHelpers.js';
import {sameStyles,cohesionV24} from './oldCohesion.js';

assert.equal(SCHEMA_VERSION,32);
assert.equal(FMGR_MAX,3);
assert.equal(FMGR_MONTHLY,5);
const withN=(s,n)=>{const x=structuredClone(s);x.club.fmgr=n?{day:s.clock.day,n}:null;return x;};
const grow=(s,k)=>{for(let i=0;i<k;i++)s=welcomeFemaleManager(s);return s;};

// 1. 版22の保存 → 23。fmgr {day} は n=1、null は null。評価の見込みは作り直さない。
{
  let base=newGame(31);for(let i=0;i<10;i++)base=advanceDay(readReports(base)).state; // 評価の見込み（ratingModel）ができた状態
  assert.equal(base.club.training.ratingModel,SCHEMA_VERSION);
  sameStyles(base);
  for(const n of [0,1]){
    const s=withN(base,n),d=pack(s),before=JSON.stringify(d);
    d.schemaVersion=d.meta.schemaVersion=22;
    d.world.club.fmgr=n?{day:s.clock.day}:null;
    d.world.club.training.ratingModel=22;cohesionV24(d.world);
    const raw=JSON.stringify(d),m=unpack(JSON.parse(raw));
    assert.equal(JSON.stringify(d),raw,'移行で入力を書き換えない');
    assert.equal(m.meta.schemaVersion,SCHEMA_VERSION);
    assert.deepEqual(m.club.fmgr,n?{day:s.clock.day,n:1}:null);
    assert.equal(m.club.training.ratingModel,SCHEMA_VERSION);
    assert.deepEqual(m,s,'版22から移行した状態は、同じ内容の版23の状態と一致');
    assert.deepEqual(checkState(m),[]);
    assert.notEqual(before,undefined);
    // 一括書き出し（版22の枠）も読める
    const b=unpackBundle({format:'hsf-saves',schemaVersion:22,slots:[{id:'manual1',data:JSON.parse(raw)}]});
    assert.deepEqual(b[0].state,s);
  }
}

// 2. 版22の保存は従来と同じ動き（1人: やる気の式・固定費・日が進んだ結果）
{
  const base=newGame(32);
  // やる気の保存値の更新は、人数にかかわらず従来の式（下駄は保存しない。読むときだけ足す）
  const p0=ownPlayers(base)[0];
  for(const dis of [0,10,30,60,100]){
    const mk=()=>{const p=structuredClone(p0);p.play.cond.morale=70;p.play.cond.concerns={playingTime:dis,workload:0,missedWeeks:0};return p;};
    const ref=mk(),{motivation,dissatisfied}=playerMood(ref,7),stab=ref.pers?.stab??50;
    const drift=Math.sign(50-motivation)*Math.min(stab>=60?1:stab<40?3:2,Math.abs(50-motivation));
    const old=Math.max(0,Math.min(100,motivation+drift-Math.floor(dissatisfied/(15+stab/5))));
    const p=mk();reviewPlayerMood(p,7,{teamPlayed:false,minutes:0});assert.equal(p.play.cond.morale,old,`従来の式と同じ（不満${dis}）`);
  }
  // 固定費・日が進んだ結果: 版22から移行した状態と、版23で n=1 を直接作った状態は、同じ日数を進めても一致
  const direct=withN(base,1),d=pack(direct);
  d.schemaVersion=d.meta.schemaVersion=22;d.world.club.fmgr={day:direct.clock.day};cohesionV24(d.world);
  let a=unpack(d),b=direct;
  assert.equal(fmgrMonthly(a),FMGR_MONTHLY);
  for(let i=0;i<45;i++){a=advanceDay(readReports(a)).state;b=advanceDay(readReports(b)).state;}
  assert.deepEqual(a,b);assert.deepEqual(checkState(a),[]);
  assert.deepEqual(a.club.fmgr,{day:direct.clock.day,n:1});
}

// 3. 0・1・2・3・4人の境界（雇う・減らす・検査）
{
  const s=newGame(33);
  assert.equal(femaleManagerCount(s),0);assert.equal(hasFemaleManager(s),false);
  assert.throws(()=>dismissFemaleManager(s),/いません/);
  const d0=s.clock.day;let x=s;
  for(const n of [1,2,3]){
    x=welcomeFemaleManager(x);
    assert.equal(femaleManagerCount(x),n);assert.equal(hasFemaleManager(x),true);
    assert.deepEqual(x.club.fmgr,{day:d0,n},'人数だけが増える（最初に迎えた日は変わらない）');
    assert.deepEqual(checkState(x),[]);
  }
  const full=x;
  assert.throws(()=>welcomeFemaleManager(full),/3人まで/);
  assert.equal(femaleManagerCount(full),3,'上限を超えない（元の状態も変わらない）');
  for(const n of [2,1]){x=dismissFemaleManager(x);assert.equal(x.club.fmgr.n,n);assert.deepEqual(checkState(x),[]);}
  x=dismissFemaleManager(x);assert.equal(x.club.fmgr,null,'0人は null に戻る');assert.deepEqual(x,s);
  assert.equal(s.club.fmgr,null,'元の状態を書き換えない');
  // 検査: 0人（n=0 の入れ物）・4人・小数・n なし・余分なキー・日付の範囲外 は不正。1〜3人は正しい。
  const bad=['女性マネージャーが不正です'];
  const chk=fm=>{const t=structuredClone(s);t.club.fmgr=fm;return checkState(t);};
  for(const fm of [{day:0,n:0},{day:0,n:4},{day:0,n:1.5},{day:0,n:'1'},{day:0},{n:1},{day:0,n:1,x:1},{day:-1,n:1},{day:s.clock.day+1,n:1}])assert.deepEqual(chk(fm),bad,JSON.stringify(fm));
  for(const n of [1,2,3])assert.deepEqual(chk({day:0,n}),[]);
  assert.deepEqual(chk({n:2,day:0}),[],'キーの順は問わない');
  assert.deepEqual(chk(null),[]);
}

// 4. やる気の下駄（案B）: 保存値は変えず、読むときだけ +3/+6/+9（直線）。上限100。払えない月は止まる。
{
  assert.deepEqual(FMGR_BOOST,[0,3,6,9]);assert.deepEqual([0,1,2,3].map(fmgrBoost),[0,3,6,9]);
  assert.equal(fmgrBoost(-1),0);assert.equal(fmgrBoost(undefined),0);assert.equal(fmgrBoost(4),9,'範囲外は端に丸める');
  const base=newGame(34),p0=ownPlayers(base)[0];
  const at=(m,o={})=>{const p=structuredClone(p0);p.play.cond.morale=m;p.play.cond.concerns={playingTime:o.dis??0,workload:0,missedWeeks:0};return p;};
  // 読む値: 保存値+下駄（0〜100）。保存値は変わらない。下駄なし（省略）は従来と同じ。
  for(const [m,b,want] of [[50,0,50],[50,3,53],[50,9,59],[91,9,100],[100,9,100],[0,3,3],[98,3,100]]){
    const p=at(m);assert.equal(playerMood(p,7,b).motivation,want,`保存${m}+下駄${b}`);assert.equal(p.play.cond.morale,m,'保存値は変わらない');
  }
  assert.deepEqual(playerMood(at(60),7),playerMood(at(60),7,0));assert.equal(playerMood(at(60),7).motivation,60);
  // 練習・試合の効きは「読む値」で決まる（上限100で止まる）
  for(const [m,b] of [[50,3],[50,6],[50,9],[30,9],[95,9],[100,9]]){
    const eff=Math.min(100,m+b);
    assert.equal(moodTrainingFactor(at(m),7,b),moodTrainingFactor(at(eff),7),`練習 保存${m}+下駄${b}`);
    assert.equal(moodMatchFactor(at(m),b),moodMatchFactor(at(eff)),`試合 保存${m}+下駄${b}`);
  }
  assert.ok(moodTrainingFactor(at(50),7,9)>moodTrainingFactor(at(50),7,6)&&moodTrainingFactor(at(50),7,6)>moodTrainingFactor(at(50),7,3)&&moodTrainingFactor(at(50),7,3)>moodTrainingFactor(at(50),7,0));
  assert.ok(Math.abs(moodTrainingFactor(at(50),7,9)-1.072)<1e-9,'練習は 1点あたり0.8%（3人で×1.072）');
  assert.equal(moodTrainingFactor(at(100),7,9),moodTrainingFactor(at(100),7),'100に張り付いた選手は下駄で増えない');
  // 人数と払えない月（グラウンド効果と同じ finance.active の判定）
  for(const n of [0,1,2,3]){const x=withN(base,n);assert.equal(fmgrBoostOf(x),FMGR_BOOST[n]);x.club.finance.active=false;assert.equal(fmgrBoostOf(x),0,`払えない月は止まる（${n}人）`);}
  { const x=withN(base,2);delete x.club.finance;assert.equal(fmgrBoostOf(x),6,'運営の記録がない状態でも壊れない'); }
  // 試合の入力: 自校の選手の判断・集中などだけに下駄が乗る（身体・GKなどは同じ）
  const pos=primaryPosition(p0),e0=engineAbilities(p0,pos),e9=engineAbilities(p0,pos,9);let up=0;
  e0.forEach((v,i)=>{if(moodAffectsAbility(i)){assert.ok(e9[i]>=v);if(e9[i]>v)up++;}else assert.equal(e9[i],v);});
  assert.ok(up>0);
  { const a=prepareFriendly(withN(base,0),baseSetup(base)),b=prepareFriendly(withN(base,3),baseSetup(base));
    const sum=m=>m.input.teams[0].players.reduce((t,q)=>t+q.ab.reduce((x,y)=>x+y,0),0);
    assert.ok(sum(b)>sum(a),'3人のとき自校の先発の能力の合計が上がる');
    assert.equal(JSON.stringify(a.input.teams[1]),JSON.stringify(b.input.teams[1]),'相手には乗らない'); }
  // 週の練習: 3人は0人より練習の積み上がりが大きい。払えない状態では同じ。
  const run=(n,active)=>{let z=withN(newGame(35),n);z.club.finance.active=active;for(let i=0;i<14;i++)z=advanceDay(readReports(z)).state;return z;};
  const bank=z=>Object.entries(z.club.training.progress).reduce((t,[id,pr])=>t+pr.bank.reduce((x,y)=>x+y,0)+pr.points.reduce((x,y)=>x+y,0)+z.persons[id].play.ab.reduce((x,y)=>x+y,0)*1e6,0); // 端数（bank）だけでなく、能力に換わった分も数える（週の締めで bank は 1e6 未満へ戻るため）
  const z0=run(0,true),z3=run(3,true);assert.ok(bank(z3)>bank(z0),`練習の積み上がり 3人 ${bank(z3)} > 0人 ${bank(z0)}`);
  const s0=run(0,false),s3=run(3,false);assert.equal(bank(s3),bank(s0),'払えない状態では下駄なし（練習も同じ）');
  assert.deepEqual(checkState(z3),[]);
  // 保存値のやる気は人数に影響されない（読むときだけ足すため。不満・疲労の流れは同じ）
  const mor=z=>ownPlayers(z).map(p=>p.play.cond.morale).join();assert.equal(mor(z3),mor(z0));
}

// 5. 固定費の月次: 人数×5万円。同月の二重引きなし。払えない月は効果停止（引かれない）。
{
  assert.deepEqual([0,1,2,3].map(n=>fmgrMonthly(withN(newGame(36),n))),[0,5,10,15]);
  const run=n=>{const x=withN(newGame(37),n);x.clock.day=dayFromDate(2026,5,1);financeMonth(x);return x;};
  const r=[0,1,2,3].map(run);
  for(let n=1;n<=3;n++){
    assert.equal(r[0].club.finance.budget-r[n].club.finance.budget,n*FMGR_MONTHLY,`${n}人は毎月${n*FMGR_MONTHLY}万円が引かれる`);
    const again=structuredClone(r[n]);financeMonth(again);assert.deepEqual(again.club.finance,r[n].club.finance,'同月の二重引きなし');
    assert.deepEqual(checkState(r[n]),[]);
  }
  const monthly=FINANCE.public.monthly;
  try{
    FINANCE.public.monthly=0;
    for(const n of [1,2,3]){
      const p=withN(newGame(38),n);p.club.finance.budget=0;p.club.finance.savings=n*FMGR_MONTHLY-1;
      p.clock.day=dayFromDate(2026,5,1);financeMonth(p);
      assert.equal(p.club.finance.active,false,`${n}人ぶん払えない月は効果停止`);assert.equal(p.club.finance.savings,n*FMGR_MONTHLY-1,'払えない月は引かれない');assert.equal(fmgrBoostOf(p),0,'払えない月は下駄も止まる');
    }
    const q=withN(newGame(38),3);q.club.finance.budget=0;q.club.finance.savings=15;q.clock.day=dayFromDate(2026,5,1);financeMonth(q);
    assert.equal(q.club.finance.active,true);assert.equal(q.club.finance.savings,0,'ちょうど払える月は払う');assert.equal(fmgrBoostOf(q),9,'払えた月は下駄あり');
  }finally{FINANCE.public.monthly=monthly;}
}

// 6. 保存→読み込みで同じ（0〜3人）。版23で保存し直す。
{
  for(const n of [0,1,2,3]){
    const s=withN(newGame(39),n);
    assert.deepEqual(deserialize(serialize(s)),s);
    assert.deepEqual(unpack(pack(s)),s);
    assert.equal(pack(s).schemaVersion,SCHEMA_VERSION);
    assert.deepEqual(unpack(JSON.parse(JSON.stringify(pack(s)))).club.fmgr,n?{day:s.clock.day,n}:null);
  }
  const g=grow(newGame(40),2);assert.deepEqual(deserialize(serialize(g)),g);
}
console.log('OK saveV23');
