import {calendar} from './clock.js';
import {ownPlayers,isActivePlayer} from './players.js';
import {AB} from '../engine/abil.js';
import {MENUS} from './training.js'; // 循環 import（関数の中でだけ使う）

export const THEMES={balanced:'バランス',attack:'攻撃',defense:'守備',technique:'技術',physical:'体力',recovery:'回復'};
export const ADVICE_REST_FATIGUE=50;
export const ADVICE_REST_DAYS=[0,3]; // 毎週の休養日（曜日。0=日・3=水。既定の週と同じ。2026-11-29 おすすめの怪我を既定の週の水準へ）
const choices={balanced:['basic','pass','defense','tactics'],attack:['shoot','setplay','pass','tactics'],defense:['defense','tactics'],technique:['basic','pass'],physical:['physical','running'],recovery:['rest']};
const ownMatch=(s,d,includeFriendly=true)=>Object.values(s.matches).some(m=>m.day===d&&(m.home===s.ownSchool||m.away===s.ownSchool)&&(includeFriendly||s.comps[m.comp]?.code!=='friendly'));
// v2（2026-11-29）: 重点の候補のうち、チームの弱い能力に効くメニューを上位2つから交互に選ぶ（以前は決まった順の巡回）。
// 弱い能力 = 外野手の能力のチーム平均が全体の平均より低い分（最低 1）。メニューの点 = 重み付きの平均。
export function pickMenu(players,pool,turn) {
  if(pool.length<2)return pool[0];
  const keys=Object.keys(AB).filter(k=>AB[k]<AB.GKR),mean=k=>players.reduce((n,p)=>n+p.play.ab[AB[k]],0)/Math.max(1,players.length);
  const m=Object.fromEntries(keys.map(k=>[k,mean(k)])),all=keys.reduce((n,k)=>n+m[k],0)/keys.length;
  const score=menu=>{const w=MENUS[menu].weights,sum=Object.values(w).reduce((a,b)=>a+b,0)||1;
    return Object.entries(w).reduce((n,[k,v])=>n+v*Math.max(1,all-m[k]+1),0)/sum;};
  const ranked=pool.map((menu,i)=>[menu,score(menu),i]).sort((a,b)=>b[1]-a[1]||a[2]-b[2]).slice(0,2);
  return ranked[turn%ranked.length][0];
}
// 当日の状態だけから決める。将来日の表示は現状による見込みで、実行日に再評価する。
export function recommendSession(state,day,index,theme,fixedIntensity) {
  if(!Object.hasOwn(THEMES,theme))throw new Error('重点テーマが不正です');
  const players=ownPlayers(state).filter(isActivePlayer),fatigue=players.reduce((n,p)=>n+p.play.cond.fatigue,0)/Math.max(1,players.length);
  const afterMatch=ownMatch(state,day-1,false);
  const restDay=ADVICE_REST_DAYS.includes(calendar(day).weekday);
  if(theme==='recovery'||fatigue>=ADVICE_REST_FATIGUE||afterMatch||restDay)return {menu:'rest',intensity:'normal',reason:theme==='recovery'?'回復重点':afterMatch?'公式戦翌日の回復':restDay?'週に2日は休養（怪我を防ぐ）':'疲労の回復を優先'};
  if(ownMatch(state,day+1))return {menu:'tactics',intensity:fixedIntensity??'light',reason:'試合前日の調整'};
  const pool=choices[theme],menu=pickMenu(players,pool,calendar(day).weekday*2+index);
  return {menu,intensity:fixedIntensity??(fatigue>=30?'light':'normal'),
    reason:fixedIntensity===undefined&&fatigue>=30?'疲労を考えて軽め':`${THEMES[theme]}重点・チームの弱点と各自の短所を補う`};
}
