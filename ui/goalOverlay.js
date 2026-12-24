import {EVENT} from '../sim/matchSession.js';
import {applyLineupEvent} from '../sim/lineup.js';
import {matchTimeLabel} from '../sim/matchClock.js';

// 交代を順に反映し、ゴール時点の選手名を得る。得点側と選手側はオウンゴールでは異なる。
export function goalNotices(input, events, from = 0, tick = Infinity) {
  const teams = input.teams.map(t => t.players.slice()), goals = [], score=[0,0], pk=[0,0], kicks=[0,0];
  events.forEach((e, i) => {
    if (e[0] > tick) return;
    applyLineupEvent(teams, e, input);
    if (e[1] === EVENT.GOAL) score[e[2]]++;
    if (e[1] === EVENT.PKK && (e[2] === 0 || e[2] === 1)) {
      const side=e[2],player=teams[Math.floor(e[3]/11)]?.[e[3]%11];
      kicks[side]++;if(e[4]===1)pk[side]++;
      if(i>=from)goals.push({kind:'pk',team:side,name:player?.name||'選手',id:player?.id,
        side:Math.floor(e[3]/11),gk:e[3]%11===0,
        outcome:e[4]===1?'成功':e[4]===2?'GKがセーブ':'失敗',score:pk.slice(),
        dramatic:Math.max(...kicks)>=4&&Math.abs(pk[0]-pk[1])<=1,time:'PK戦'});
    }
    if (i >= from && e[1] === EVENT.GOAL) {
      const player = teams[Math.floor(e[3] / 11)]?.[e[3] % 11], name = player?.name || '選手';
      goals.push({team:e[2], side:Math.floor(e[3]/11), gk:e[3]%11===0, name, id:player?.id, ownGoal:!!e[5], score:score.slice(), dramatic:Math.abs(score[0]-score[1])<=1&&e[0]>=input.rules.half*1200, time:matchTimeLabel(input.rules, events, e[0])});
    }
  });
  return goals;
}
