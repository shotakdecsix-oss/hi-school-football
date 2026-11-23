import {newGame} from '../state.js';
import {dayFromDate} from '../clock.js';
import {financeMonth,upgradeGround,FINANCE,groundLabel} from '../finance.js';

for(const kind of ['public','private']){
 let s=newGame(842,{pref:'kanagawa',schoolKind:kind,level:'weak'}),previous=s.schools[s.ownSchool].facility;
 const reached={};console.log(`${kind}: 年度末の積立・整備`);
 for(let year=2026;year<2056;year++){
  let investment=0;
  for(let month=5;month<=16;month++){
   const y=year+(month>12?1:0),m=(month-1)%12+1;s.clock.day=dayFromDate(y,m,1);financeMonth(s);
   const level=s.schools[s.ownSchool].facility,next=level<2?2:level===2?3:null;
   if(next&&s.club.finance.savings>=FINANCE.price[next]){investment+=FINANCE.price[next];s=upgradeGround(s);reached[next]??=year-2026+1;}
  }
  console.log(`${year}年度 積立 ${s.club.finance.savings}万円 投資 ${investment}万円 施設 ${groundLabel(s.schools[s.ownSchool].facility)} ${previous!==s.schools[s.ownSchool].facility?'（整備）':''}`);
  previous=s.schools[s.ownSchool].facility;
 }
 console.log(`到達年: 専用 ${reached[2]??'開始時または未到達'}、人工芝 ${reached[3]??'未到達'}`);
}
