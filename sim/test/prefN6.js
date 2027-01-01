// B92 N6: 追加した県で 新規→総体本戦→全国選手権→地域大会→年度替わり→保存/読込→1日。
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
const times=[];
for(const [pref,count] of [['saitama',147],['chiba',135],['osaka',175],['shizuoka',107],['miyagi',57],['aichi',169],['hyogo',141],['kyoto',66],['ibaraki',82],['fukushima',52],['tochigi',54],['gunma',52],['niigata',57],['hiroshima',84],['yamanashi',31],['nagano',67],['gifu',52],['mie',46],['okayama',57],['aomori',37],['iwate',35],['akita',22],['yamagata',25],['toyama',36],['ishikawa',35],['fukui',25],['shiga',49],['shimane',28],['yamaguchi',41],['tokushima',24],['kagawa',34],['ehime',51],['kochi',27],['saga',33],['nagasaki',47],['kumamoto',55],['oita',37],['miyazaki',39],['kagoshima',64],['okinawa',51],['hokkaido',121],['nara',33],['wakayama',28]]){
  const start={pref,schoolKind:'public',level:'weak'},PREF=await prepareStart(start);
  const names=PREF.schools.map(r=>r[0]);
  assert.equal(names.length,count-1,`${pref}: 校数`);
  assert.equal(new Set(names).size,names.length,'学校一覧に重複なし');
  assert.equal(new Set(names.map(n=>n.normalize('NFKC').replace(/[ヶケヵ]/g,'ケ'))).size,names.length,'表記ゆれの重複なし');
  assert.ok(PREF.schools.every(r=>PREF.areas.includes(r[1])&&['public','private'].includes(r[2])&&r[3]>=3&&r[3]<=10));
  assert.equal(new Set(PREF.juniorSchoolNames).size,24);
  const profile=PROFILES.find(p=>p.id===PREF.profile);
  assert.ok(profile.cups[2].size<=count-4,`${pref}: 新人戦の size は校数-4以下`);
  for(const c of profile.cups){
    if(c.stages){checkStages(c,count);assert.equal(c.dates.length,c.stages.reduce((a,x)=>a+x.rounds,0),`${pref} ${c.name}: 日数`);}
    else assert.equal(c.dates.length,Math.ceil(Math.log2(c.size)),`${pref} ${c.name}: 日数`);
  }
  let t=performance.now();const s0=newSeasonState(7,start);const tNew=performance.now()-t;
  const local=Object.values(s0.schools).filter(x=>!x.nationalGuest), guests=Object.values(s0.schools).filter(x=>x.invitationGuest);
  assert.equal(local.length,count);
  assert.equal(guests.length,(8-count%8)%8);
  assert.ok(guests.every(x=>x.nationalGuest&&x.pref!==pref));
  assert.equal(new Set(Object.values(s0.schools).map(x=>x.name)).size,count+guests.length);
  const comps=seasonCompetitions(s0),days=comps.flatMap(c=>[...new Set(c.plan.days)]);
  assert.equal(comps.find(c=>c.code==='league').teams.length,10);
  assert.equal(new Set(days).size,days.length,`${pref}: 大会の日が重ならない`);
  assert.deepEqual(checkState(s0),[]);
  const season=calendar(s0.clock.day).season,s1=finishYear(structuredClone(s0));
  const done=seasonCompetitions(s1,season);
  for(const code of ['interhigh','championship','rookie','league','interhighNational','national','winterKanto','regional'])
    assert.ok(done.some(c=>c.code===code&&c.status==='complete'),`${pref}: ${code} が終わる`);
  t=performance.now();const s2=nextSeasonState(s1);const tNext=performance.now()-t;
  assert.deepEqual(checkState(s2),[]);
  assert.equal(Object.values(s2.schools).filter(x=>!x.nationalGuest).length,count);
  const back=deserialize(serialize(s2));await prepareOpen(back);
  assert.equal(stepDay(openState(back),{force:true}).advanced,true);
  times.push({pref,new:Math.round(tNew),next:Math.round(tNext)});
}
if(process.env.TIMES)console.log(JSON.stringify(times));
console.log('ok prefN6');
