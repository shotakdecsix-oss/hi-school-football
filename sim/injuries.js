import {ownPlayers,isActivePlayer} from './players.js';
import {randomInt,PURPOSE} from './rng.js';
import {careInjury} from './managerPerks.js';
import {addGenerationNotice} from './generation.js';
import {matchInjuries} from './matchEvents.js';

export const INJURIES={
  bruise:{name:'打撲',min:2,max:4},
  sprain:{name:'捻挫',min:7,max:14},
  strain:{name:'肉離れ',min:14,max:28}
};
export const injured=(player,day)=>player?.play?.cond?.injury?.until>day;
export const matchAvailable=(player,day)=>isActivePlayer(player)&&!injured(player,day);
export function validateInjury(value) {
  return value==null||Object.hasOwn(INJURIES,value.kind)&&Number.isInteger(value.until)&&value.until>=0;
}
export function recordInjuries(state,day,participants,match=false) {
  const players=ownPlayers(state).filter(isActivePlayer);
  for(const [id,effort] of participants) {
    const p=state.persons[id];
    if(!matchAvailable(p,day)||effort<=0)continue;
    // 新人戦の出場可能人数を確保する。
    const peers=players.filter(other=>(p.grade===3||other.grade<3)&&matchAvailable(other,day));
    if(peers.length<=11)continue;
    const risk=(match?24:5)*effort*(.5+p.pers.inj/100)*(1+3*(p.play.cond.fatigue/100)**2)*careInjury(state);
    const sample=offset=>randomInt(state.meta.seed,PURPOSE.injury,id,day*8+(match?4:0)+offset,0,9999);
    if(sample(0)>=risk)continue;
    const severity=sample(1),kind=severity<7000?'bruise':severity<9400?'sprain':'strain',type=INJURIES[kind];
    const days=type.min+sample(2)%(type.max-type.min+1);
    p.play.cond.injury={kind,until:day+days+1};
    addGenerationNotice(state,'injury',{id,kind,until:p.play.cond.injury.until},false);
  }
}
export function recoverInjuries(state) {
  for(const p of ownPlayers(state)) {
    const injury=p.play.cond.injury;
    if(injury&&injury.until<=state.clock.day){
      p.play.cond.injury=null;
      if(isActivePlayer(p))addGenerationNotice(state,'injury',{id:p.id,kind:injury.kind,recovered:true},false);
    }
  }
}

export function recordMatchInjuries(state,result,matchId) {
  for(const row of matchInjuries(result.input,result.events)){
    if(row.team!==0)continue;
    const p=state.persons[row.id];if(!p)continue;
    if(state.inbox.some(e=>e.kind==='injury'&&e.params?.match===String(matchId)&&e.params.id===row.id))continue;
    const type=INJURIES[row.kind];
    const days=randomInt(state.meta.seed,PURPOSE.injury,`match:${matchId}:${row.id}`,row.t,type.min,type.max);
    const until=state.clock.day+days+1;
    // 別の離脱が残っていた場合にも復帰を早めない。
    if(!p.play.cond.injury||p.play.cond.injury.until<until)p.play.cond.injury={kind:row.kind,until};
    addGenerationNotice(state,'injury',{id:row.id,kind:row.kind,until:p.play.cond.injury.until,match:String(matchId)},false);
  }
}
