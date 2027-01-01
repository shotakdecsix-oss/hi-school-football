// B92 N2: 福岡で 新規→1年→年度替わり。重複校名なし・リーグの組と予選が作れる・自校の県が福岡・勧誘の中学校名と架空校名の地名が福岡。
import assert from 'node:assert/strict';
import {newSeasonState,nextSeasonState,prepareStart,prepareOpen,openState,stepDay} from '../session.js';
import {serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {validStart} from '../startConditions.js';
import {seasonCompetitions,dueMatch,resolveOtherMatches,processRetirement,roundLabel} from '../competitions.js';
import {advanceDay} from '../advance.js';
import {seasonEnded} from '../seasonReview.js';
import {readReports} from './reportHelpers.js';
import {prefData,schoolPref,regionalShort} from '../prefs.js';
import {shortComp} from '../coach.js';
import {calendar} from '../clock.js';
import {PREF} from '../../data/prefs/fukuoka.js';

const start={pref:'fukuoka',schoolKind:'public',level:'weak'};
assert.equal(validStart(start),true);
assert.equal(await prepareStart(start),PREF);
const names=PREF.schools.map(r=>r[0]);
assert.equal(new Set(names).size,names.length,'福岡の学校一覧に重複なし');
assert.ok(PREF.schools.every(r=>PREF.areas.includes(r[1])&&['public','private'].includes(r[2])&&r[3]>=3&&r[3]<=10));
assert.equal(new Set(PREF.juniorSchoolNames).size,24);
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
for(const [seed,level] of [[7,'weak'],[11,'standard'],[100001,'strong']]){
  let t=performance.now();const s0=newSeasonState(seed,{...start,level});const tNew=performance.now()-t;
  const own=s0.schools[s0.ownSchool];
  assert.equal(s0.meta.start.pref,'fukuoka');assert.equal(own.area,'fukuoka');assert.equal(schoolPref(s0,own),'fukuoka');
  const schools=Object.values(s0.schools).filter(x=>!x.nationalGuest);
  assert.equal(schools.length,115);
  assert.equal(Object.values(s0.schools).filter(x=>x.invitationGuest).length,5);
  assert.equal(new Set(schools.map(x=>x.name)).size,schools.length,'校名の重複なし');
  assert.ok(schools.filter(x=>x.id!==s0.ownSchool).every(x=>names.includes(x.name)),'他校は福岡の実在校');
  assert.ok(PREF.areas.some(a=>own.name.startsWith(a)),`自校の架空校名は福岡の地名: ${own.name}`);
  const comps=seasonCompetitions(s0);
  const league=comps.find(c=>c.code==='league');
  assert.equal(league.teams.length,10);
  assert.match(league.name,{weak:/^県リーグ 3部・[A-D]組$/,standard:/^県リーグ 3部・[A-D]組$/,strong:/^県リーグ 2部$/}[level]);
  for(const code of ['interhigh','championship','rookie'])assert.ok(comps.some(c=>c.code===code&&c.profile==='pref-fukuoka-v1'),code);
  const ch=comps.find(c=>c.code==='championship');
  assert.equal(ch.plan.days.length,10);assert.equal(ch.teams.length,115);
  assert.equal(roundLabel(ch,1),'一次トーナメント 1回戦');assert.equal(roundLabel(ch,10),'決勝');
  assert.deepEqual(checkState(s0),[]);
  const s1=finishYear(structuredClone(s0));
  const done=seasonCompetitions(s1,calendar(s0.clock.day).season);
  assert.ok(done.filter(c=>['interhigh','championship','rookie','league'].includes(c.code)).every(c=>c.status==='complete'));
  const regional=Object.values(s1.comps).find(c=>c.code==='winterKanto');
  assert.ok(regional,'地域大会の県予選ができる');assert.equal(regional.name,'九州U-17大会県予選');assert.equal(shortComp(regional),'九州U-17予選');
  const jhs=Object.values(s1.jhs);
  assert.ok(jhs.length>0&&jhs.every(j=>j.area==='fukuoka'&&PREF.juniorSchoolNames.includes(j.name)),'勧誘の中学校名は福岡');
  t=performance.now();const s2=nextSeasonState(s1);const tNext=performance.now()-t;
  assert.deepEqual(checkState(s2),[]);
  assert.equal(new Set(Object.values(s2.schools).map(x=>x.name)).size,Object.keys(s2.schools).length);
  assert.ok(seasonCompetitions(s2).some(c=>c.code==='league'&&c.profile==='pref-fukuoka-v1'));
  // 保存→読み込み→1日進む
  const back=deserialize(serialize(s2));await prepareOpen(back);
  assert.equal(stepDay(openState(back),{force:true}).advanced,true);
  times.push({seed,level,new:Math.round(tNew),next:Math.round(tNext)});
}
assert.equal(regionalShort({name:'九州U-17大会県予選'}),'九州U-17予選');
if(process.env.TIMES)console.log(JSON.stringify(times));
console.log('ok prefFukuoka');
