import {cloneState} from './cold.js';
import {AB} from '../engine/abil.js';
import {FIELD_AXES,GK_AXES} from './playerPresentation.js';
import {isActivePlayer,primaryPosition,ownPlayers} from './players.js';

export function focusOptions(player) {
  const keeper=primaryPosition(player)==='GK',axes=keeper?GK_AXES:FIELD_AXES;
  return axes.map(([label,keys],i)=>({id:`${keeper?'gk':'field'}:${i}`,label,keys}));
}
export const adaptiveFocus={strength:'長所を伸ばす',weakness:'短所を鍛える'};
export const validFocus=id=>Object.hasOwn(adaptiveFocus,id)||focusKeys(id).length>0;

export function focusKeys(id,player) {
  if(player&&Object.hasOwn(adaptiveFocus,id)){
    const keeper=primaryPosition(player)==='GK';
    const keys=[...new Set((keeper?GK_AXES:FIELD_AXES).flatMap(([,group])=>group))];
    const sign=id==='strength'?-1:1;
    return keys.sort((a,b)=>sign*(player.play.ab[AB[a]]-player.play.ab[AB[b]])||AB[a]-AB[b]).slice(0,3);
  }
  if(typeof id!=='string')return [];
  const [type,key,...rest]=id.split(':');
  if(rest.length)return [];
  if(type==='ability')return Object.hasOwn(AB,key)?[key]:[];
  const axes=type==='gk'?GK_AXES:type==='field'?FIELD_AXES:null;
  return /^[0-7]$/.test(key)?axes?.[+key]?.[1]||[]:[];
}
export function setPlayerFocus(state,id,value) {
  const p=state.persons[id];
  if(!isActivePlayer(p)||p.school!==state.ownSchool)throw new Error('現役の自校選手を選んでください');
  return assignFocus(state,[id],value);
}
export function setTeamFocus(state,value) {
  return assignFocus(state,ownPlayers(state).filter(isActivePlayer).map(p=>p.id),value);
}
function assignFocus(state,ids,value) {
  if(value!==null&&!validFocus(value))throw new Error('設定できる重点テーマを選んでください');
  const next=cloneState(state);
  for(const id of ids){
    if(value===null)delete next.persons[id].play.focus;
    else next.persons[id].play.focus=value;
  }
  return next;
}
