// 年度目標の判定・候補・保存の試験（設計6 ステップ1）
import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {serialize,deserialize} from '../save.js';
import {judgeTarget,extraCandidates,judgeExtra,judgeAll,officialOwn,fillExtras,validExtras,rewardOf,tierOf,MAX_EXTRAS,REWARD_TIER} from '../yearGoals.js';
import {pack,unpack} from '../save.js';
import {SCHEMA_VERSION} from '../state.js';
// 判定の試験用: 指定の候補1件だけを持つ状態（B101 で選ぶ操作は無くなった。判定の関数は同じ）
const chooseExtra=(st,id)=>{const n=structuredClone(st),c=extraCandidates(n).find(x=>x.id===id);if(!c)throw new Error('その目標は選べません');
  n.club.coach.goal??={year:n.comps&&Object.values(n.comps)[0]?.season||2026,label:'',level:null,targets:[]};
  n.club.coach.goal.extras=[{id:c.id,kind:c.kind,tier:c.tier,target:c.target,baseline:c.baseline,startDay:c.startDay,deadlineDay:c.deadlineDay}];return n;};
import {goalOptions,reachOptions,chooseGoal,validateCoach,syncCoach} from '../coach.js';
import {ownPlayers,primaryPosition} from '../players.js';
import {dayFromDate} from '../clock.js';
import {createSeason} from '../competitions.js';
const mk=()=>syncCoach(createSeason(newGame(5)));
let s=mk();
// 候補: 声つき・決定性
const c1=extraCandidates(s),c2=extraCandidates(structuredClone(s));
assert.deepEqual(c1,c2);
// 前年度の公式戦を作って得点力の候補を出す
const prev=structuredClone(s);const own=prev.ownSchool,pc={id:'prev',code:'interhigh',kind:'cup',season:2025,profile:true,teams:[own,'x'],status:'complete'};
prev.comps.prev=pc;for(let i=0;i<6;i++)prev.matches['pm'+i]={id:'pm'+i,comp:'prev',round:i+1,day:-200+i,home:own,away:'x',res:{h:i%3,a:0},own:null};
const withGoals=extraCandidates(prev).find(c=>c.kind==='goals');assert.ok(withGoals&&withGoals.target.perMatch>0);
const gp=chooseExtra(prev,'goals'),gxx=gp.club.coach.goal.extras[0];assert.equal(judgeExtra(gp,gxx).status,'pending');assert.equal(judgeExtra(gp,gxx,true).status,'void');
assert.ok(c1.length>=2);for(const c of c1){assert.ok(c.speaker&&c.line&&c.title&&c.note);}
// 到達型の候補（ベスト8）
const reach=reachOptions(s);assert.ok(reach.length>=1&&reach.every(o=>o.targets[0].kind==='reach'));
const lv=new Set(reach.map(o=>o.level));assert.equal(lv.size,reach.length);
let g=chooseGoal(s,reach[0].level);assert.ok(validateCoach(g));
// 追加目標の保存・復元・検証
for(const c of c1){const t=chooseExtra(g,c.id);assert.ok(validateCoach(t),c.id);const r=deserialize(serialize(t));assert.deepEqual(r.club.coach.goal.extras,t.club.coach.goal.extras);}
assert.throws(()=>chooseExtra(g,'nothing'));
// 旧セーブ（extras なし）はそのまま読め、判定は空
{const o=structuredClone(g);delete o.club.coach.goal.extras;assert.ok(validateCoach(o)&&judgeAll(o).length===0);}
assert.equal(judgeAll(g).length,g.club.coach.goal.extras.length);
// 3年生全員出場: 試合なしでは pending、年度末で試合不足なら対象外
const t=chooseExtra(g,'seniors');const x=t.club.coach.goal.extras[0];
assert.equal(judgeExtra(t,x).status,'pending');
assert.equal(judgeExtra(t,x,true).status,'void');
// 能力の伸び: 現在値が伸びれば達成、年度末で届かなければ未達、選手がいなくなれば対象外
const gc=c1.find(c=>c.kind==='grow');
if(gc){let u=chooseExtra(g,gc.id);const gx=u.club.coach.goal.extras[0],p=u.persons[gx.target.id];
  assert.equal(judgeExtra(u,gx,true).status,'missed');
  p.play.ab[0]=0;p.play.ab[1]=0;
  const {AB}=await import('../../engine/abil.js');p.play.ab[AB[gx.target.ab]]=gx.baseline+gx.target.gain;
  assert.equal(judgeExtra(u,gx).status,'achieved');
  p.status='graduate';assert.equal(judgeExtra(u,gx).status,'void');}
