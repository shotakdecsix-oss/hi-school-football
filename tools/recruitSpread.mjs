// 日送り・試合・育成なしで10月の候補だけを生成し、視察4回時点の分布を比較する。
import {createHash} from 'node:crypto';
import {newGame} from '../sim/state.js';
import {dayFromDate} from '../sim/clock.js';
import {ensureCandidates,recruitRecommendation} from '../sim/recruiting.js';
import {roleScore,roleAbilityKeys,roleAbilityAverage} from '../sim/players.js';
import {highSchoolRank} from '../sim/playerPresentation.js';
import {intakeOf} from '../sim/standing.js';
import {generateYouthAbility} from '../sim/youthAbility.js';

const start=Number(process.argv[2]??100000),count=Number(process.argv[3]??100);
if(!Number.isSafeInteger(start)||!Number.isSafeInteger(count)||start<0||count<1||start+count-1>0xffffffff)throw new Error('種の範囲が不正です');
const ranks='SABCDEFG',recommended=new Set(['おすすめ','戦力として期待','補強向き']);
const results=[];
for(const level of ['weak','standard','strong']){
  const counts=[],means=[],abilityBefore=[],abilityAfter=[],bestRanks=Object.fromEntries([...ranks].map(r=>[r,0])),candidateRanks=Object.fromEntries([...ranks].map(r=>[r,0]));
  const labels={},fingerprint=createHash('sha256');let firstSeedFingerprint='';
  let total=0,g=0,any=0;
  for(let seed=start;seed<start+count;seed++){
    const state=newGame(seed,{pref:'kanagawa',schoolKind:'public',level});
    state.clock.day=dayFromDate(2026,10,1);ensureCandidates(state);
    const ids=state.recruit.pool,scores=ids.map(id=>roleScore(state.persons[id])),intake=intakeOf(state,'pool');
    if(ids.length!==12)throw new Error('候補が12人ではありません');
    for(const score of scores)candidateRanks[highSchoolRank(score)]++;
    if(seed===start)firstSeedFingerprint=createHash('sha256').update(JSON.stringify(ids.map(id=>state.persons[id].play.ab))).digest('hex');
    const legacyAbilities=ids.map(id=>{
      const p=state.persons[id],role=Object.keys(p.play.pos).reduce((best,pos)=>p.play.pos[pos]>p.play.pos[best]?pos:best,p.play.mainPosition||'GK');
      return generateYouthAbility(seed,id,role,1,roleAbilityKeys(role),intake.thr,intake.shift,true).ab;
    });
    fingerprint.update(JSON.stringify(ids.map(id=>state.persons[id].play.ab)));
    let n=0;
    for(const id of ids){
      state.recruit.obs[id]=100;
      const label=recruitRecommendation(state,id).label;
      labels[label]=(labels[label]??0)+1;if(recommended.has(label))n++;
    }
    counts.push(n);if(n)any++;
    const sum=scores.reduce((a,b)=>a+b,0);total+=sum;means.push(sum/ids.length);
    abilityBefore.push(...ids.map((id,i)=>{
      const p=state.persons[id],role=Object.keys(p.play.pos).reduce((best,pos)=>p.play.pos[pos]>p.play.pos[best]?pos:best,p.play.mainPosition||'GK');
      return roleAbilityAverage(legacyAbilities[i],role);
    }));
    abilityAfter.push(...scores);
    g+=scores.filter(s=>highSchoolRank(s)==='G').length;
    bestRanks[highSchoolRank(Math.max(...scores))]++;
  }
  const distribution=a=>Object.fromEntries([...new Set(a)].sort((x,y)=>x-y).map(v=>[v,a.filter(x=>x===v).length]));
  means.sort((a,b)=>a-b);
  const round=n=>+n.toFixed(2),quantile=q=>round(means[Math.floor((count-1)*q)]);
  const abilityRange=values=>{
    values.sort((a,b)=>a-b);
    const q=p=>round(values[Math.floor((values.length-1)*p)]);
    return {min:q(0),p10:q(.1),p25:q(.25),median:q(.5),p75:q(.75),p90:q(.9),max:q(1)};
  };
  results.push({level,seeds:count,anyPct:round(100*any/count),recommendedMean:round(counts.reduce((a,b)=>a+b,0)/count),
    recommendedDistribution:distribution(counts),bestRanks,candidateRanks,scoreMean:round(total/(count*12)),
    FPlusMean:round((count*12-candidateRanks.G)/(count)),BCPercent:round(100*(candidateRanks.B+candidateRanks.C)/(count*12)),
    GPercent:round(100*g/(count*12)),meanDistribution:{min:quantile(0),p10:quantile(.1),median:quantile(.5),p90:quantile(.9),max:quantile(1)},
    abilityRangeBefore:abilityRange(abilityBefore),abilityRangeAfter:abilityRange(abilityAfter),
    labels,abilityFingerprint:fingerprint.digest('hex'),firstSeedFingerprint});
}
console.log(JSON.stringify({start,count,results},null,2));
