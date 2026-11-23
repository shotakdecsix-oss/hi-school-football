// 通常の練習処理を初期状態から進め、夏合宿の飛躍人数を測定する。
import { newGame } from '../state.js';
import { createSeason } from '../competitions.js';
import { KANAGAWA_REAL } from '../seasonProfile.js';
import { dayFromDate } from '../clock.js';
import { processTrainingDay } from '../training.js';
import { campReason, CAMP_DAYS } from '../clubActivities.js';
import { ownPlayers } from '../players.js';

const distribution = {}, attendance = [], seeds = 60;
for (let seed=1; seed<=seeds; seed++) {
  const state=createSeason(newGame(seed),KANAGAWA_REAL);
  const first=state.club.training.lastDay+1, begin=dayFromDate(2026,7,20);
  let campStarted=false;
  for(let day=first; day<dayFromDate(2026,9,1); day++) {
    state.clock.day=day;
    if(day>=begin&&!campStarted&&!campReason(state)) {
      state.club.training.camp={start:day,attendance:{}}; campStarted=true;
    }
    processTrainingDay(state,day);
    const report=state.inbox.findLast(e=>e.kind==='camp');
    if(report){
      const n=report.params.players.length;
      distribution[n]=(distribution[n]||0)+1; attendance.push(report.params.attended);
      break;
    }
  }
  if(!state.inbox.some(e=>e.kind==='camp')) throw Error(`合宿未完了 seed=${seed}`);
  if(ownPlayers(state).length!==36) throw Error(`部員数 seed=${seed}`);
}
console.log(JSON.stringify({seeds,days:CAMP_DAYS,roster:36,distribution,fullAttendance:{min:Math.min(...attendance),max:Math.max(...attendance),mean:attendance.reduce((a,b)=>a+b,0)/seeds}}));