// 視察: 実在の候補を視察した数だけ数え、再視察は増えない
s=mk();s.clock.day=dayFromDate(2026,10,5);
const {ensureCandidates}=await import('../recruiting.js');ensureCandidates(s);
const sc=extraCandidates(s).find(c=>c.kind==='scout');assert.ok(sc);
let v=chooseExtra(s,'scout');const sx=v.club.coach.goal.extras[0];
const want=v.recruit.pool.filter(id=>sx.target.positions.includes(primaryPosition(v.persons[id])));
if(want.length>=2){v.recruit.obs[want[0]]=25;assert.equal(judgeExtra(v,sx).value,1);v.recruit.obs[want[0]]=50;assert.equal(judgeExtra(v,sx).value,1);v.recruit.obs[want[1]]=25;assert.equal(judgeExtra(v,sx).status,'achieved');}
// 実際の試合記録（先発・交代・アウェー）から出場分を読み、判定に使う
{const w=structuredClone(g),own=w.ownSchool,seniors=ownPlayers(w).filter(p=>p.grade===3),ids=seniors.map(p=>p.id);
 const ex=chooseExtra(w,'seniors');const x=ex.club.coach.goal.extras[0];
 const starters=ids.slice(0,Math.min(11,ids.length)),bench=ids.slice(starters.length);
 const fill=ownPlayers(w).map(p=>p.id).filter(id=>!starters.includes(id)).slice(0,11-starters.length);
 const xi=[...starters,...fill],benchIds=[...bench,...ownPlayers(w).map(p=>p.id).filter(id=>!xi.includes(id)&&!bench.includes(id))].slice(0,5);
 const subbed=ids.length>starters.length;
 // 自校は試合の中で常にチーム0（アウェイでも同じ。selfAway は表示と結果の向きだけ）
 const rec=(selfAway,ev)=>({selfAway,input:{lineups:[{players:xi.map(id=>({id})),bench:benchIds.map(id=>({id}))},{players:[],bench:[]}],rules:{half:45,et:0}},sum:{ev}});
 w.comps.o1={id:'o1',code:'interhigh',kind:'cup',season:2026,profile:true,teams:[own,'x'],status:'active',plan:{days:[0,1,2]}};
 const subEv=side=>[[60000,10,side,0,0,1]];
 w.matches.a={id:'a',comp:'o1',round:1,day:x.startDay+3,home:own,away:'x',res:{h:2,a:2,pk:[3,4]},own:rec(false,subEv(0))};
 w.matches.b={id:'b',comp:'o1',round:2,day:x.startDay+10,home:'x',away:own,res:{h:0,a:1},own:rec(true,[[1000,1,0,1,2,0],...subEv(0)])};
 const {ownMatchPlayers}=await import('../yearGoals.js');
 const ma=ownMatchPlayers(w,w.matches.a),mb=ownMatchPlayers(w,w.matches.b);
 assert.equal(ma.get(xi[1]).min,90);assert.equal(ma.get(xi[0]).min,50);assert.equal(ma.get(benchIds[0]).min,40);
 assert.equal(mb.get(xi[0]).min,50);assert.equal(mb.get(xi[1]).g,1);assert.equal(mb.get(xi[2]).a,1);
 assert.equal(officialOwn(w,x.startDay).length,2);
 w.matches.c={...w.matches.b,id:'c',day:x.startDay+20};w.matches.d={...w.matches.b,id:'d',day:x.startDay+25};
 const r=judgeExtra(w,x,true);assert.ok(['achieved','missed','void'].includes(r.status));assert.ok(r.reason||r.status==='achieved'||r.status==='missed');
 // 得点力: 4試合以上。PK戦の得点は数えない（a は 2-2・PK 3-4）
 const gx={id:'goals',kind:'goals',target:{perMatch:1},baseline:1,startDay:x.startDay,deadlineDay:x.deadlineDay};
 const gr=judgeExtra(w,gx,true);assert.equal(gr.value,(2+1+1+1)/4);assert.equal(gr.status,'achieved');
 w.matches.e={...w.matches.a,id:'e',comp:'f',day:x.startDay+30};w.comps.f={id:'f',code:'friendly',season:2026,teams:[own,'x']};
 assert.equal(judgeExtra(w,gx,true).value,gr.value);} // 練習試合（profileなし）は数えない
{const w=structuredClone(g),c=w.comps[reach[0].targets[0].comp],t=reach[0].targets[0];
 assert.equal(judgeTarget(w,t).status,'pending');
 const need=c.plan.days.length-Math.log2(t.value)+1;
 w.matches.r={id:'r',comp:c.id,round:need,day:5,home:w.ownSchool,away:'x',res:{h:1,a:0},own:null};
 assert.equal(judgeTarget(w,t).status,'achieved');}
