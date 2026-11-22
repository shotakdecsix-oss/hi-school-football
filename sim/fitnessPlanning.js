import {replayInput} from './friendly.js';
import {matchPlayerStats,abilityFatigueFactor,REST_RECOVERY} from './training.js';
import {AB} from '../engine/abil.js';

export function fitnessPlanning(state) {
  const recent=new Map(),day=state.clock.day;
  for(const record of Object.values(state.matches)) {
    if(!record.res||!record.own||record.day<day-6||record.day>day)continue;
    const input=replayInput(record);if(!input)continue;
    for(const [id,stats] of matchPlayerStats(input,record.own.sum.ev))if(stats.apps){
      const row=recent.get(id)||{minutes:0,lastDay:null};row.minutes+=stats.min;row.lastDay=Math.max(row.lastDay??0,record.day);recent.set(id,row);
    }
  }
  return {recent,fixtures:Object.values(state.matches).filter(m=>!m.res&&m.day>=day&&(m.home===state.ownSchool||m.away===state.ownSchool)).sort((a,b)=>a.day-b.day||a.id.localeCompare(b.id)).slice(0,3)};
}
export function readiness(player) {
  const fatigue=player.play.cond.fatigue;
  return {fatigue:Math.round(fatigue),factor:Math.round(100*abilityFatigueFactor(fatigue)),
    stamina:player.play.ab[AB.STM]/10,afterRest:Math.round(Math.max(0,fatigue-REST_RECOVERY))};
}
