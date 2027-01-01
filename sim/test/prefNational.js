// B92 N4: 全国選手権48校。47県から代表（東京2）・同じ種で同じ代表・他県の学校は県リーグと県予選に入らない・
// 神奈川・福岡・東京・鳥取で 新規→全国大会→年度替わり→保存/読込→1日。旧セーブの8校の全国大会はそのまま最後まで進む。
import assert from 'node:assert/strict';
import {newSeasonState,nextSeasonState,prepareStart,prepareOpen,openState,stepDay} from '../session.js';
import {serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {seasonCompetitions,dueMatch,resolveOtherMatches,processRetirement,settleCompetitions,winnerOf,matchImportance} from '../competitions.js';
import {advanceDay} from '../advance.js';
import {seasonEnded} from '../seasonReview.js';
import {readReports} from './reportHelpers.js';
import {schoolPref} from '../prefs.js';
import {PREFS} from '../../data/prefs/index.js';
import {NATIONAL_RULES} from '../seasonProfile.js';
import {dayFromDate} from '../clock.js';

const ownWins=s=>{const m=dueMatch(s);if(!m)return false;const home=m.home===s.ownSchool;m.res={h:home?2:1,a:home?1:2,pk:null,et:false};resolveOtherMatches(s);processRetirement(s);return true;};
function finishYear(s){
  while(!seasonEnded(s)){
    s=readReports(s);
    if(!ownWins(s)){const r=advanceDay(s);assert.equal(r.advanced,true);s=r.state;}
  }
  return readReports(s);
}
// 選手権県予選の優勝が決まり、全国大会ができるところまで（自校は勝つ）
function untilNational(s){
  while(!seasonCompetitions(s).some(c=>c.code==='national')){
    s=readReports(s);
    if(!ownWins(s)){const r=advanceDay(s);assert.equal(r.advanced,true);s=r.state;}
  }
  return s;
}
const nationalOf=s=>seasonCompetitions(s).find(c=>c.code==='national');
const repNames=s=>nationalOf(s).teams.map(id=>s.schools[id].name);

for(const pref of ['kanagawa','fukuoka','tokyo','tottori']){
  const start={pref,schoolKind:'public',level:'weak'};await prepareStart(start);
  for(const seed of pref==='kanagawa'?[7,100001]:[100001]){
    const s0=newSeasonState(seed,start),s=untilNational(structuredClone(s0)),nat=nationalOf(s),q=seasonCompetitions(s).find(c=>c.code==='championship');
    assert.equal(nat.teams.length,48);assert.equal(new Set(nat.teams).size,48);
    assert.equal(new Set(repNames(s)).size,48,'校名の重複なし');
    // 47県から代表。東京は2校。自県は予選の優勝校
    const count={};for(const id of nat.teams){const c=schoolPref(s,s.schools[id]);count[c]=(count[c]||0)+1;}
    assert.deepEqual(Object.keys(count).sort(),PREFS.map(p=>p.code).sort());
    for(const p of PREFS)assert.equal(count[p.code],p.quota.championship,`${pref}/${seed}: ${p.code}`);
    assert.ok(nat.teams.includes(q.champion));
    if(pref==='tokyo'){ // 自校でない方のブロックの代表（都の学校で、予選に出ていない）
      const other=nat.teams.find(id=>id!==q.champion&&schoolPref(s,s.schools[id])==='tokyo');
      assert.ok(!q.teams.includes(other)&&!s.schools[other].nationalGuest);
    }
    // 他県の学校は pref 付きの lazy 校
    const guests=nat.teams.filter(id=>s.schools[id].nationalGuest);
    assert.equal(guests.length,48-(pref==='tokyo'?2:1));
    assert.ok(guests.every(id=>{const x=s.schools[id];return x.pref&&x.pref!==pref&&x.detail==='lazy'&&x.roster.length===0&&x.power>0;}));
    // 1回戦16試合・シード16校、6回戦、日程と試合時間
    assert.equal(nat.rounds[0].length,16);assert.equal(nat.bracket[0].filter(n=>n.bye).length,16);
    assert.deepEqual(nat.plan.days,[[2026,12,29],[2026,12,31],[2027,1,2],[2027,1,4],[2027,1,9],[2027,1,11]].map(([y,m,d])=>dayFromDate(y,m,d)));
    assert.deepEqual(nat.plan.roundRules,[0,0,0,0,1,2].map(i=>NATIONAL_RULES[i]),'準々決勝まで80分・準決勝90分・決勝は延長あり');
    assert.equal(matchImportance(nat,6),1);
    // 同じ種で同じ代表
    assert.deepEqual(repNames(untilNational(structuredClone(s0))),repNames(s));
    // 年度替わり→保存/読込→1日。他県の学校は翌年度の県リーグ・県予選に入らない。2年目は同名の学校を使い回す
    const s1=finishYear(s);
    const done=nationalOf(s1);
    assert.equal(done.status,'complete');assert.equal(done.rounds.flat().length,47);
    let n=nextSeasonState(s1);assert.deepEqual(checkState(n),[]);
    for(const c of seasonCompetitions(n).filter(c=>c.code!=='invitation'))assert.ok(c.teams.every(id=>!n.schools[id].nationalGuest),`${pref}: ${c.code} に他県の学校`);
    const back=deserialize(serialize(n));await prepareOpen(back);
    assert.equal(stepDay(openState(back),{force:true}).advanced,true);
    const guestsBefore=Object.values(n.schools).filter(x=>x.pref&&!x.invitationGuest).length;
    n=untilNational(n);
    const guestsAfter=Object.values(n.schools).filter(x=>x.pref&&!x.invitationGuest).length;
    assert.ok(guestsAfter>guestsBefore-1&&guestsAfter<=PREFS.reduce((n,p)=>n+p.top.length,0),`${pref}: 他県の学校は上位校の数まで（同名は使い回す）`);
    assert.equal(new Set(Object.values(n.schools).map(x=>x.name)).size,Object.keys(n.schools).length,'校名の重複なし');
  }
}

// 旧セーブ: 進行中の8校の全国大会（3回戦）はそのまま最後まで進む
{
  const start={pref:'kanagawa',schoolKind:'public',level:'weak'};
  let s=untilNational(newSeasonState(7,start));
  const nat=nationalOf(s),q=seasonCompetitions(s).find(c=>c.code==='championship');
  for(const id of nat.rounds.flat())delete s.matches[id];
  const teams=[q.champion,...nat.teams.filter(id=>id!==q.champion).slice(0,7)],days=[[1,4],[1,9],[1,11]].map(([m,d])=>dayFromDate(q.season+1,m,d));
  Object.assign(nat,{teams,rounds:[[]],bracket:[[]],plan:{...nat.plan,days,roundRules:structuredClone(NATIONAL_RULES),finalRules:structuredClone(NATIONAL_RULES[2]),note:'8校に縮めた試験版です。日付の参考は2026年度のみ。'}});
  for(let i=0;i<8;i+=2){
    const id=`mold${i}`;s.matches[id]={id,comp:nat.id,round:1,day:days[0],home:teams[i],away:teams[i+1],venue:'試験用会場',res:null,own:null,rules:structuredClone(NATIONAL_RULES[0]),provisional:true};
    nat.rounds[0].push(id);nat.bracket[0].push({match:id});
  }
  s=deserialize(serialize(s));await prepareOpen(s);
  assert.deepEqual(checkState(s),[]);
  s=finishYear(s);
  const old=nationalOf(s);
  assert.equal(old.teams.length,8);assert.equal(old.rounds.length,3);assert.equal(old.status,'complete');
  assert.equal(old.champion,winnerOf(s.matches[old.rounds[2][0]]));
  assert.equal(seasonCompetitions(s).filter(c=>c.code==='national').length,1);
  assert.deepEqual(checkState(nextSeasonState(s)),[]);
}
console.log('ok prefNational');
