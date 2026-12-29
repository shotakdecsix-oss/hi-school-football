// 学校の格（全国出場の大幅アップ）・2/5 の発表と実際の入部の一致・年度更新後に見返す勧誘結果。
import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {dayFromDate,calendar} from '../clock.js';
import {createSeason,dueMatch,resolveOtherMatches,processRetirement,seasonCompetitions} from '../competitions.js';
import {advanceDay} from '../advance.js';
import {seasonEnded} from '../seasonReview.js';
import {readReports} from './reportHelpers.js';
import {startNextSeason} from '../seasonTransition.js';
import {ensureCandidates,admissionChance} from '../recruiting.js';
import {intakeResult,pastSeniors,yearClosed} from '../yearEvents.js';
import {standingOf,nextStanding,wentNational,NATIONAL_BOOST,W_LEAGUE} from '../standing.js';
import {serialize,deserialize} from '../save.js';

assert.equal(W_LEAGUE,0.5);
// 県予選は全勝、全国は初戦敗退。ほかは全勝
function season(initial){
  let s=initial,feb=null;const year=calendar(s.clock.day).season;
  while(!seasonEnded(s)){
    s=readReports(s);
    if(!feb&&s.clock.day>=dayFromDate(year+1,2,5))feb=structuredClone(s);
    const m=dueMatch(s);
    if(m){const w=s.comps[m.comp].code!=='national',home=m.home===s.ownSchool;m.res={h:home===w?3:0,a:home===w?0:3,pk:null,et:false};resolveOtherMatches(s);processRetirement(s);}
    else s=advanceDay(s).state;
  }
  return {end:readReports(s),feb};
}
const {end,feb}=season(createSeason(newGame(100000,{pref:'kanagawa',schoolKind:'public',level:'weak'})));
assert.ok(wentNational(end,2026));
// 全国出場: 通常の更新後 +15、下限 40。総体の全国だけなら対象外
const noNat=structuredClone(end);for(const c of seasonCompetitions(noNat,2026))if(c.code==='national')c.code='interhighNational';
const plain=nextStanding(noNat,2026),boosted=nextStanding(end,2026);
assert.ok(boosted>=NATIONAL_BOOST.floor,`${boosted}`);assert.ok(boosted>plain);
const high=structuredClone(end);high.schools[high.ownSchool].rep.std=95;assert.equal(nextStanding(high,2026),100);
// 2/5 の発表と 3/31 の入部が一致する（複数の視察量）。格の更新後の見込みで発表する
for(const obs of [25,50,75]){
  const e=structuredClone(end);
  const day=e.clock.day;e.clock.day=dayFromDate(2027,1,20);ensureCandidates(e);e.clock.day=day;
  for(const id of e.recruit.pool){e.recruit.obs[id]=obs;e.recruit.offers[id]='invited';}
  const before=structuredClone(e);before.clock.day=feb.clock.day;
  const said=intakeResult(before).filter(x=>x.joins).map(x=>x.id).sort();
  for(const id of e.recruit.pool)assert.equal(admissionChance(before,id),admissionChance(e,id));
  const next=startNextSeason(e);
  assert.deepEqual(next.archive.records['recruit:2026'].joined.slice().sort(),said,`obs ${obs}`);
  assert.equal(standingOf(next),boosted);
  // 年度更新後に見返しても、記録から同じ結果が出る（保存・読み込み後も）
  for(const x of [next,deserialize(serialize(next))]){
    assert.ok(yearClosed(x,2026));
    const list=intakeResult(x,2026);
    assert.equal(list.length,e.recruit.pool.length);
    assert.deepEqual(list.filter(v=>v.joins).map(v=>v.id).sort(),said);
    const past=pastSeniors(x,2026),grads=e.schools[e.ownSchool].roster.filter(id=>e.persons[id].grade===3);
    assert.deepEqual(past.careers.map(c=>c.id).sort(),grads.sort());
    assert.ok(past.careers.every(c=>typeof c.role==='string'));assert.equal(past.numbers.length,grads.length);
  }
}
console.log('OK 全国出場の格アップ・勧誘の発表と入部の一致・過去年度の見返し');
