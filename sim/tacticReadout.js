import {normTactics} from '../data/tactics.js';
import {EV} from '../engine/consts.js';

export function tacticReadout(input, events, ownStats, until=Infinity) {
  // 同じtickの変更は試合と同じ順で適用し、そのtickの出来事に最後の指示を使う。
  const byTick=new Map([[0,normTactics(input.teams[0].tactics)]]);
  for (const change of input.changes||[]) {
    if(change.k===0&&change.type==='tac'&&change.t<=until)byTick.set(change.t,normTactics(change.tactics));
  }
  const timeline=[...byTick].sort((a,b)=>a[0]-b[0]);
  const heights=[...new Set(timeline.map(([,t])=>Math.sign(t.line)).filter(Boolean))];
  const line=new Map(heights.map(height=>[height,[]]));
  let cursor=0;
  for (const e of events) {
    const [tick,type,team]=e;
    if (tick>until) break;
    if (type!==EV.OFFSIDE || team!==1) continue;
    while (timeline[cursor+1]?.[0]<=tick) cursor++;
    line.get(Math.sign(timeline[cursor][1].line))?.push(tick);
  }
  const {pressZone:zone,pressPower:power}=timeline[0][1];
  const press=timeline.some(([,t])=>t.pressZone||t.pressPower)?{
    zone,power,changed:timeline.some(([,t])=>t.pressZone!==zone||t.pressPower!==power),
    tackles:ownStats?.tklW??null,interceptions:ownStats?.int??null
  }:null;
  return {line:[...line].map(([height,ticks])=>({height,ticks})),press};
}
