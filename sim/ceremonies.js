import {calendar,dayFromDate} from './clock.js';
import {isOwnMatch,isRetirementLoss,seasonCompetitions} from './competitions.js';
import {replayInput} from './friendly.js';
import {manOfTheMatch} from './matchSession.js';
import {retireWords} from './words.js';
import {roleScore} from './players.js';
import {matchPlayerStats} from './training.js';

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
  // 引退の言葉の状況: 全国で優勝して引退なら「勝って引退」、ほかは「負けて引退」（出番の少ない選手は words.js）
  const won = competitions.some(c=>c.code==='national'&&c.champion===state.ownSchool);
  const counted = games.filter(m=>state.comps[m.comp]?.profile&&m.own?.sum?.ev).length;
  const words = retireWords(state.meta.seed,ids.map(id=>({player:state.persons[id],apps:rows.get(id).apps})),{won,games:counted});
  const cards = ids.map(id=>{
    const player = state.persons[id];
    const history = state.archive.growth.hist?.players[id], first = history?.pts[0];
    const initial = first?.[0] <= report.day ? first[1] : null;
    const from = initial !== null && first[0] === dayFromDate(history.ent,4,1) ? '入部時' : '初回計測';
    return {player,...rows.get(id),initial,from,current:roleScore(player),quote:words[id]};
  });
  return {lastMatch,cards};
}

export function graduationNotice(state) {
  const year = calendar(state.clock.day).season;
  return state.inbox.find(e=>e.kind==='generation'&&e.params.year===year&&e.day===state.clock.day);
}

// 卒業式の1枚（3年間）。引退の日と同じ集計を使う。state は翌年度の下見（卒業生は進級処理の後）。保存の項目は増やさない。
export function graduationCards(state, notice) {
  const year = notice.params.year - 1, retired = state.archive.retired?.[year];
  const {cards} = retirementCeremony(state, {day: notice.day, params: {year, players: notice.params.graduates}});
  return cards.map(card => {
    const id = card.player.id, log = card.player.life.log.find(e => e[1] === 'admission');
    const no = retired && Object.keys(retired.nos).find(n => retired.nos[n] === id);
    return {...card, no: no ? Number(no) : null, captain: retired?.captain === id, scouted: log?.[2]?.route === 'contact', entered: log?.[0] ?? null};
  });
}
