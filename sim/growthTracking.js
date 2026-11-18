import {abilityCeiling} from './youthAbility.js';
import {AB,NAB} from '../engine/abil.js';
import {ownPlayers,isActivePlayer,primaryPosition,roleAbilityKeys,roleScore} from './players.js';
import {randomInt,PURPOSE} from './rng.js';

export function teamGrowthPoint(state,day=state.clock.day) {
  const active=ownPlayers(state).filter(isActivePlayer);
  const field=active.filter(p=>primaryPosition(p)!=='GK'),keepers=active.filter(p=>primaryPosition(p)==='GK');
  const average=(players,value)=>players.reduce((sum,p)=>sum+value(p),0)/(players.length||1);
  const ab=Array.from({length:NAB},(_,i)=>average(i<AB.GKR?field:keepers,p=>p.play.ab[i]));
  return {day,ab,overall:average(active,roleScore),count:active.length};
}
export function recordTeamGrowth(state,day) {
  if(state.meta.schemaVersion<16)return;
  const points=state.archive.growth.team??=[];
  const point=teamGrowthPoint(state,day);
  if(points.at(-1)?.day===day)points[points.length-1]=point;
  else points.push(point);
}
export function validTeamGrowth(points,end) {
  return points===undefined||Array.isArray(points)&&points.every((p,i)=>
    Number.isInteger(p?.day)&&p.day<=(end??p.day)&&p.day>(points[i-1]?.day??-1)&&
    Number.isInteger(p.count)&&p.count>=0&&
    Number.isFinite(p.overall)&&p.overall>=0&&p.overall<=200&&
    Array.isArray(p.ab)&&p.ab.length===NAB&&p.ab.every(a=>Number.isFinite(a)&&a>=0&&a<=200));
}
export function todayBreakthrough(state) {
  return state?.inbox.find(e=>e.kind==='growth'&&e.day===state.clock.day&&e.params.breakthroughs?.length&&!e.params.breakthroughSeen);
}
export function acknowledgeBreakthrough(state,id) {
  if(todayBreakthrough(state)?.id!==id)throw new Error('今日の飛躍通知がありません');
  const next=structuredClone(state);
  todayBreakthrough(next).params.breakthroughSeen=true;
  return next;
}
export function playerBreakthrough(state,p,progress,day) {
  if(state.meta.schemaVersion<16||p.play.breakthroughDay!==undefined)return null;
  const trigger=p.play.cond.driveUntil>day?'challenge':progress.weekMinutes>=60?'match':
    progress.points.reduce((sum,n)=>sum+n,0)>=65000?'training':'spontaneous';
  // 活動した週は飛躍しやすく、きっかけが見えない飛躍も低確率で起こる。
  const available=roleAbilityKeys(primaryPosition(p)).filter(key=>abilityCeiling(p,AB[key])-p.play.ab[AB[key]]>=10);
  if(available.length<2)return null;
  const chance={challenge:35,match:21,training:17,spontaneous:5}[trigger];
  if(randomInt(state.meta.seed,PURPOSE.playerBreakthrough,p.id,day,0,9999)>=chance)return null;
  p.play.breakthroughDay=day;
  const gains=new Map(available.map(key=>[AB[key],Math.min(abilityCeiling(p,AB[key])-p.play.ab[AB[key]],
    randomInt(state.meta.seed,PURPOSE.breakthroughGain,p.id,day*32+AB[key],15,26))]));
  if(!p.play.development)p.pot=Math.max(p.pot,...[...gains].map(([i,gain])=>Math.min(200,p.play.ab[i]+gain)));
  return {gains,trigger};
}
