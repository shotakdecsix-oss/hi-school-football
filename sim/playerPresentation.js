import {AB} from '../engine/abil.js';
import {primaryPosition} from './players.js';
// 上から時計回り。集計用の表示で、保存能力や試合入力は変更しない。
export const FIELD_AXES=[['攻撃',['SHT','OFF','CRS','SET']],['視野・判断',['VIS','DEC','ANT']],['スピード',['SPD','ACC','AGI']],['身体',['STM','STR','BAL','WRK']],['守備',['TCK','MRK','POS']],['精神',['CMP','CON','AGG','LDR']],['空中戦',['HED','JMP']],['技術',['PAS','LNG','TRP','DRI']]];
export const GK_AXES=[['反応',['GKR']],['判断',['DEC','ANT','VIS']],['俊敏',['SPD','ACC','AGI']],['体力',['STM','STR','BAL']],['1対1',['GK1']],['高い球',['GKH','JMP']],['捕球',['GKC']],['配球',['GKD','PAS','LNG']]];
export const abilityValues=(player,gk=primaryPosition(player)==='GK')=>(gk?GK_AXES:FIELD_AXES).map(([label,keys])=>({label,value:keys.reduce((n,k)=>n+player.play.ab[AB[k]],0)/keys.length/10}));
export function sortPlayers(players,key,direction=1,status=()=>0) {
  const read=p=>key==='name'?p.kana.join(''):key==='grade'?p.grade:key==='position'?primaryPosition(p):key==='status'?status(p):key==='form'?p.play.cond.form:key==='fatigue'?p.play.cond.fatigue:key.startsWith('axis:')?Math.round(abilityValues(p,false)[+key.slice(5)].value):p.play.season[key]??null;
  return players.slice().sort((a,b)=>{const x=read(a),y=read(b);if(x===null||y===null)return x===y?0:x===null?1:-1;return direction*(typeof x==='string'?x.localeCompare(y,'ja'):x-y)||b.grade-a.grade||a.play.no-b.play.no;});
}
