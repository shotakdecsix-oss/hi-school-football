import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {createSeason,seasonCompetitions,dueMatch,resolveOtherMatches} from '../competitions.js';
import {advanceDay} from '../advance.js';
import {checkState} from '../check.js';
import {deserialize,serialize} from '../save.js';
import {SEASON_END} from '../seasonReview.js';
import {readReports} from './reportHelpers.js';

// 大会が終わったら、自校が敗退していても優勝・準優勝のお知らせが1回だけ届く（SHO指摘16）。
function run(ownWins) {
  let s=createSeason(newGame(32026));
  while(s.clock.day<SEASON_END){
    s=readReports(s);
    const game=dueMatch(s);
    if(game){
      const next=structuredClone(s),m=next.matches[game.id],own=m.home===s.ownSchool?'h':'a';
      m.res={h:own==='h'?(ownWins?3:0):(ownWins?0:3),a:own==='a'?(ownWins?3:0):(ownWins?0:3),pk:null,et:false};
      resolveOtherMatches(next);s=next;
    }else s=advanceDay(s).state;
  }
  return s;
}
for(const ownWins of [true,false]){
  const s=run(ownWins),notices=s.inbox.filter(e=>e.kind==='compEnd');
  const comps=seasonCompetitions(s).filter(c=>c.kind!=='friendly'&&c.teams.includes(s.ownSchool));
  assert.equal(notices.length,comps.length,'自校が出る大会ごとに1通');
  assert.equal(new Set(notices.map(e=>e.params.comp)).size,notices.length);
  for(const c of comps){
    const n=notices.find(e=>e.params.comp===c.id);assert.ok(n,`${c.name}のお知らせ`);
    assert.ok(c.teams.includes(n.params.champion)&&(!n.params.runnerUp||c.teams.includes(n.params.runnerUp)));
    assert.notEqual(n.params.champion,n.params.runnerUp);
    if(c.kind==='cup')assert.equal(n.params.champion,c.champion);else assert.equal(n.params.champion,c.table[0][0]);
    if(ownWins)assert.equal(n.params.champion,s.ownSchool);
    else if(c.kind==='cup')assert.notEqual(n.params.champion,s.ownSchool,'自校は全敗＝優勝ではない');
    assert.equal(n.need,false);
  }
  assert.deepEqual(checkState(s),[]);assert.deepEqual(deserialize(serialize(s)),s);
  console.log(`OK 大会終了のお知らせ（自校${ownWins?'全勝':'全敗'}）${notices.length}通`);
}