// ステップ2: 4月の案内・通知は初回だけ・年度確定は一度だけ・結果の目標を選び直しても物語の目標は残る
{const {markNotified,newlyAchieved,goalPromptNeeded,finalizeGoal}=await import('../yearGoals.js');
 let w=mk();assert.ok(goalPromptNeeded(w));
 const auto=w.club.coach.goal.extras.map(x=>x.id);
 w=chooseGoal(w,goalOptions(w)[0].level);assert.ok(!goalPromptNeeded(w));
 const keep=chooseGoal(w,goalOptions(w)[1].level);assert.deepEqual(keep.club.coach.goal.extras.map(x=>x.id),auto);
 // 達成の通知は一度だけ
 const t=structuredClone(w);t.club.coach.goal.extras=[{id:'g',kind:'goals',target:{perMatch:0},baseline:0,startDay:0,deadlineDay:99999}];
 t.comps.q={id:'q',code:'interhigh',kind:'cup',season:2026,profile:true,teams:[t.ownSchool,'x'],status:'active',plan:{days:[0]}};
 for(let i=0;i<4;i++)t.matches['q'+i]={id:'q'+i,comp:'q',round:1,day:10+i,home:t.ownSchool,away:'x',res:{h:1,a:0},own:null};
 assert.equal(newlyAchieved(t).length,1);const n=markNotified(t);assert.equal(newlyAchieved(n).length,0);assert.equal(markNotified(n),n);
 // 年度確定: 一度だけ・最終値と判定を記録・物語の目標なしも確定できる
 const f=structuredClone(n);const rec=finalizeGoal(f,2026);assert.equal(rec.final.extras[0].status,'achieved');assert.equal(finalizeGoal(f,2026),null);
 const old=structuredClone(g);old.club.coach.goal.extras=[];const rec2=finalizeGoal(old,2026);assert.ok(rec2.final.result.length>0&&rec2.final.extras.length===0);}
