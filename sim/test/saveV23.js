// 版23（B55 女性マネージャーの複数人化）: club.fmgr に人数 n。版22→23の移行（n=1）、0〜4人の境界、逓減、固定費の月次、保存→読み込み。
// 状態を直接作る。特定のシードに頼らない。
import assert from 'node:assert/strict';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {pack,unpack,unpackBundle,serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {advanceDay} from '../advance.js';
import {ownPlayers} from '../players.js';
import {welcomeFemaleManager,dismissFemaleManager,femaleManagerCount,hasFemaleManager} from '../captain.js';
import {playerMood,reviewPlayerMood,FMGR_CUT,FMGR_CUTS,FMGR_MAX,fmgrCut} from '../playerMood.js';
import {FMGR_MONTHLY,fmgrMonthly,financeMonth,FINANCE} from '../finance.js';
import {dayFromDate} from '../clock.js';
import {readReports} from './reportHelpers.js';

assert.equal(SCHEMA_VERSION,23);
assert.equal(FMGR_MAX,3);
assert.equal(FMGR_MONTHLY,5);
const withN=(s,n)=>{const x=structuredClone(s);x.club.fmgr=n?{day:s.clock.day,n}:null;return x;};
const grow=(s,k)=>{for(let i=0;i<k;i++)s=welcomeFemaleManager(s);return s;};

// 1. 版22の保存 → 23。fmgr {day} は n=1、null は null。評価の見込みは作り直さない。
{
  let base=newGame(31);for(let i=0;i<10;i++)base=advanceDay(readReports(base)).state; // 評価の見込み（ratingModel）ができた状態
  assert.equal(base.club.training.ratingModel,23);
  for(const n of [0,1]){
    const s=withN(base,n),d=pack(s),before=JSON.stringify(d);
    d.schemaVersion=d.meta.schemaVersion=22;
    d.world.club.fmgr=n?{day:s.clock.day}:null;
    d.world.club.training.ratingModel=22;
    const raw=JSON.stringify(d),m=unpack(JSON.parse(raw));
    assert.equal(JSON.stringify(d),raw,'移行で入力を書き換えない');
    assert.equal(m.meta.schemaVersion,23);
    assert.deepEqual(m.club.fmgr,n?{day:s.clock.day,n:1}:null);
    assert.equal(m.club.training.ratingModel,23);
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
  // やる気: n=1 は従来の式 floor(不満×0.9/…) と一致
  const p0=ownPlayers(base)[0];
  for(const dis of [0,10,30,60,100]){
    const mk=()=>{const p=structuredClone(p0);p.play.cond.morale=70;p.play.cond.concerns={playingTime:dis,workload:0,missedWeeks:0};return p;};
    const ref=mk(),{motivation,dissatisfied}=playerMood(ref,7),stab=ref.pers?.stab??50;
    const drift=Math.sign(50-motivation)*Math.min(stab>=60?1:stab<40?3:2,Math.abs(50-motivation));
    const old=Math.max(0,Math.min(100,motivation+drift-Math.floor(dissatisfied*(1-.1)/(15+stab/5))));
    for(const arg of [1,true]){const p=mk();reviewPlayerMood(p,7,{teamPlayed:false,minutes:0,fmgr:arg});assert.equal(p.play.cond.morale,old,`1人は従来の式と同じ（不満${dis}・fmgr=${arg}）`);}
  }
  assert.equal(FMGR_CUT,.1);
  // 固定費・日が進んだ結果: 版22から移行した状態と、版23で n=1 を直接作った状態は、同じ日数を進めても一致
  const direct=withN(base,1),d=pack(direct);
  d.schemaVersion=d.meta.schemaVersion=22;d.world.club.fmgr={day:direct.clock.day};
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
  // 人数の関数: 0〜3 は表どおり、範囲外は端に丸める
  assert.deepEqual([0,1,2,3].map(fmgrCut),FMGR_CUTS);
  assert.equal(fmgrCut(-1),0);assert.equal(fmgrCut(4),FMGR_CUTS[3]);assert.equal(fmgrCut(undefined),0);
}

// 4. やる気の逓減: 人数が多いほど下がる量は減るが、増える幅は小さくなる。
{
  assert.equal(fmgrCut(0),0);assert.equal(fmgrCut(1),.1);
  const gain=[1,2,3].map(n=>fmgrCut(n)-fmgrCut(n-1));
  assert.ok(gain[0]>gain[1]&&gain[1]>gain[2]&&gain[2]>0,`追加1人ぶんの効きは逓減: ${gain}`);
  assert.ok(fmgrCut(3)<.3,'上限3人でも3割に届かない（やりすぎ防止）');
  const p0=ownPlayers(newGame(34))[0];let strict=0;
  for(const dis of [0,10,30,60,100,150]){
    const m=[0,1,2,3].map(n=>{const p=structuredClone(p0);p.play.cond.morale=70;p.play.cond.concerns={playingTime:dis,workload:0,missedWeeks:0};reviewPlayerMood(p,7,{teamPlayed:false,minutes:0,fmgr:n});return p.play.cond.morale;});
    for(let n=1;n<=3;n++)assert.ok(m[n]>=m[n-1],`人数が増えても悪化しない（不満${dis}: ${m}）`);
    if(m[3]>m[1])strict++;
  }
  assert.ok(strict>0,'3人のほうが1人より下がる量が小さくなる場合がある');
  // 省略・false・0 は同じ（従来の式）
  const a=structuredClone(p0),b=structuredClone(p0),c=structuredClone(p0);
  for(const p of [a,b,c]){p.play.cond.morale=70;p.play.cond.concerns={playingTime:60,workload:0,missedWeeks:0};}
  reviewPlayerMood(a,7,{teamPlayed:false,minutes:0});reviewPlayerMood(b,7,{teamPlayed:false,minutes:0,fmgr:false});reviewPlayerMood(c,7,{teamPlayed:false,minutes:0,fmgr:0});
  assert.deepEqual(a.play,b.play);assert.deepEqual(a.play,c.play);
  // 週の処理（training.js）が人数 n を渡している: 3人の週明けは0人より悪くならず、検査も通る
  const base=newGame(35);let z=withN(base,0),t=withN(base,3);
  for(let i=0;i<28;i++){z=advanceDay(readReports(z)).state;t=advanceDay(readReports(t)).state;}
  const sum=s=>ownPlayers(s).reduce((acc,p)=>acc+p.play.cond.morale,0);
  assert.ok(sum(t)>=sum(z),`3人の士気合計 ${sum(t)} ≥ 0人 ${sum(z)}`);
  assert.deepEqual(checkState(t),[]);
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
      assert.equal(p.club.finance.active,false,`${n}人ぶん払えない月は効果停止`);assert.equal(p.club.finance.savings,n*FMGR_MONTHLY-1,'払えない月は引かれない');
    }
    const q=withN(newGame(38),3);q.club.finance.budget=0;q.club.finance.savings=15;q.clock.day=dayFromDate(2026,5,1);financeMonth(q);
    assert.equal(q.club.finance.active,true);assert.equal(q.club.finance.savings,0,'ちょうど払える月は払う');
  }finally{FINANCE.public.monthly=monthly;}
}

// 6. 保存→読み込みで同じ（0〜3人）。版23で保存し直す。
{
  for(const n of [0,1,2,3]){
    const s=withN(newGame(39),n);
    assert.deepEqual(deserialize(serialize(s)),s);
    assert.deepEqual(unpack(pack(s)),s);
    assert.equal(pack(s).schemaVersion,23);
    assert.deepEqual(unpack(JSON.parse(JSON.stringify(pack(s)))).club.fmgr,n?{day:s.clock.day,n}:null);
  }
  const g=grow(newGame(40),2);assert.deepEqual(deserialize(serialize(g)),g);
}
console.log('OK saveV23');
