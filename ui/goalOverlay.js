import {EVENT} from '../sim/matchSession.js';
import {applyLineupEvent} from '../sim/lineup.js';
import {matchTimeLabel} from '../sim/matchClock.js';

// 交代を順に反映し、ゴール時点の選手名を得る。得点側と選手側はオウンゴールでは異なる。
export function goalNotices(input, events, from = 0, tick = Infinity) {
  const teams = input.teams.map(t => t.players.slice()), goals = [];
  events.forEach((e, i) => {
    if (e[0] > tick) return;
    applyLineupEvent(teams, e, input);
    if (i >= from && e[1] === EVENT.GOAL) {
      const player = teams[Math.floor(e[3] / 11)]?.[e[3] % 11], name = player?.name || '選手';
      goals.push({team:e[2], name, id:player?.id, ownGoal:!!e[5], time:matchTimeLabel(input.rules, events, e[0])});
    }
  });
  return goals;
}
