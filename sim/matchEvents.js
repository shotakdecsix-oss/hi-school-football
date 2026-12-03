import {EV} from '../engine/consts.js';
export const INJURY_KIND = ['', 'bruise', 'sprain', 'strain'];
export const INJURY_LABEL = ['', '打撲', '捻挫', '肉離れ'];

export const recordedChance = e => e[1] === EV.SHOT && e.length >= 8 && e[4] >= 0.20 && e[4] <= 1;

// スロットにその時点でいた人物へ帰属させる。交代なしの追記（離脱=2）は同じ怪我にまとめる。
export function matchInjuries(input, events, until = Infinity) {
  const teams=input.teams.map(t=>t.players.slice()), injuries=new Map();
  for(const e of events){
    if(e[0]>until)continue;
    if(e[1]===EV.INJURY){
      const p=teams[e[2]]?.[e[3]-e[2]*11];if(!p||!INJURY_KIND[e[4]])continue;
      const key=`${e[2]}:${p.id}`,old=injuries.get(key);
      injuries.set(key,{id:p.id,player:p,team:e[2],slot:e[3]-e[2]*11,kind:INJURY_KIND[e[4]],kindCode:e[4],t:old?.t??e[0],out:e[5],noSub:e[5]===2||!!old?.noSub});
    }else if(e[1]===EV.SUB&&e[5]===1)teams[e[2]][e[3]]=input.teams[e[2]].bench[e[4]];
  }
  return [...injuries.values()];
}

export function matchXg(events, engine) {
  return [0,1].map(team=>{
    const shots=events.filter(e=>e[1]===EV.SHOT&&e[2]===team);
    if(!shots.length)return engine>=40?0:null;
    if(shots.some(e=>e.length<8||!Number.isFinite(e[4])||e[4]<0||e[4]>1))return null;
    return shots.reduce((sum,e)=>sum+Math.round(e[4]*1000),0)/1000;
  });
}
