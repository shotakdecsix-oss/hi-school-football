// 前の大会の結果で次の大会を後の段から始める（SHO 2026-12-26）。
import assert from 'node:assert/strict';
import {newSeasonState} from '../session.js';
import {planStaged} from '../stagedCup.js';
import {seedDirect,seedNeed,seedStatus,seedSlots} from '../cupSeeding.js';
import {KANAGAWA_REAL,FUKUOKA_REAL,TOTTORI_REAL,TEST_PROFILE} from '../seasonProfile.js';

const base=newSeasonState(20261226),own=base.ownSchool;
// 直接入る数は変えない。結果の学校が入り、直接入る中で強さが下の学校が落ちる
const order=['a','b','c','d','e','f'];
assert.deepEqual(seedDirect(base,order,['f'],3).sort(),['a','b','f']);
assert.deepEqual(seedDirect(base,order,['f','e','d','c'],3),['f','e','d'],'超えたら結果の順');
assert.ok(seedDirect(base,['a',own,'c','d'],['d','c'],2).includes(own),'自校は落とさない');
assert.ok(seedDirect(base,['a','b',own],[own],2).includes(own),'自校は上がる');
// 段のある大会: 段ごとの数は同じ
const def=KANAGAWA_REAL.cups[0],teams=Object.keys(base.schools).slice(0,KANAGAWA_REAL.schoolCount);
if(teams.length===KANAGAWA_REAL.schoolCount){
  const plain=planStaged(base,def,teams),weak=plain.first.at(-1),up=planStaged(base,def,teams,[weak]);
  assert.equal(up.first.length,plain.first.length);assert.ok(!up.first.includes(weak));
  for(const k of Object.keys(plain.entries))assert.equal(up.entries[k].ids.length,plain.entries[k].ids.length);
  assert.deepEqual(up.entries[6],plain.entries[6],'決勝トーナメントに直接入る学校は変わらない');
}
assert.deepEqual(seedSlots(KANAGAWA_REAL,'interhigh'),{slots:114,word:'2次予選から'});
assert.equal(seedSlots(TEST_PROFILE,'interhigh'),null,'不戦勝の枠がない');
assert.ok(seedSlots(TOTTORI_REAL,'interhigh'));
const rookie=(profile,rounds)=>({code:'rookie',profile:profile.id,plan:{days:Array(rounds).fill(0)}});
assert.equal(seedNeed(rookie(KANAGAWA_REAL,6)).best,16);assert.equal(seedNeed(rookie(KANAGAWA_REAL,6)).round,2);
assert.ok(seedNeed(rookie(FUKUOKA_REAL,6)).best<=16);
assert.equal(seedStatus(base,{code:'league'}),null);
console.log('OK 大会の結果で次の大会のシード');

// 1年通し: 新人戦で勝ち進むと、翌年の総体は2次予選から。お知らせは1回
const {advanceDay}=await import('../advance.js');
const {dueMatch,resolveOtherMatches,processRetirement,seasonCompetitions}=await import('../competitions.js');
const {seasonEnded}=await import('../seasonReview.js');
const {readReports}=await import('./reportHelpers.js');
const {startNextSeason}=await import('../seasonTransition.js');
const {serialize,deserialize}=await import('../save.js');
let s=base;
while(!seasonEnded(s)){
  s=readReports(s);const m=dueMatch(s);
  if(m){const win=s.comps[m.comp].code==='rookie',home=m.home===own;m.res={h:home===win?3:0,a:home===win?0:3,pk:null,et:false};resolveOtherMatches(s);processRetirement(s);}
  else s=advanceDay(s).state;
}
s=readReports(s);
assert.equal(s.inbox.filter(e=>e.kind==='cupSeed').length,1);
const next=startNextSeason(s),ih=seasonCompetitions(next).find(c=>c.code==='interhigh');
assert.ok(!ih.bracket[0].some(n=>n.bye===own||n.match&&[next.matches[n.match].home,next.matches[n.match].away].includes(own)),'自校は1次予選に出ない');
assert.ok(ih.plan.entries[3].ids.includes(own),'2次予選から');
assert.equal(ih.plan.entries[3].ids.length,60);assert.equal(ih.plan.entries[6].ids.length,54);
assert.doesNotThrow(()=>deserialize(serialize(next)));
console.log('OK 新人戦の結果で翌年の総体は2次予選から');

// 段階2: 総体で決勝トーナメントを1勝すると、同じ年の選手権は2次予選から。数は変えない
const {directOf}=await import('../cupSeeding.js');
let t=newSeasonState(20261226);const champ0=seasonCompetitions(t).find(c=>c.code==='championship'),count=directOf(champ0).length,first0=champ0.bracket[0].length;
while(t.clock.day<champ0.plan.days[0]){
  t=readReports(t);const m=dueMatch(t);
  if(m){const win=t.comps[m.comp].code==='interhigh',home=m.home===t.ownSchool;m.res={h:home===win?3:0,a:home===win?0:3,pk:null,et:false};resolveOtherMatches(t);processRetirement(t);}
  else t=advanceDay(t).state;
}
const champ=seasonCompetitions(t).find(c=>c.code==='championship');
assert.equal(count,29);assert.equal(directOf(champ).length,29);assert.equal(new Set(directOf(champ)).size,29);
assert.ok(directOf(champ).includes(t.ownSchool),'自校は2次予選から');
assert.equal(champ.bracket[0].length,first0);
const round0=champ.bracket[0].flatMap(n=>n.bye?[n.bye]:[t.matches[n.match].home,t.matches[n.match].away]);
assert.equal(new Set(round0).size,round0.length);assert.ok(!round0.includes(t.ownSchool));
assert.ok(!round0.some(id=>directOf(champ).includes(id)));assert.equal(round0.length+29,champ.teams.length);
assert.equal(t.inbox.filter(e=>e.kind==='cupSeed').length,1);
assert.doesNotThrow(()=>deserialize(serialize(t)));
console.log('OK 総体の成績で選手権は2次予選から');
