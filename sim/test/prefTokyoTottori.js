// B92 N3: 東京・鳥取で 新規→1年→年度替わり→保存/読込→1日。重複校名なし・リーグと予選が作れる・東京は2ブロック。
import assert from 'node:assert/strict';
import {newSeasonState,nextSeasonState,prepareStart,prepareOpen,openState,stepDay} from '../session.js';
import {serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {seasonCompetitions,dueMatch,resolveOtherMatches,processRetirement} from '../competitions.js';
import {advanceDay} from '../advance.js';
import {seasonEnded} from '../seasonReview.js';
import {readReports} from './reportHelpers.js';
import {calendar} from '../clock.js';
import {checkStages} from '../stagedCup.js';
import {PROFILES} from '../seasonProfile.js';

function finishYear(s){
  while(!seasonEnded(s)){
    s=readReports(s);
    const m=dueMatch(s);
    if(m){const home=m.home===s.ownSchool;m.res={h:home?2:1,a:home?1:2,pk:null,et:false};resolveOtherMatches(s);processRetirement(s);}
    else{const r=advanceDay(s);assert.equal(r.advanced,true);s=r.state;}
  }
  return readReports(s);
}
// 段の条件に合わない校数は開始前に例外
const staged=PROFILES.find(p=>p.id==='pref-tokyo-v1').cups[1];
assert.throws(()=>checkStages(staged,100));
for(const p of PROFILES)for(const c of p.cups)if(c.stages)checkStages(c,c.blocks?Math.floor(p.schoolCount/c.blocks):p.schoolCount);

const times=[];
for(const [pref,count,region] of [['tokyo',294,'関東新人大会都予選'],['tottori',20,'中国高校新人大会県予選']]){
  const start={pref,schoolKind:'public',level:'weak'},PREF=await prepareStart(start);
  const names=PREF.schools.map(r=>r[0]);
  assert.equal(new Set(names).size,names.length,'学校一覧に重複なし');
  assert.equal(names.length,count-1);
  assert.ok(PREF.schools.every(r=>PREF.areas.includes(r[1])&&['public','private'].includes(r[2])&&r[3]>=3&&r[3]<=10));
  assert.equal(new Set(PREF.juniorSchoolNames).size,24);
  for(const [seed,level] of [[7,'weak'],[11,'standard'],[100001,'strong']]){
    let t=performance.now();const s0=newSeasonState(seed,{...start,level});const tNew=performance.now()-t;
    const schools=Object.values(s0.schools).filter(x=>!x.nationalGuest);
    assert.equal(schools.length,count);
    assert.equal(Object.values(s0.schools).filter(x=>x.invitationGuest).length,(8-count%8)%8);
    assert.equal(new Set(schools.map(x=>x.name)).size,count,'校名の重複なし');
    const comps=seasonCompetitions(s0);
    assert.equal(comps.find(c=>c.code==='league').teams.length,10);
    for(const code of ['interhigh','championship']){
      const c=comps.find(x=>x.code===code);
      assert.ok(c.teams.includes(s0.ownSchool));
      if(pref==='tokyo'){assert.match(c.name,/ [AB]ブロック$/);assert.equal(c.teams.length,147);}
      else assert.equal(c.teams.length,20);
    }
    // 自校の公式戦が同じ日に重ならない
    const days=comps.flatMap(c=>[...new Set(c.plan.days)]);
    assert.equal(new Set(days).size,days.length,'大会の日が重ならない');
    assert.deepEqual(checkState(s0),[]);
    const s1=finishYear(structuredClone(s0));
    const done=seasonCompetitions(s1,calendar(s0.clock.day).season);
    assert.ok(done.filter(c=>['interhigh','championship','rookie','league'].includes(c.code)).every(c=>c.status==='complete'));
    assert.equal(Object.values(s1.comps).find(c=>c.code==='winterKanto')?.name,region);
    t=performance.now();let s=nextSeasonState(s1);const tNext=performance.now()-t;
    assert.deepEqual(checkState(s),[]);
    const own=Object.values(s.schools).filter(x=>!x.nationalGuest);
    assert.equal(own.length,count,'年度替わりで学校が増減しない');
    assert.equal(new Set(Object.values(s.schools).map(x=>x.name)).size,Object.keys(s.schools).length);
    assert.ok(own.every(x=>!/試験/.test(x.name)));
    const back=deserialize(serialize(s));await prepareOpen(back);
    assert.equal(stepDay(openState(back),{force:true}).advanced,true);
    // 2年目も最後まで進み、3年目が作れる
    s=nextSeasonState(finishYear(s));
    assert.equal(Object.values(s.schools).filter(x=>!x.nationalGuest).length,count);
    times.push({pref,seed,new:Math.round(tNew),next:Math.round(tNext)});
  }
}
if(process.env.TIMES)console.log(JSON.stringify(times));
console.log('ok prefTokyoTottori');
