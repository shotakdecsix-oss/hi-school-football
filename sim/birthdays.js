import {calendar,dayFromDate,daysInMonth} from './clock.js';
import {ownPlayers,isActivePlayer} from './players.js';
import {addGenerationNotice} from './generation.js';

export function birthParts(born) {
  let year=Math.max(1,2026+Math.floor(born/365.2425));
  while(year>1&&born<dayFromDate(year,1,1))year--;
  while(born>=dayFromDate(year+1,1,1))year++;
  let month=1,day=born-dayFromDate(year,1,1);
  while(day>=daysInMonth(year,month))day-=daysInMonth(year,month++);
  return {year,month,date:day+1};
}
export function birthdayLabel(born) {
  if(!Number.isSafeInteger(born))return '生年月日未記録';
  const {year,month,date}=birthParts(born);
  return `${year}年${month}月${date}日`;
}
export function isBirthday(p,day) {
  if(!isActivePlayer(p)||!Number.isSafeInteger(p.born))return false;
  const today=calendar(day),b=birthParts(p.born);
  return b.month===today.month&&Math.min(b.date,daysInMonth(today.year,b.month))===today.date;
}
export function recordBirthdays(state) {
  if(state.meta.schemaVersion<14)return;
  const day=state.clock.day;
  if(state.inbox.some(e=>e.kind==='birthday'&&e.day===day))return;
  const players=ownPlayers(state).filter(p=>isBirthday(p,day)).map(p=>p.id);
  if(players.length)addGenerationNotice(state,'birthday',{players},false);
}