// B101: 出ている候補を全部自動で追う（枠ごとに1件・足りない枠だけ足す・同じ日に何度呼んでも同じ）
{const w=mk(),g0=w.club.coach.goal,ids=g0.extras.map(x=>x.id),cands=extraCandidates(w);
 assert.equal(g0.level,null);assert.deepEqual(g0.targets,[]);assert.ok(validateCoach(w));
 assert.deepEqual(ids,cands.map(c=>c.id));assert.ok(ids.length>=2&&ids.length<=MAX_EXTRAS);
 assert.ok(g0.extras.every(x=>[1,2,3].includes(x.tier)));
 const grows=g0.extras.filter(x=>x.kind==='grow');assert.ok(grows.length<=2&&new Set(grows.map(x=>x.target.grade)).size===grows.length);
 assert.deepEqual(syncCoach(w).club.coach.goal.extras,g0.extras); // 二度目は足さない
 // 伸びしろの一番の選手が替わっても、同じ学年の枠は足さない
 const w2=structuredClone(w);for(const x of grows){const p=w2.persons[x.target.id];p.play.ab.fill(p.play.ab[0]);}
 assert.equal(syncCoach(w2).club.coach.goal.extras.length,g0.extras.length);
 // 1〜3月は足さない
 const w3=structuredClone(w);w3.club.coach.goal.extras=[];w3.clock.day=dayFromDate(2027,2,1);assert.equal(fillExtras(w3).club.coach.goal.extras.length,0);
 // 検査: 上限・id の重複・tier
 assert.ok(!validExtras({extras:Array.from({length:MAX_EXTRAS+1},(_,i)=>({...g0.extras[0],id:'x'+i}))}));
 assert.ok(!validExtras({extras:[g0.extras[0],g0.extras[0]]}));assert.ok(!validExtras({extras:[{...g0.extras[0],tier:4}]}));
 assert.equal(tierOf({}),2);
 // 古いセーブ（版25・物語の目標1件・tier なし・夏の見直し済み）: 読み込める・その1件は残る・足りない枠だけ足される・壊れない
 const o=structuredClone(w),one={...o.club.coach.goal.extras.find(x=>x.kind==='seniors')||o.club.coach.goal.extras[0]};delete one.tier;
 o.club.coach.goal.extras=[one];o.club.coach.goal.revision={day:0,from:one,fromStatus:'pending',to:one.id,noReward:false};
 o.meta.schemaVersion=25;if(o.club.training)o.club.training.ratingModel=25;
 const r=unpack(JSON.parse(JSON.stringify(pack(o))));assert.equal(r.meta.schemaVersion,SCHEMA_VERSION);
 assert.deepEqual(r.club.coach.goal.extras,[one]);
 const rs=syncCoach(r),re=rs.club.coach.goal.extras;assert.deepEqual(re[0],one);assert.equal(re.length,ids.length);
 assert.deepEqual(new Set(re.map(x=>x.id)),new Set(ids));assert.ok(validateCoach(rs));assert.ok(re.slice(1).every(x=>x.startDay===rs.clock.day));
 // 報酬（R1）: 物語の目標は★ごとに 2/3/4%、物語の合計は8%まで、結果と合わせて12%まで。二重払いしない
 const {payReward}=await import('../yearGoals.js');
 const ex=[1,2,3,3,3,1].map((tier,i)=>({id:'e'+i,kind:'goals',tier,target:{perMatch:0},baseline:0,startDay:0,deadlineDay:99999}));
 const recOf=(level,res,ach)=>({level,extras:ex,final:{result:res,extras:ex.map((x,i)=>({id:x.id,status:i<ach?'achieved':'missed'})),noReward:false}});
 const fin=w.club.finance,annual=120;assert.ok(fin);
 const R=(lv,res,ach)=>rewardOf(w,recOf(lv,res,ach));
 assert.equal(R(1,[],1).amount,Math.round(annual*REWARD_TIER[1]));
 assert.equal(R(1,[],2).amount,Math.round(annual*.02)+Math.round(annual*.03));
 assert.equal(R(1,[],6).items.reduce((a,i)=>a+(i.what==='物語の目標'?i.amount:0),0),Math.round(annual*.08));
 assert.ok(R(1,[{status:'achieved'}],6).amount<=Math.round(annual*.12));
 assert.equal(R(1,[{status:'achieved'}],6).amount,Math.min(Math.round(annual*.12),Math.round(annual*.04)+Math.round(annual*.08))); // 公立 5+10 → 上限14
 assert.equal(R(0,[{status:'achieved'}],0).amount,Math.round(Math.round(annual*.04)/2));
 const p=structuredClone(w);p.archive.records['goal:2026']={final:{reward:{amount:9},paid:false}};const b0=p.club.finance.budget;
 assert.equal(payReward(p,2026),9);assert.equal(payReward(p,2026),0);assert.equal(p.club.finance.budget,b0+9);
 // 古い記録: 夏の見直しで達成済みの候補へ変えた分は報酬なし
 const nr=recOf(1,[],1);nr.final.noReward=true;nr.revision={to:'e0'};assert.equal(rewardOf(w,nr).amount,0);}
console.log('OK 年度目標: 候補の声・到達型・保存復元・3年生/伸び/視察の判定・旧セーブ・対象外・全部自動で追う・報酬・版26');
