import {calendar} from './clock.js';
import {ownPlayers,isActivePlayer,assignSquads} from './players.js';

export function addGenerationNotice(state,kind,params) {
  let id;do{id=`e${(state.meta.nextId.e++).toString(36)}`;}while(state.inbox.some(e=>e.id===id));
  state.inbox.push({id,day:state.clock.day,kind,params,need:true,done:false});
}
// 人物は在学のまま残し、出場資格だけを終了する。総体後の個別早期引退は後続。
export function retireSeniors(state) {
  const players=ownPlayers(state).filter(p=>p.grade===3&&isActivePlayer(p));
  if(!players.length)return false;
  const year=calendar(state.clock.day).season;
  for(const p of players){p.life.now.role='retired-player';p.life.log.push([year,'school-retirement',{day:state.clock.day}]);}
  assignSquads(state);
  addGenerationNotice(state,'retirement',{year,players:players.map(p=>p.id)});
  return true;
}
export function validGenerationNotice(item,state) {
  const lists=item.kind==='retirement'?['players']:['graduates','entrants'];
  return item.params&&Number.isSafeInteger(item.params.year)&&item.params.year>=2026&&
    lists.every(key=>Array.isArray(item.params[key])&&new Set(item.params[key]).size===item.params[key].length&&item.params[key].every(id=>!!state.persons[id]));
}
