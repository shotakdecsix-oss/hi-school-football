import {AB} from '../engine/abil.js';
import {FIELD_AXES,GK_AXES} from './playerPresentation.js';
import {isActivePlayer,primaryPosition} from './players.js';

export function focusOptions(player) {
  const keeper=primaryPosition(player)==='GK',axes=keeper?GK_AXES:FIELD_AXES;
  return axes.map(([label,keys],i)=>({id:`${keeper?'gk':'field'}:${i}`,label,keys}));
}
export function focusKeys(id) {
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
  if(value!==null&&!focusKeys(value).length)throw new Error('設定できる重点テーマを選んでください');
  const next=structuredClone(state);
  if(value===null)delete next.persons[id].play.focus;
  else next.persons[id].play.focus=value;
  return next;
}
