import {calendar} from './clock.js';
import {ownPlayers,isActivePlayer} from './players.js';

export const THEMES={balanced:'バランス',attack:'攻撃',defense:'守備',technique:'技術',physical:'体力',recovery:'回復'};
export const ADVICE_REST_FATIGUE=50;
const choices={balanced:['basic','pass','defense','tactics'],attack:['shoot','setplay','pass','tactics'],defense:['defense','tactics'],technique:['basic','pass'],physical:['physical','running'],recovery:['rest']};
const ownMatch=(s,d)=>Object.values(s.matches).some(m=>m.day===d&&(m.home===s.ownSchool||m.away===s.ownSchool));
// 当日の状態だけから決める。将来日の表示は現状による見込みで、実行日に再評価する。
export function recommendSession(state,day,index,theme,fixedIntensity) {
  if(!Object.hasOwn(THEMES,theme))throw new Error('重点テーマが不正です');
  const players=ownPlayers(state).filter(isActivePlayer),fatigue=players.reduce((n,p)=>n+p.play.cond.fatigue,0)/Math.max(1,players.length);
  const afterMatch=ownMatch(state,day-1);
  if(theme==='recovery'||fatigue>=ADVICE_REST_FATIGUE||afterMatch)return {menu:'rest',intensity:'normal',reason:theme==='recovery'?'回復重点':afterMatch?'試合翌日の回復':'疲労の回復を優先'};
  if(ownMatch(state,day+1))return {menu:'tactics',intensity:fixedIntensity??'light',reason:'試合前日の調整'};
  const pool=choices[theme],menu=pool[(calendar(day).weekday*2+index)%pool.length];
  return {menu,intensity:fixedIntensity??(fatigue>=30?'light':'normal'),
    reason:fixedIntensity===undefined&&fatigue>=30?'疲労を考えて軽め':`${THEMES[theme]}重点`};
}
