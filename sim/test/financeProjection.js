import {newGame} from '../state.js';
import {dayFromDate} from '../clock.js';
import {financeMonth,upgradeGround,nextGroundUpgrade,groundLabel} from '../finance.js';

for(const kind of ['public','private']){
 let s=newGame(842,{pref:'kanagawa',schoolKind:kind,level:'weak'}),previous=s.schools[s.ownSchool].facility;
 const reached={};console.log(`${kind}: 年度末の積立・整備`);
 for(let year=2026;year<2056;year++){
  let investment=0;
  for(let month=5;month<=16;month++){
   const y=year+(month>12?1:0),m=(month-1)%12+1;s.clock.day=dayFromDate(y,m,1);financeMonth(s);
   for(let work=nextGroundUpgrade(s);work&&work.after>=0;work=nextGroundUpgrade(s)){
     investment+=work.price;s=upgradeGround(s);reached.first??=year-2026+1;
     if(work.step===work.count)reached[work.target]??=year-2026+1;
   }
  }
  console.log(`${year}年度 積立 ${s.club.finance.savings}万円 投資 ${investment}万円 施設 ${groundLabel(s.schools[s.ownSchool].facility)} ${previous!==s.schools[s.ownSchool].facility?'（整備）':''}`);
  previous=s.schools[s.ownSchool].facility;
 }
 console.log(`到達年: 初回改修 ${reached.first??'未到達'}、専用 ${reached[2]??'開始時または未到達'}、人工芝 ${reached[3]??'未到達'}`);
}
