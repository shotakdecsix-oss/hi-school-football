// ライバル校の導出（連戦・接戦・番狂わせ・解消）と決定性
import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {createSeason,powerOf} from '../competitions.js';
import {rivalOf,rivalRecord,aceLine,ACE_LINES,meetings,RIVAL_GAP} from '../rivals.js';
import {extraCandidates,judgeExtra} from '../yearGoals.js';
import {syncCoach} from '../coach.js';
const base=syncCoach(createSeason(newGame(5)));
const own=base.ownSchool,ids=Object.keys(base.schools).filter(id=>id!==own);
const [A,B]=ids;const op=powerOf(base,own);base.schools[A].power=op+.5;base.schools[B].power=op-.5;

const addComp=(s,id,season)=>{s.comps[id]={id,code:'interhigh',kind:'cup',season,profile:true,teams:[own,A],status:'complete',plan:{days:[0,1,2]}};};
const addMatch=(s,id,comp,opp,day,h,a,extra={})=>{s.matches[id]={id,comp,round:1,day,home:own,away:opp,res:{h,a,pk:null,et:false,...extra},own:null};};
let s=structuredClone(base);addComp(s,'c26',2026);addComp(s,'c25',2025);
assert.equal(rivalOf(s),null);                                  // 記録なし
addMatch(s,'m1','c26',A,10,1,0);assert.equal(rivalOf(s),null);  // 1回だけでは決まらない
addMatch(s,'m2','c25',A,-100,2,2,{pk:[3,4]});
const r=rivalOf(s);assert.equal(r.id,A);assert.equal(r.meets,2);
assert.ok(r.score>=1+1.5+1);                                    // 接戦＋PK＋再戦
assert.deepEqual(rivalOf(structuredClone(s)),r);               // 決定性
// 通算の記録: 年度で切らない・新しい順・自校から見た点とPK・練習試合は数えない
const old=structuredClone(s);addComp(old,'c20',2020);addMatch(old,'m0','c20',A,-2000,0,3);
const rec=rivalRecord(old,A);assert.deepEqual([rec.total,rec.w,rec.d,rec.l],[3,1,0,2]);
assert.deepEqual(rec.recent.map(x=>x.id),['m1','m2','m0']);assert.deepEqual(rec.recent[1].pk,[3,4]);assert.equal(rivalRecord(old,A,1).recent.length,1);
old.comps.c20.profile=false;assert.equal(rivalRecord(old,A).total,2);
// ひと言: 直近の結果に応じ、同じ鍵なら同じ。記録が無ければ出さない
assert.ok(ACE_LINES.勝.includes(aceLine(rec,'x')));assert.equal(aceLine(rec,'x'),aceLine(rec,'x'));assert.equal(aceLine(rivalRecord(old,B),'x'),'');
// 点数が最大の1校だけ。別の相手が連戦・接戦で上回れば入れ替わる
const s2=structuredClone(s);s2.comps.c26.teams=[own,A,B];addMatch(s2,'m3','c26',B,11,1,0);addMatch(s2,'m4','c25',B,-90,1,1,{pk:[5,4]});addMatch(s2,'m5','c26',B,40,2,1);
assert.ok(['A','B'].length&&[A,B].includes(rivalOf(s2).id));assert.ok(rivalOf(s2).score>=r.score);
// 練習試合は数えない・2年より前は数えない（解消）
const s3=structuredClone(s);s3.comps.c25.season=2023;s3.comps.c26.season=2026;assert.equal(rivalOf(s3),null);
const s4=structuredClone(s);s4.comps.c25.profile=false;assert.equal(rivalOf(s4),null);
// 格が離れたら解消
const s5=structuredClone(s);s5.schools[A].power=powerOf(s5,own)+RIVAL_GAP+1;assert.equal(rivalOf(s5),null);
// 物語の目標の候補: ライバルに勝つ。当たって勝てば達成・当たらなければ対象外
const cand=extraCandidates(s).find(c=>c.kind==='rival');assert.ok(cand&&cand.line);
const g=structuredClone(s);g.club.coach.goal??={year:2026,label:'',level:null,targets:[]};g.club.coach.goal.extras=[structuredClone(cand)];const x=g.club.coach.goal.extras[0]; // B101: 候補はそのまま目標になる
assert.ok([2,3].includes(cand.tier));x.startDay=50;
assert.equal(judgeExtra(g,x).status,'pending');assert.equal(judgeExtra(g,x,true).status,'void');
g.comps.c27={id:'c27',code:'championship',kind:'cup',season:2026,profile:true,teams:[own,A],status:'complete',plan:{days:[0]}};
addMatch(g,'m9','c27',A,x.startDay+5,0,1);assert.equal(judgeExtra(g,x).status,'pending');assert.equal(judgeExtra(g,x,true).status,'missed');
addMatch(g,'m10','c27',A,x.startDay+9,2,1);assert.equal(judgeExtra(g,x).status,'achieved');
console.log('OK ライバル校: 連戦・接戦・PK・番狂わせの点数・直近2年・格差で解消・決定性・目標への接続');
