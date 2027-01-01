// B92 N5: 冬の地域大会（9地域）と総体の全国大会（インターハイ本戦51校）。
// 神奈川・福岡・東京・鳥取で 新規→総体本戦→全国選手権→地域大会→年度替わり→保存/読込→1日。自校の試合が同じ日に重ならない。
// 9地域それぞれで地域大会の出場校が作れる。旧セーブ: 進行中の winterKanto はそのまま、総体本戦は次の総体予選から。
import assert from 'node:assert/strict';
import {newSeasonState,nextSeasonState,prepareStart,prepareOpen,openState,stepDay} from '../session.js';
import {serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {seasonCompetitions,dueMatch,resolveOtherMatches,processRetirement,winnerOf,regionalEntrants} from '../competitions.js';
import {advanceDay} from '../advance.js';
import {seasonEnded} from '../seasonReview.js';
import {readReports} from './reportHelpers.js';
import {schoolPref} from '../prefs.js';
import {PREFS,REGIONS,REGIONAL_CUPS,regionalQuota,prefInfo} from '../../data/prefs/index.js';
import {RULES} from '../../data/rules.js';
import {shortComp} from '../coach.js';
import {dayFromDate} from '../clock.js';
import {ownPlayers,isActivePlayer} from '../players.js';

const ownWins=s=>{const m=dueMatch(s);if(!m)return false;const home=m.home===s.ownSchool;m.res={h:home?2:1,a:home?1:2,pk:null,et:false};resolveOtherMatches(s);processRetirement(s);return true;};
const step=s=>{s=readReports(s);if(!ownWins(s)){const r=advanceDay(s);assert.equal(r.advanced,true);s=r.state;}return s;};
const until=(s,f)=>{while(!f(s))s=step(s);return s;};
const finishYear=s=>readReports(until(s,seasonEnded));
const comp=(s,code)=>seasonCompetitions(s).find(c=>c.code===code);
const names=(s,c)=>c.teams.map(id=>s.schools[id].name);
const counts=(s,c)=>{const n={};for(const id of c.teams){const p=schoolPref(s,s.schools[id]);n[p]=(n[p]||0)+1;}return n;};
const ownDays=s=>Object.values(s.matches).filter(m=>m.home===s.ownSchool||m.away===s.ownSchool).map(m=>m.day);

for(const pref of ['kanagawa','fukuoka','tokyo','tottori']){
  const start={pref,schoolKind:'public',level:'weak'};await prepareStart(start);
  const seed=pref==='kanagawa'?7:100001,s0=newSeasonState(seed,start);
  // 総体の全国大会: 51校・県の枠どおり・同じ種で同じ代表
  const s=until(structuredClone(s0),x=>comp(x,'interhighNational')),nat=comp(s,'interhighNational'),q=comp(s,'interhigh');
  assert.equal(nat.teams.length,51);assert.equal(new Set(nat.teams).size,51);assert.equal(new Set(names(s,nat)).size,51,'校名の重複なし');
  const n=counts(s,nat);for(const p of PREFS)assert.equal(n[p.code],p.quota.interhigh,`${pref}: ${p.code}`);
  assert.ok(nat.teams.includes(q.champion));
  if(pref==='kanagawa'){const f=s.matches[q.bracket.at(-1)[0].match];assert.ok(nat.teams.includes(f.home)&&nat.teams.includes(f.away),'神奈川は決勝の2校');}
  if(pref==='tokyo'){const other=nat.teams.find(id=>id!==q.champion&&schoolPref(s,s.schools[id])==='tokyo');assert.ok(!q.teams.includes(other)&&!s.schools[other].nationalGuest,'東京は各ブロック1');}
  assert.deepEqual(nat.plan.days,[[7,25],[7,26],[7,28],[7,29],[7,31],[8,2]].map(([m,d])=>dayFromDate(2026,m,d)));
  assert.deepEqual(nat.plan.roundRules,[0,0,0,0,0,1].map(i=>i?RULES.interhighFinal:RULES.interhigh));
  assert.equal(nat.rounds[0].length,19);assert.equal(nat.bracket[0].filter(x=>x.bye).length,13);
  assert.equal(shortComp(nat),'インハイ');
  assert.deepEqual(names(until(structuredClone(s0),x=>comp(x,'interhighNational')),comp(s,'interhighNational')),names(s,nat));
  // 地域大会: 自県は県予選の上位、同じ地域の他県から
  const r=until(structuredClone(s),x=>comp(x,'regional')),reg=comp(r,'regional'),wk=comp(r,'winterKanto'),region=prefInfo(pref).region;
  assert.equal(reg.region,region);assert.equal(reg.name,REGIONAL_CUPS[region].name);assert.equal(shortComp(reg),REGIONAL_CUPS[region].short);
  assert.equal(new Set(names(r,reg)).size,reg.teams.length,'校名の重複なし');
  const quota=regionalQuota(region,wk.season),rc=counts(r,reg);
  assert.equal(rc[pref],quota[pref]);assert.ok(reg.teams.includes(wk.champion));
  for(const [p,k] of Object.entries(rc))assert.ok(prefInfo(p).region===region&&k<=quota[p]);
  assert.equal(reg.plan.maxGrade,2);
  assert.deepEqual(names(until(structuredClone(s),x=>comp(x,'regional')),comp(r,'regional')),names(r,reg),'同じ種で同じ出場校');
  // 1年の終わりまで。自校の試合は同じ日に重ならない。総体本戦では引退しない（3年生は選手権まで残る）
  const s1=finishYear(r),days=ownDays(s1);
  assert.equal(new Set(days).size,days.length,`${pref}: 自校の試合が同じ日に重なる`);
  for(const code of ['interhighNational','national','regional'])assert.equal(comp(s1,code).status,'complete',`${pref}: ${code}`);
  assert.equal(comp(s1,'interhighNational').champion,s1.ownSchool);
  // 年度替わり→保存/読込→1日。他県の学校は県リーグ・県予選に入らない
  const nx=nextSeasonState(s1);assert.deepEqual(checkState(nx),[]);
  for(const c of seasonCompetitions(nx).filter(c=>c.code!=='invitation'))assert.ok(c.teams.every(id=>!nx.schools[id].nationalGuest),`${pref}: ${c.code} に他県の学校`);
  const back=deserialize(serialize(nx));await prepareOpen(back);
  assert.equal(stepDay(openState(back),{force:true}).advanced,true);
  assert.equal(new Set(Object.values(nx.schools).map(x=>x.name)).size,Object.keys(nx.schools).length,'校名の重複なし');
}

// 3年生の引退は選手権で決まる: 総体本戦で負けても引退しない
{
  const start={pref:'kanagawa',schoolKind:'public',level:'weak'};
  let s=until(newSeasonState(11,start),x=>comp(x,'interhighNational'));
  const seniors=()=>ownPlayers(s).filter(p=>p.grade===3&&isActivePlayer(p)).length,before=seniors();
  while(comp(s,'interhighNational').status!=='complete'){
    s=readReports(s);const m=dueMatch(s);
    if(m&&s.matches[m.id].comp===comp(s,'interhighNational').id){const home=m.home===s.ownSchool;m.res={h:home?0:1,a:home?1:0,pk:null,et:false};resolveOtherMatches(s);processRetirement(s);}
    else s=step(s);
  }
  assert.equal(seniors(),before,'総体本戦では引退しない');
}

// 9地域それぞれで地域大会の出場校が作れる（自県・同じ地域の他県・同じ種で同じ・校名の重複なし）
{
  const start={pref:'kanagawa',schoolKind:'public',level:'weak'};
  const s=until(newSeasonState(100001,start),x=>comp(x,'winterKanto')?.status==='complete'),wk=comp(s,'winterKanto');
  for(const region of REGIONS){
    const own=PREFS.find(p=>p.region===region).code,quota=regionalQuota(region,wk.season);
    const pick=()=>{const x=structuredClone(s);return [x,regionalEntrants(x,wk,own)];};
    const [x,teams]=pick();
    const expect=PREFS.filter(p=>p.region===region).reduce((n,p)=>n+(p.code===own?Math.min(quota[own],8):Math.min(quota[p.code],p.top.length)),0);
    assert.equal(teams.length,expect,region);assert.equal(new Set(teams).size,teams.length);
    assert.equal(new Set(teams.map(id=>x.schools[id].name)).size,teams.length,`${region}: 校名の重複なし`);
    assert.equal(teams.filter(id=>!x.schools[id].nationalGuest).length,Math.min(quota[own],8),`${region}: 自県の枠`);
    assert.ok(teams.filter(id=>x.schools[id].nationalGuest).every(id=>prefInfo(x.schools[id].pref).region===region));
    const [y,again]=pick();assert.deepEqual(again.map(id=>y.schools[id].name),teams.map(id=>x.schools[id].name),`${region}: 同じ種で同じ`);
    assert.equal(Object.values(quota).reduce((a,b)=>a+b,0),REGIONAL_CUPS[region].size);
  }
}

// 旧セーブ（N4 まで）: 進行中の winterKanto はそのまま最後まで進む。総体本戦は、読み込む前に終わっていた総体予選からは作らない
{
  const start={pref:'kanagawa',schoolKind:'public',level:'weak'};
  let s=until(newSeasonState(7,start),x=>comp(x,'winterKanto')?.status==='active');
  s=deserialize(serialize(s));await prepareOpen(s);assert.deepEqual(checkState(s),[]);
  s=finishYear(s);const wk=comp(s,'winterKanto');
  assert.equal(wk.status,'complete');assert.equal(wk.champion,winnerOf(s.matches[wk.rounds.at(-1)[0]]));
  assert.deepEqual(checkState(nextSeasonState(s)),[]);
}
{
  const start={pref:'kanagawa',schoolKind:'public',level:'weak'};
  let s=until(newSeasonState(7,start),x=>comp(x,'interhighNational'));
  const nat=comp(s,'interhighNational');for(const id of nat.rounds.flat())delete s.matches[id];delete s.comps[nat.id];
  s=deserialize(serialize(s));await prepareOpen(s);assert.deepEqual(checkState(s),[]);
  s=finishYear(s);
  assert.equal(comp(s,'interhighNational'),undefined,'旧セーブの今季は総体本戦なし');
  s=until(nextSeasonState(s),x=>comp(x,'interhigh')?.status==='complete');
  assert.equal(comp(s,'interhighNational').teams.length,51,'次の総体予選から');
}
console.log('ok prefRegional');
