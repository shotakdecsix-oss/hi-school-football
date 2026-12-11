import {AB} from '../engine/abil.js';
import {abilityCeiling} from './youthAbility.js';
import {roleAbilityKeys,primaryPosition} from './players.js';
import {calendar} from './clock.js';
import {ownPlayers,isActivePlayer,assignSquads,roleScore} from './players.js';
import {endConversion} from './conversion.js';

export const careerLabel=player=>({professionalFootball:'プロサッカー',universityFootball:'大学サッカー',communityFootball:'社会人サッカー',
  university:'大学進学',vocational:'専門学校進学',employment:'就職',undecided:'未定'}[player.life?.now?.role]||'未定');
export function graduateCareer(player) {
  const ability=roleScore(player),{amb,acad}=player.pers;
  const relevant=roleAbilityKeys(primaryPosition(player));
  const ceiling=relevant.reduce((sum,key)=>sum+abilityCeiling(player,AB[key]),0)/relevant.length;
  if(player.play.development){
    if(ability>=102&&ceiling>=120&&amb>=55)return {kind:'graduate',org:null,role:'professionalFootball'};
    if(ability>=68||ability>=52&&ceiling>=110&&amb>=55)return {kind:'graduate',org:null,role:'universityFootball'};
    if(ability>=57&&amb>=55)return {kind:'graduate',org:null,role:'communityFootball'};
    return {kind:'graduate',org:null,role:acad>=57?'university':acad>=44?'vocational':'employment'};
  }
  if(ability>=83&&amb>=50)return {kind:'graduate',org:null,role:'universityFootball'};
  if(ability>=72&&amb>=55)return {kind:'graduate',org:null,role:'communityFootball'};
  return {kind:'graduate',org:null,role:acad>=57?'university':acad>=44?'vocational':'employment'};
}

export function addGenerationNotice(state,kind,params,need=true) {
  let id;do{id=`e${(state.meta.nextId.e++).toString(36)}`;}while(state.inbox.some(e=>e.id===id));
  state.inbox.push({id,day:state.clock.day,kind,params,need,done:false});
}
// 人物は在学のまま残し、出場資格だけを終了する。総体後の個別早期引退は後続。
export function retireSeniors(state) {
  const players=ownPlayers(state).filter(p=>p.grade===3&&isActivePlayer(p));
  if(!players.length)return false;
  const year=calendar(state.clock.day).season;
  // B100 段3（SCHEMA 31）: 引退時の背番号と主将を年度ごとに残す（歴代・実績で、後輩へ渡したあとも先輩の最後の年が残るように）
  const rec=(state.archive.retired??={})[year]??={nos:{},captain:null};
  for(const p of players)rec.nos[p.play.no]=p.id;
  if(players.some(p=>p.id===state.club.captain))rec.captain=state.club.captain;
  for(const p of players){
    endConversion(state,p);
    p.life.now.role='retired-player';
    p.life.log.push([year,'school-retirement',{day:state.clock.day}]);
  }
  assignSquads(state);
  addGenerationNotice(state,'retirement',{year,players:players.map(p=>p.id)});
  return true;
}
export function validGenerationNotice(item,state) {
  const lists=item.kind==='retirement'?['players']:['graduates','entrants'];
  return item.params&&Number.isSafeInteger(item.params.year)&&item.params.year>=2026&&
    lists.every(key=>Array.isArray(item.params[key])&&new Set(item.params[key]).size===item.params[key].length&&item.params[key].every(id=>!!state.persons[id]));
}
