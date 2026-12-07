import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {INCOME,clubIncomeOf,payClubIncome} from '../clubIncome.js';

const s=newGame(1,{pref:'kanagawa',schoolKind:'private',level:'strong'}),own=s.ownSchool;
s.comps={cup:{id:'cup',profile:'test',season:2026,kind:'knockout',teams:[own,'x'],champion:own}};
s.matches={m:{comp:'cup',home:own,away:'x',res:{h:1,a:1,pk:[5,4]}},lose:{comp:'cup',home:'x',away:own,res:{h:2,a:0}}};
const income=clubIncomeOf(s,2026,true);
assert.deepEqual([income.standing,income.support,income.alumni,income.total],[30,INCOME.win+INCOME.champion+INCOME.promotion,0,73]);
const player=lv=>({grad:{role:'professionalFootball'},cur:{lv,nt:1},log:[[2026,lv,1]]});
s.archive.alumni=Object.fromEntries(Array.from({length:30},(_,i)=>['a'+i,player(6)]));
assert.equal(clubIncomeOf(s,2026).alumni,INCOME.alumniCap,'OB寄付は上限まで');
delete s.archive.alumni;
const budget=s.club.finance.budget;
payClubIncome(s,2026,true);payClubIncome(s,2026,true);
assert.equal(s.club.finance.budget,budget+73,'同じ年度は一度だけ');
assert.equal(s.archive.records['income:2026'].total,73);
assert.equal(s.archive.records['income:2025'],undefined,'過去の年度には足さない');
console.log('部費の増額: OK');
