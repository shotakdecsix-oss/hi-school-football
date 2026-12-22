// B68 登録ポジション: play.regPos={pos,day}（任意。無ければ従来と同じ）。
// 効くのは「その位置の出場で適性が上がる速さ」と「自動選出の加点」だけ。エンジンの入力は変えない。コンバート指導（conversion.js）とは別。
import {cloneState} from './cold.js';
import {POSITIONS,isActivePlayer,ownPlayers} from './players.js';

export const K_REG_GROW=1.5; // 登録位置の出場経験の倍率（満額）
export const K_REG_DAYS=28;  // 変えてから満額になるまでの日数（0日目は1倍から直線で上がる）
export const K_REG_PICK=.08; // 自動選出で、登録位置の枠の点数に足す割合

export const regPosition=player=>player?.play?.regPos?.pos??null;
export function regGrowFactor(player,pos,day) {
  const reg=player?.play?.regPos;
  if(!reg||reg.pos!==pos)return 1;
  return 1+(K_REG_GROW-1)*Math.max(0,Math.min(1,(day-reg.day)/K_REG_DAYS));
}
export const regPickFactor=(player,pos)=>regPosition(player)===pos?1+K_REG_PICK:1;
export const validRegPos=(reg,day)=>reg===undefined||reg!==null&&typeof reg==='object'&&
  POSITIONS.includes(reg.pos)&&Number.isInteger(reg.day)&&reg.day>=0&&reg.day<=day;

// pos が空なら未設定に戻す。同じ位置を選び直しても開始日は変えない。
export function setRegPosition(state,id,pos) {
  const player=ownPlayers(state).find(p=>p.id===id);
  if(!isActivePlayer(player))throw new Error('現役の部員を選んでください');
  if(pos&&!POSITIONS.includes(pos))throw new Error('ポジションが不正です');
  if(regPosition(player)===(pos||null))return state;
  const next=cloneState(state),play=next.persons[id].play;
  if(pos)play.regPos={pos,day:next.clock.day};
  else delete play.regPos;
  return next;
}
