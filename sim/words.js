// SHO の文章（引退の言葉・入部の一言・中学生の紹介文・視察の報告）の選び方。
// 保存項目は作らず、ゲームの乱数も使わない。ゲームの種と人物の id から毎回決めるので、同じ選手はいつも同じ文になる。
import {AB} from '../engine/abil.js';
import {personalityOf} from './personality.js';
import {primaryPosition,roleAbilityKeys,roleScore} from './players.js';
import {recruitRecommendation} from './recruiting.js';
import {RETIRE_WORDS} from '../data/retireWords.js';
import {JOIN_WORDS} from '../data/joinWords.js';
import {JUNIOR_INTRO} from '../data/juniorIntro.js';
import {SCOUT_REPORT} from '../data/scoutReport.js';

function hash(s) {
  let h=2166136261;
  for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);
  return h>>>0;
}
const pick=(lines,key,used)=>{
  let at=hash(key)%lines.length;
  if(used){ // 同じ場に並ぶ人どうしは、行が余っている限り重ねない
    for(let n=0;n<lines.length&&used.has(lines[at]);n++)at=(at+1)%lines.length;
    used.add(lines[at]);
  }
  return lines[at];
};

// 引退の言葉。rows は引退の日の {player, apps}。出番が少なかった＝公式戦の出場が、数えた試合の4分の1未満。
export function retireWords(seed,rows,{won,games}) {
  const used=new Set();
  return Object.fromEntries(rows.map(({player,apps})=>{
    const situation=games>0&&apps*4<games?'出番が少なかった':won?'勝って引退':'負けて引退';
    return [player.id,pick(RETIRE_WORDS[personalityOf(player).type][situation],`retire:${seed}:${player.id}`,used)];
  }));
}
export function joinWords(seed,players) {
  const used=new Set();
  return Object.fromEntries(players.map(p=>[p.id,pick(JOIN_WORDS[personalityOf(p).type],`join:${seed}:${p.id}`,used)]));
}

// 長所: 6つの能力のまとまりを、中学3年の候補の平均・標準偏差（150ゲーム・1650人の測定）で比べて一番高いもの。GK は「守れる」。
const STRENGTHS={
  '速い':[['SPD','ACC','AGI'],35.7,20.3],
  'うまい':[['PAS','TRP','DRI','LNG'],22.7,14.0],
  '強い':[['STR','BAL','JMP','HED'],29.9,18.1],
  '賢い':[['DEC','VIS','ANT','CMP'],18.3,11.7],
  '守れる':[['TCK','MRK','POS'],21.7,14.9],
  '決められる':[['SHT','OFF','CMP'],20.6,14.9],
};
export function strengthOf(player) {
  if(primaryPosition(player)==='GK')return '守れる';
  const z=([keys,mean,sd])=>(keys.reduce((n,k)=>n+player.play.ab[AB[k]],0)/keys.length-mean)/sd;
  return Object.keys(STRENGTHS).reduce((a,b)=>z(STRENGTHS[b])>z(STRENGTHS[a])?b:a);
}
// 見込み: 伸びしろ（潜在 pot − いまの位置の総合力）。境目は同じ測定の三分位。
export function prospectOf(player) {
  const keys=roleAbilityKeys(primaryPosition(player));
  const room=keys?player.pot-roleScore(player):0;
  return room>=63?'高':room>=43?'中':'低';
}
export const juniorIntro=(seed,player)=>pick(JUNIOR_INTRO[strengthOf(player)][prospectOf(player)][personalityOf(player).type],`intro:${seed}:${player.id}`);

// 視察の評価: 画面の「声かけおすすめ度」と合わせる（戦力として期待=当たり／見送りも検討=期待外れ／ほかは普通）。
const GRADE={'戦力として期待':'当たり','見送りも検討':'期待外れ'};
export const scoutGrade=(state,id)=>GRADE[recruitRecommendation(state,id).label]??'普通';
export const scoutReport=(state,id)=>state.recruit.obs[id]?pick(SCOUT_REPORT[scoutGrade(state,id)],`scout:${state.meta.seed}:${id}`):null;
