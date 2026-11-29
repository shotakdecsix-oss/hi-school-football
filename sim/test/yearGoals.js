// 年度目標の判定・候補・保存の試験（設計6 ステップ1）
import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {serialize,deserialize} from '../save.js';
import {judgeTarget,extraCandidates,chooseExtra,judgeExtra,judgeAll,officialOwn} from '../yearGoals.js';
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
assert.ok(validateCoach(g)&&judgeAll(g).length===0);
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
 const rec=(side,ev)=>({input:{lineups:side===0?[{players:xi.map(id=>({id})),bench:benchIds.map(id=>({id}))},{players:[],bench:[]}]:[{players:[],bench:[]},{players:xi.map(id=>({id})),bench:benchIds.map(id=>({id}))}],rules:{half:45,et:0}},sum:{ev}});
 w.comps.o1={id:'o1',code:'interhigh',kind:'cup',season:2026,profile:true,teams:[own,'x'],status:'active',plan:{days:[0,1,2]}};
 const subEv=side=>[[60000,10,side,0,0,1]];
 w.matches.a={id:'a',comp:'o1',round:1,day:x.startDay+3,home:own,away:'x',res:{h:2,a:2,pk:[3,4]},own:rec(0,subEv(0))};
 w.matches.b={id:'b',comp:'o1',round:2,day:x.startDay+10,home:'x',away:own,res:{h:0,a:1},own:rec(1,[[1000,1,1,1,2,0],...subEv(1)])};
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
console.log('OK 年度目標: 候補の声・到達型・保存復元・3年生/伸び/視察の判定・旧セーブ・対象外');
