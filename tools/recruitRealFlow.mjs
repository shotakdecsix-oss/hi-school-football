import {createHash} from 'node:crypto';
import {newSeasonState,stepDay,changeState,finishMatchState} from '../sim/session.js';
import {calendar} from '../sim/clock.js';
import {dueMatch,prepareOfficial,eligibleFor} from '../sim/competitions.js';
import {baseSetup} from '../sim/friendly.js';
import {MatchSession} from '../sim/matchSession.js';
import {readReports} from '../sim/test/reportHelpers.js';
import {openRecruiting,recruitmentAction,recruitRecommendation,admissionChance} from '../sim/recruiting.js';
import {roleScore,primaryPosition,ownPlayers,isActivePlayer} from '../sim/players.js';
import {highSchoolRank} from '../sim/playerPresentation.js';
const names=new Set(['おすすめ','戦力として期待','補強向き']);
const count=Number(process.argv[2]||5);
const start=Number(process.argv[3]||100000);
if(!Number.isSafeInteger(count)||count<1||!Number.isSafeInteger(start)||start<0||start+count-1>0xffffffff)throw new Error('種の範囲が不正です');
for(let seed=start;seed<start+count;seed++){
 const started=Date.now();
 let s=newSeasonState(seed,{pref:'kanagawa',schoolKind:'public',level:'weak'});
 let opened=false;
 while(!opened||s.recruit.pool.some(id=>s.recruit.obs[id]<100)){
  if(s.clock.day%30===0)console.error(`seed=${seed} day=${s.clock.day}`);
  s=readReports(s);
  if(calendar(s.clock.day).month===10&&!opened){s=changeState(s,openRecruiting);opened=true;}
  if(opened){const id=s.recruit.pool.find(id=>s.recruit.obs[id]<100);if(id)s=changeState(s,x=>recruitmentAction(x,id,'scout'));}
  if(opened&&s.recruit.pool.every(id=>s.recruit.obs[id]===100))break;
  const m=dueMatch(s);
  if(m){const official=prepareOfficial(s,baseSetup(s,eligibleFor(s,m)),m.id),match=new MatchSession(official.input);match.advance(Infinity);s=finishMatchState(s,official,match.result());}
  const r=stepDay(readReports(s));if(!r.advanced)throw Error(JSON.stringify(r));s=r.state;
 }
 const pool=s.recruit.pool;
 const abilityFingerprint=createHash('sha256').update(JSON.stringify(pool.map(id=>s.persons[id].play.ab))).digest('hex');
 const items=pool.map(id=>{
  const p=s.persons[id],role=primaryPosition(p),peers=ownPlayers(s).filter(q=>isActivePlayer(q)&&q.grade<=2&&primaryPosition(q)===role);
  const target=peers.length?peers.reduce((n,q)=>n+roleScore(q),0)/peers.length:55;
  return {rank:highSchoolRank(roleScore(p)),fit:roleScore(p)-target,peers:peers.length,chance:admissionChance(s,id),label:recruitRecommendation(s,id).label};
 });
 console.log(JSON.stringify({seed,elapsedSeconds:(Date.now()-started)/1000,ids:pool,abilityFingerprint,items,recommended:items.filter(x=>names.has(x.label)).length}));
}
