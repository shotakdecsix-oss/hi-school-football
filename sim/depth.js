// B66 選手層分析。選手から毎回計算する（保存しない）。調整する定数はこのファイルの DEPTH だけ。
// 厚さ = 先発枠（NEED 人）と控え枠（BACKUP 人）に、適任の選手を能力の高い順に当てはめた重み付き平均。
//   重み: 先発 W_STARTER、控え W_BACKUP。枠に選手が足りなければ、その枠は能力 0 として平均する（人数が少ないと下がる）。
//   能力 = そのポジションの重要能力の平均（20段階）× (0.8 + 適性/100)。エンジンの適性の倍率と同じ式。
// 適任 = 適性 APT_OK 以上（コンバートの完了ラインと同じ）。怪我で出られない・引退した選手は数えない。
import {POSITIONS,positionScore,isActivePlayer,ownPlayers} from './players.js';
import {CONVERSION_GOAL} from './conversion.js';
import {matchAvailable} from './injuries.js';

export const DEPTH={
  APT_OK:CONVERSION_GOAL,
  NEED:{GK:1,CB:2,LB:1,RB:1,DM:1,CM:2,AM:1,LW:1,RW:1,FW:2},
  BACKUP:1,
  W_STARTER:1,
  W_BACKUP:.5,
  // 段階の境界（能力と同じ20段階。四捨五入した値で比べる）。能力の色分け（B26）の 6・14 は高校の序盤〜3年目の得点（2〜10）に合わず使えないため別に持つ
  THIN_MAX:4,
  THICK_MIN:8,
  // コンバート候補: 適性は APT_OK 未満で、そのポジションの能力が「いまの層の得点 × CAND_RATIO」と CAND_FLOOR の大きい方以上の選手を、上位 CAND_MAX 人まで
  CAND_RATIO:1,
  CAND_FLOOR:3,
  CAND_MAX:3
};
export const DEPTH_STAGES=['なし','薄い','ふつう','厚い'];

const level=(player,pos)=>positionScore(player,pos)/10;
export const effectiveLevel=(player,pos)=>level(player,pos)*(.8+(player.play.pos[pos]||0)/100);
export function depthStage(score,count){
  if(!count)return 'なし';
  const n=Math.round(score);
  return n>=DEPTH.THICK_MIN?'厚い':n<=DEPTH.THIN_MAX?'薄い':'ふつう';
}
// players: 部員（引退を含んでよい）、day: 怪我の判定に使う日。pos のポジションの層。
export function positionDepth(players,pos,day){
  const rows=players.filter(isActivePlayer).map(p=>({id:p.id,player:p,apt:p.play.pos[pos]||0,ability:level(p,pos),out:!matchAvailable(p,day)}));
  const fit=rows.filter(r=>r.apt>=DEPTH.APT_OK).map(r=>({...r,eff:effectiveLevel(r.player,pos)}))
    .sort((a,b)=>b.eff-a.eff||a.id.localeCompare(b.id));
  const counted=fit.filter(r=>!r.out),need=DEPTH.NEED[pos],slots=need+DEPTH.BACKUP;
  let sum=0,weight=0;
  for(let i=0;i<slots;i++){const w=i<need?DEPTH.W_STARTER:DEPTH.W_BACKUP;weight+=w;sum+=w*(counted[i]?.eff||0);}
  const score=sum/weight;
  const bar=Math.max(DEPTH.CAND_FLOOR,score*DEPTH.CAND_RATIO);
  const candidates=rows.filter(r=>r.apt<DEPTH.APT_OK&&r.ability>=bar)
    .sort((a,b)=>b.ability-a.ability||b.apt-a.apt||a.id.localeCompare(b.id)).slice(0,DEPTH.CAND_MAX);
  return {pos,score,stage:depthStage(score,counted.length),count:counted.length,need,fit,candidates};
}
export function squadDepth(state){
  const players=ownPlayers(state);
  return Object.fromEntries(POSITIONS.map(pos=>[pos,positionDepth(players,pos,state.clock.day)]));
}
