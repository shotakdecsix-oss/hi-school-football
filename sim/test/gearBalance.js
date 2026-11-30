// 任意実行の比較測定。node sim/test/gearBalance.js cohort <ソースのルート> <出力JSON> none,old [学校]
// node sim/test/gearBalance.js cohort <ソースのルート> <出力JSON> new,staged [学校]
// node sim/test/gearBalance.js match <比較前JSON> <比較後JSON> [学校]
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const schools = {
  weak: {pref:'kanagawa',schoolKind:'public',level:'weak'},
  mid: {pref:'kanagawa',schoolKind:'private',level:'standard'},
  strong: {pref:'kanagawa',schoolKind:'private',level:'strong'},
};
const seeds = [100003,100019,100043,100049,100057,100069];
const mean = values => values.reduce((sum,value)=>sum+value,0)/values.length;
const [command, first, second, options, schoolFilter] = process.argv.slice(2);

if (command === 'cohort') {
  const root = pathToFileURL(resolve(first)+sep);
  const load = name => import(new URL(name,root));
  const [
    {newGame}, {powerOf}, {changeWeek,processTrainingDay}, {ownPlayers,isActivePlayer},
    {buyEquipment,upgradeEquipment,repairEquipment,equipActions,slotOf,equipmentMonth},
    {nextGroundUpgrade,upgradeGround,financeMonth,groundGrowth}, {baseSetup,prepareFriendly}, {dayFromDate}, {recoverInjuries},
  ] = await Promise.all([
    load('sim/state.js'),load('sim/competitions.js'),load('sim/training.js'),load('sim/players.js'),
    load('sim/equipment.js'),load('sim/finance.js'),load('sim/friendly.js'),
    load('sim/clock.js'),load('sim/injuries.js'),
  ]);

  const week = ['basic','pass','rest','defense','shoot','scrimmage','rest']
    .map(menu=>({menu,intensity:'normal'}));
  const players = state => ownPlayers(state).filter(isActivePlayer);
  const starterItems = [['shoes','shoes_1'],['gear','gear_tech']];
  const extraItems = [['gkGloves','gk_gloves_1'],['reboundBoard','rebound_board_1'],['shotTarget','shot_target_1']];

  function maintain(state,mode) {
    if (mode === 'none') return state;
    const items = mode === 'old' ? starterItems : [...starterItems,...extraItems];
    for (const [slot,id] of items) {
      if (slotOf(state,slot).level===2) continue;
      const buy = equipActions(state,slot).find(action=>action.itemId===id&&action.ok);
      if (buy) state = buyEquipment(state,slot,id);
      const upgrade = equipActions(state,slot).find(action=>action.kind==='upgrade'&&action.ok);
      if (upgrade) state = upgradeEquipment(state,slot,upgrade.itemId);
    }
    // 消耗が反映された時点で整備し、買える条件で最大限の効果を比較する。
    const worn = items.map(([slot])=>slot).filter(slot=>slotOf(state,slot).condition!=='good');
    const affordable = worn.slice(0,Math.floor(state.club.finance.budget/3));
    if (affordable.length) state = repairEquipment(state,affordable);
    if (mode === 'staged') {
      for (let work=nextGroundUpgrade(state);work&&state.club.finance.savings>=work.price;work=nextGroundUpgrade(state)) {
        state = upgradeGround(state);
      }
    }
    return state;
  }

  const records = [];
  for (const [school,settings] of Object.entries(schools)) {
    if (schoolFilter&&schoolFilter!==school) continue;
    for (const mode of options.split(',')) {
      for (const seed of seeds) {
        const initial=newGame(seed,settings);
        initial.schools[initial.ownSchool].roster=players(initial).filter(player=>player.grade===1).map(player=>player.id);
        let state=changeWeek(initial,week);
        if (mode !== 'staged') state.schools[state.ownSchool].facility = 3;
        const gains = [];
        for (let year=0;year<3;year++) {
          const start = new Map(players(state).map(p=>[p.id,mean(p.play.ab)]));
          while (state.clock.day<dayFromDate(2027+year,4,1)) {
            state=maintain(state,mode);
            const day=state.clock.day++;
            processTrainingDay(state,day);
            financeMonth(state);
            equipmentMonth(state);
            recoverInjuries(state);
          }
          const kept = players(state).filter(p=>start.has(p.id));
          gains.push(mean(kept.map(p=>mean(p.play.ab)-start.get(p.id))));
          if(year<2)for(const player of players(state))player.grade++;
        }
        const power=powerOf(state,state.ownSchool);
        if(mode!=='none'){
          const items=mode==='old'?starterItems:[...starterItems,...extraItems];
          assert.ok(items.every(([slot])=>slotOf(state,slot).level===2),'強化品を全枠に取得');
        }
        for (const player of players(state)) Object.assign(player.play.cond,{fatigue:0,form:0,morale:50,injury:null});
        const team = prepareFriendly(state,baseSetup(state)).input.teams[0];
        records.push({seed,school,mode,gains,power,ground:groundGrowth(state),team});
      }
      const group = records.filter(row=>row.school===school&&row.mode===mode);
      console.log(JSON.stringify({school,mode,grow:mean(group.map(row=>row.gains.reduce((sum,gain)=>sum+gain,0))),
        power:mean(group.map(row=>row.power)),ground:mean(group.map(row=>row.ground))}));
      writeFileSync(second,JSON.stringify(records));
    }
  }
} else if (command === 'match') {
  const {MatchSession} = await import('../matchSession.js');
  const {RULES} = await import('../../data/rules.js');
  const before = JSON.parse(readFileSync(first,'utf8'));
  const after = JSON.parse(readFileSync(second,'utf8'));
  const find = (rows,school,mode,seed) => rows.find(row=>row.school===school&&row.mode===mode&&row.seed===seed);
  for (const school of options ? [options] : Object.keys(schools)) {
    const results = {old:[],new:[],direct:[]};
    for (const seed of seeds) {
      const old = find(before,school,'old',seed);
      const current = find(after,school,'new',seed);
      const none = find(before,school,'none',seed);
      for (const [label,team,opponent] of [['old',old,none],['new',current,none],['direct',current,old]]) {
        for (const rnd of [0,1,2,3]) {
          const swapped = rnd%2;
          const teams = swapped ? [opponent.team,team.team] : [team.team,opponent.team];
          const session = new MatchSession({seed:seed*2+Math.floor(rnd/2),teams,changes:[],rules:RULES.league});
          session.advance(Infinity);
          const {score,xg} = session.result();
          results[label].push({goals:score[swapped]-score[1-swapped],xg:xg[swapped]-xg[1-swapped]});
        }
      }
    }
    console.log(JSON.stringify({school,...Object.fromEntries(Object.entries(results).map(([label,values])=>{
      const goals=values.map(value=>value.goals);
      const xg=values.map(value=>value.xg),xgDiff=mean(xg);
      const paired=seeds.map((_,i)=>mean(xg.slice(i*4,i*4+4)));
      const xgSe=Math.sqrt(paired.reduce((sum,value)=>sum+(value-xgDiff)**2,0)/(paired.length*(paired.length-1)));
      return [label,{matches:goals.length,goalDiff:mean(goals),xgDiff,xgSe,
        pointsRate:mean(goals.map(value=>value>0?1:value===0?1/3:0)),
        wins:goals.filter(value=>value>0).length,draws:goals.filter(value=>value===0).length}];
    }))}));
  }
} else {
  throw new Error('cohort または match を指定してください');
}
