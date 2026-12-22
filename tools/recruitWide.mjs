// 勧誘候補の幅の測定: 能力ランク分布・D・E がいる年・一芸・入部率（実際の視察4回→声かけの流れ）。
// 使い方: node tools/recruitWide.mjs [最初の種] [種の数]（調整は 1〜99999、確認は 100000 以上）。日は進めず、10月1日の候補を使う。
import {newGame} from '../sim/state.js';
import {dayFromDate} from '../sim/clock.js';
import {ensureCandidates,recruitmentAction,admissionChance,admissionResult,enrollRecruits} from '../sim/recruiting.js';
import {intakeOf} from '../sim/standing.js';
import {addPlayers,ownPlayers,isActivePlayer} from '../sim/players.js';
import {NAME_MATERIALS} from '../sim/materials.js';
import {matchOutlook} from '../sim/matchOutlook.js';
import {createSeason} from '../sim/competitions.js';
import {profileOfState} from '../sim/seasonProfile.js';
import {roleScore,primaryPosition} from '../sim/players.js';
import {highSchoolRank} from '../sim/playerPresentation.js';
import {AB} from '../engine/abil.js';

const start=Number(process.argv[2]??100000),count=Number(process.argv[3]??300);
const ranks='SABCDEFG',zero=()=>Object.fromEntries([...ranks].map(r=>[r,0]));
// 一芸: 総合は D 未満（56 未満）で、気質以外のどれか1項目が 80 以上
const oneTrick=p=>roleScore(p)<56&&Object.entries(AB).some(([k,i])=>!['WRK','AGG','LDR'].includes(k)&&(primaryPosition(p)==='GK'||i<AB.GKR)&&p.play.ab[i]>=80);
const pct=(n,d)=>d?+(100*n/d).toFixed(1):null;
for(const level of ['weak','standard','strong']){
  const all=zero(),best=zero();let cYears=0,aYears=0,sYears=0,dYears=0,eYears=0,joinedD=0,joinedE=0,trick=0,trickYears=0,sum=0,joinedC=0,joinedYears=0,invited=0,joined=0;
  const squad={fresh:0,power:0,eleven:0,win:0,winEleven:0};
  const adm=Object.fromEntries([...ranks].map(r=>[r,{n:0,join:0,chance:0}]));
  for(let seed=start;seed<start+count;seed++){
    let s=newGame(seed,{pref:'kanagawa',schoolKind:'public',level});
    s.clock.day=dayFromDate(2026,10,1);ensureCandidates(s);s.inbox=[];
    const ids=s.recruit.pool,rank=id=>highSchoolRank(roleScore(s.persons[id]));
    for(const id of ids){all[rank(id)]++;sum+=roleScore(s.persons[id]);}
    const top=[...ranks].find(r=>ids.some(id=>rank(id)===r));best[top]++;
    if('SABC'.includes(top))cYears++;
    if('SABCD'.includes(top))dYears++;
    if('SABCDE'.includes(top))eYears++;
    if(ids.some(id=>rank(id)==='A'))aYears++;
    if(top==='S')sYears++;
    const t=ids.filter(id=>oneTrick(s.persons[id])).length;trick+=t;if(t)trickYears++;
    // 1日1回: 全員を4回視察してから声をかける（60日で終わる。締切前）
    for(const id of ids)for(let i=0;i<4;i++){s=recruitmentAction(s,id,'scout');s.clock.day++;}
    for(const id of ids){s=recruitmentAction(s,id,'invite');s.clock.day++;}
    let got=false,gotD=false,gotE=false;
    for(const id of ids){
      const r=adm[rank(id)],ok=admissionResult(s,id,2027);
      r.n++;r.chance+=admissionChance(s,id);invited++;
      if(ok){r.join++;joined++;if('SABC'.includes(rank(id))){got=true;joinedC++;}if('SABCD'.includes(rank(id)))gotD=true;if('SABCDE'.includes(rank(id)))gotE=true;}
    }
    if(got)joinedYears++;
    if(gotD)joinedD++;
    if(gotE)joinedE++;
    // 翌春のチーム力: 本番と同じ順（声かけの入部→残り枠の一般入部）で1年生を足し、3年生を抜く。成長は入れない。
    const next=structuredClone(s),own=next.ownSchool,rec=enrollRecruits(next,2027),intake=intakeOf(next,'general');
    const general=addPlayers(next,NAME_MATERIALS,own,Array(rec.roles.length).fill(1),2027,rec.roles,0,intake.thr,intake.shift);
    const fresh=[...rec.joined,...general].map(id=>next.persons[id]);
    const stay=ownPlayers(s).filter(p=>isActivePlayer(p)&&p.grade<3);
    const team=[...stay,...fresh].map(p=>roleScore(p)/10).sort((a,b)=>b-a),mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
    const power=mean(team),eleven=mean(team.slice(0,11)),others=Object.values(createSeason(newGame(seed,{pref:'kanagawa',schoolKind:'public',level}),profileOfState(s)).schools).filter(sc=>sc.id!==own&&Number.isFinite(sc.power));
    const win=x=>mean(others.map(sc=>{const o=matchOutlook(x,sc.power).outcome;return o[0]+o[1]/2;}));
    squad.fresh+=mean(fresh.map(roleScore));squad.power+=power;squad.eleven+=eleven;squad.win+=win(power);squad.winEleven+=win(eleven);
  }
  const avg=(k,d=2)=>+(squad[k]/count).toFixed(d);
  console.log(JSON.stringify({level,seeds:`${start}-${start+count-1}`,
    候補ランク割合:Object.fromEntries([...ranks].map(r=>[r,pct(all[r],count*12)])),
    最上位ランク割合:Object.fromEntries([...ranks].map(r=>[r,pct(best[r],count)])),
    能力平均:+(sum/count/12).toFixed(1),E以上がいる年:pct(eYears,count),D以上がいる年:pct(dYears,count),C以上がいる年:pct(cYears,count),Aがいる年:pct(aYears,count),Sがいる年:pct(sYears,count),
    一芸の人数割合:pct(trick,count*12),一芸がいる年:pct(trickYears,count),
    入部率:pct(joined,invited),ランク別入部率:Object.fromEntries(Object.entries(adm).filter(([,v])=>v.n).map(([r,v])=>[r,{n:v.n,入部:pct(v.join,v.n),見込み平均:+(v.chance/v.n).toFixed(1)}])),
    E以上が入部した年:pct(joinedE,count),D以上が入部した年:pct(joinedD,count),C以上が入部した年:pct(joinedYears,count),C以上の入部人数_年平均:+(joinedC/count).toFixed(2),
    新1年の能力平均:avg('fresh',1),翌春チーム力_全員平均:avg('power'),翌春チーム力_上位11:avg('eleven'),
    他校への勝率_全員平均:+(100*squad.win/count).toFixed(1),他校への勝率_上位11:+(100*squad.winEleven/count).toFixed(1)}));
}
