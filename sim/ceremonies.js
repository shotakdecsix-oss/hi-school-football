import {calendar,dayFromDate} from './clock.js';
import {isOwnMatch,isRetirementLoss,seasonCompetitions} from './competitions.js';
import {replayInput} from './friendly.js';
import {manOfTheMatch} from './matchSession.js';
import {personalityOf} from './personality.js';
import {roleScore} from './players.js';
import {matchPlayerStats} from './training.js';

const farewell = {
  competitive:'まだ勝ちたかったです。この悔しさは、次に持っていきます。',
  careful:'試合前の準備まで含めて、一つひとつよく覚えています。',
  jolly:'ベンチで笑い合ったことまで、忘れられそうにないです。',
  diligent:'毎日の練習を積み重ねて、ここまで来られました。',
  steady:'いつものグラウンドで過ごした時間が、いちばん心に残っています。',
  leader:'後輩のみんな、ここから先のチームを頼みます。',
};

export function retirementCeremony(state, report) {
  const ids = report.params.players.filter(id=>state.persons[id]);
  const rows = new Map(ids.map(id=>[id,{apps:0,goals:0,highlight:null}]));
  const competitions = seasonCompetitions(state,report.params.year);
  const games = Object.values(state.matches).filter(m=>m.res&&m.day<=report.day&&isOwnMatch(state,m))
    .sort((a,b)=>b.day-a.day);
  const lastMatch = games.find(m=>isRetirementLoss(state,m,competitions));
  for (const match of games) {
    if (!state.comps[match.comp]?.profile || !match.own?.sum?.ev) continue;
    const input = replayInput(match);
    if (!input) continue;
    const events = match.own.sum.ev, mom = manOfTheMatch(input,events);
    for (const [id,stats] of matchPlayerStats(input,events)) {
      const row = rows.get(id);
      if (!row || !stats.apps) continue;
      row.apps += stats.apps;
      row.goals += stats.g;
      const isMom = mom?.team===0 && mom.player.id===id;
      const merit = stats.g * 2 + Number(isMom);
      if (merit > (row.highlight?.merit ?? 0)) row.highlight = {match,goals:stats.g,isMom,merit};
    }
  }
  const cards = ids.map(id=>{
    const player = state.persons[id];
    const history = state.archive.growth.hist?.players[id], first = history?.pts[0];
    const initial = first?.[0] <= report.day ? first[1] : null;
    const from = initial !== null && first[0] === dayFromDate(history.ent,4,1) ? '入部時' : '初回計測';
    return {player,...rows.get(id),initial,from,current:roleScore(player),quote:farewell[personalityOf(player).type]};
  });
  return {lastMatch,cards};
}

export function graduationNotice(state) {
  const year = calendar(state.clock.day).season;
  return state.inbox.find(e=>e.kind==='generation'&&e.params.year===year&&e.day===state.clock.day);
}
