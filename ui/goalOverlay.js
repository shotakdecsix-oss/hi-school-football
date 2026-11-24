import {EVENT} from '../sim/matchSession.js';
import {matchTimeLabel} from '../sim/matchClock.js';

// 交代を順に反映し、ゴール時点の選手名を得る。得点側と選手側はオウンゴールでは異なる。
export function goalNotices(input, events, from = 0, tick = Infinity) {
  const teams = input.teams.map(t => t.players.slice()), goals = [];
  events.forEach((e, i) => {
    if (e[0] > tick) return;
    if (e[1] === EVENT.SUB && e[5] === 1) teams[e[2]][e[3]] = input.teams[e[2]].bench[e[4]];
    if (i >= from && e[1] === EVENT.GOAL) {
      const name = teams[Math.floor(e[3] / 11)]?.[e[3] % 11]?.name || '選手';
      goals.push({team:e[2], name, ownGoal:!!e[5], time:matchTimeLabel(input.rules, events, e[0])});
    }
  });
  return goals;
}
