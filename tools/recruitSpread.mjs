// 初年度の勧誘候補を同じ種で比較する。視察4回時点のおすすめを集計する。
import {createHash} from 'node:crypto';
import {newGame} from '../sim/state.js';
import {dayFromDate} from '../sim/clock.js';
import {ensureCandidates,recruitRecommendation} from '../sim/recruiting.js';
import {roleScore} from '../sim/players.js';
import {highSchoolRank} from '../sim/playerPresentation.js';

const start=Number(process.argv[2]??100000),count=Number(process.argv[3]??100);
if(!Number.isSafeInteger(start)||!Number.isSafeInteger(count)||start<0||count<1||start+count-1>0xffffffff)throw new Error('種の範囲が不正です');
const ranks='SABCDEFG',recommended=new Set(['おすすめ','戦力として期待','補強向き']);
const results=[];
for(const level of ['weak','standard','strong']){
  const counts=[],means=[],bestRanks=Object.fromEntries([...ranks].map(r=>[r,0]));
  const labels={},fingerprint=createHash('sha256');
  let total=0,g=0,any=0;
  for(let seed=start;seed<start+count;seed++){
    const state=newGame(seed,{pref:'kanagawa',schoolKind:'public',level});
    state.clock.day=dayFromDate(2026,10,1);ensureCandidates(state);
    const ids=state.recruit.pool,scores=ids.map(id=>roleScore(state.persons[id]));
    if(ids.length!==12)throw new Error('候補が12人ではありません');
    fingerprint.update(JSON.stringify(ids.map(id=>state.persons[id].play.ab)));
    let n=0;
    for(const id of ids){
      state.recruit.obs[id]=100;
      const label=recruitRecommendation(state,id).label;
      labels[label]=(labels[label]??0)+1;if(recommended.has(label))n++;
    }
    counts.push(n);if(n)any++;
    const sum=scores.reduce((a,b)=>a+b,0);total+=sum;means.push(sum/ids.length);
    g+=scores.filter(s=>highSchoolRank(s)==='G').length;
    bestRanks[highSchoolRank(Math.max(...scores))]++;
  }
  const distribution=a=>Object.fromEntries([...new Set(a)].sort((x,y)=>x-y).map(v=>[v,a.filter(x=>x===v).length]));
  means.sort((a,b)=>a-b);
  const round=n=>+n.toFixed(2),quantile=q=>round(means[Math.floor((count-1)*q)]);
  results.push({level,seeds:count,anyPct:round(100*any/count),recommendedMean:round(counts.reduce((a,b)=>a+b,0)/count),
    recommendedDistribution:distribution(counts),bestRanks,scoreMean:round(total/(count*12)),
    GPercent:round(100*g/(count*12)),meanDistribution:{min:quantile(0),p10:quantile(.1),median:quantile(.5),p90:quantile(.9),max:quantile(1)},
    labels,abilityFingerprint:fingerprint.digest('hex')});
}
console.log(JSON.stringify({start,count,results},null,2));
