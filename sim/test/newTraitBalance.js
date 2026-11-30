// node sim/test/newTraitBalance.js [育成の種数] [初期・熟成それぞれの試合数]
import { newGame } from '../state.js';
import { addPlayers, ownPlayers, primaryPosition } from '../players.js';
import { NAME_MATERIALS } from '../materials.js';
import { calendar, dayFromDate } from '../clock.js';
import { automaticLineup } from '../friendly.js';
import { isNewTrait, NEW_TRAIT_MONTHLY_CHANCE, recordTraitAdmission, recordTraitMatch, recordTraitTraining, reviewTraitMonth } from '../traits.js';
import { hash4 } from '../../engine/core/rng.js';
import { createMatch, run } from '../../engine/match.js';
import { sampleInput } from '../../engine/sample.js';
import { enableExtreme, XT_BASE, XT_CAP, XT_TIERS, XT_MIN_PASS, XT_MIN_OT } from '../../engine/extreme.js';
import { COMBOS } from '../../data/combos.js';
import { RULES } from '../../data/rules.js';

const worldCount=Number(process.argv[2]||64), matchCount=Number(process.argv[3]||16);
const rates=[...new Set([30,35,40,50,60,NEW_TRAIT_MONTHLY_CHANCE])].sort((a,b)=>a-b);
const week=[[],['basic','physical'],['pass','pass'],['running','shoot'],['defense','tactics'],['scrimmage','basic'],[]];
const START=2026, end=dayFromDate(2029,4,1), startDates=[0,dayFromDate(2027,4,1),dayFromDate(2028,4,1)];
const dates=Array.from({length:end+1},(_,day)=>calendar(day));
const hasNew=p=>p.play.traits.some(isNewTrait);
function comboIds(traits,seats) {
  return COMBOS.filter(({a,b})=>seats.some(i=>traits[i].includes(a)&&seats.some(j=>j!==i&&traits[j].includes(b)))).map(c=>c.id);
}

function simulate(seed, rate) {
  const state=newGame(seed,{pref:'kanagawa',schoolKind:'public',level:'standard'});
  const roster=state.schools[state.ownSchool].roster, results=[];
  const entrants=[];
  let from=0, selection=[];
  for(let day=0;day<end;day++){
    const {season,month,date,weekday}=dates[day];
    state.clock.day=day;
    if(startDates.includes(day)){
      if(day){
        const keep=ownPlayers(state).filter(p=>p.grade<3);
        for(const p of keep)p.grade++;
        roster.splice(0,roster.length,...keep.map(p=>p.id));
        roster.push(...addPlayers(state,NAME_MATERIALS,state.ownSchool,Array(12).fill(1),season));
      }
      const intake=ownPlayers(state).filter(p=>p.grade===1);
      for(const p of intake)recordTraitAdmission(p,day,state.meta.seed);
      entrants.push(intake.filter(hasNew).length);
      selection=automaticLineup(state);
    }
    if(month===1&&date===1){
      for(const p of ownPlayers(state).filter(p=>p.grade===3))p.life.now.role='retired-player';
      selection=automaticLineup(state);
    }
    if(month===11&&date===1){
      const squad=ownPlayers(state), players=selection.slice(0,11).map(id=>state.persons[id]);
      results.push({ squad:squad.filter(hasNew).length/squad.length, starters:players.slice(1).filter(hasNew).length/10,
        traits:players.map(p=>p.play.traits), intake:entrants.at(-1) });
    }
    if(weekday===0){
      const squad=ownPlayers(state).filter(p=>p.life.now.role==='player');
      const reserve=selection.slice(11).filter(id=>primaryPosition(state.persons[id])!=='GK');
      const rotation=squad.filter(p=>!selection.includes(p.id)&&primaryPosition(p)!=='GK');
      const offset=hash4(seed,3,day,0);
      const used=[...selection.slice(0,11),...Array.from({length:3},(_,i)=>reserve[(offset+i)%reserve.length]),rotation[offset%rotation.length]?.id];
      used.forEach((id,i)=>{if(id)recordTraitMatch(state.persons[id],`m${day}`,(i===0||i<7?90:i<11?60:30)*1200,day);});
    }else if(week[weekday].length){
      const parts=week[weekday].map(menu=>({menu}));
      for(const p of ownPlayers(state))if(p.life.now.role==='player'&&hash4(seed,4,day,parseInt(p.id.slice(1),36))%100<88)
        recordTraitTraining(p,parts,day);
    }
    if(month!==dates[day+1].month){
      state.clock.day=day+1;
      reviewTraitMonth(state,from,day+1,rate);
      from=day+1;
    }
  }
  return results;
}

const yearsByRate=new Map(rates.map(rate=>[rate,Array.from({length:worldCount},(_,i)=>simulate(110000+i,rate))]));
console.log(JSON.stringify({worldCount,matchCount,admission:yearsByRate.get(rates[0]).flat().reduce((n,r)=>n+r.intake,0)/(worldCount*36)}));
const traces=[false,true].map(mature=>Array.from({length:matchCount},(_,i)=>{
  const input=sampleInput(104500+i,{rules:RULES.league});
  const team=input.teams[0], players=team.players;
  if(mature){
    for(const p of players)p.fam=.98;
    team.link=players.flatMap((p,s)=>players.slice(s+1).map(q=>[p.id,q.id,.90]));
  }
  const match=enableExtreme(createMatch(input),{teams:[0],all:true,unlockT:[mature,true]});
  run(match);
  return match.xt.seqs.filter(s=>{
    const threshold=s.tier ? XT_TIERS[s.tier-1] : XT_BASE;
    return s.passes>=XT_MIN_PASS&&s.oneTouch>=XT_MIN_OT&&s.beaten>=threshold.beaten&&s.xg>=threshold.xg;
  });
}));

for(const [rate,worlds] of yearsByRate)for(let year=0;year<3;year++){
  const rows=worlds.map(w=>w[year]), matches=traces[year===0?0:1], sum={T:0,C:0,TC:0};
  let lineupCombos=0, matchCombos=0;
  for(const {traits} of rows){
    lineupCombos+=comboIds(traits,traits.map((_,i)=>i)).length;
    for(const shots of matches){
      let count=0;
      const used=new Set();
      for(const s of shots){
        const cap=(s.tier?XT_TIERS[s.tier-1].cap:undefined)??XT_CAP;
        if(count>=cap)continue;
        const combos=comboIds(traits,s.seats);
        if(!s.tier&&!combos.length)continue;
        sum[s.tier?(combos.length?'TC':'T'):'C']++;
        combos.forEach(id=>used.add(id));
        count++;
      }
      matchCombos+=used.size;
    }
  }
  const total=sum.T+sum.C+sum.TC, samples=worldCount*matchCount;
  console.log(JSON.stringify({rate,year:year+1,squad:rows.reduce((n,r)=>n+r.squad,0)/worldCount,
    starters:rows.reduce((n,r)=>n+r.starters,0)/worldCount,lineupCombos:lineupCombos/worldCount,matchCombos:matchCombos/samples,
    T:sum.T/samples,C:sum.C/samples,TC:sum.TC/samples,recognized:total/samples,share:total?sum.TC/total:0}));
}
