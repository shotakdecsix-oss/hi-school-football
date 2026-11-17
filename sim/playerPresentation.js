import {calendar,dayFromDate,daysInMonth} from './clock.js';
import {AB} from '../engine/abil.js';
import {primaryPosition,roleScore,isActivePlayer} from './players.js';
// 上から時計回り。集計用の表示で、保存能力や試合入力は変更しない。
export const FIELD_AXES=[['攻撃',['SHT','OFF','CRS','SET']],['視野・判断',['VIS','DEC','ANT']],['スピード',['SPD','ACC','AGI']],['身体',['STM','STR','BAL','WRK']],['守備',['TCK','MRK','POS']],['精神',['CMP','CON','AGG','LDR']],['空中戦',['HED','JMP']],['技術',['PAS','LNG','TRP','DRI']]];
export const GK_AXES=[['反応',['GKR']],['判断',['DEC','ANT','VIS']],['俊敏',['SPD','ACC','AGI']],['体力',['STM','STR','BAL']],['1対1',['GK1']],['高い球',['GKH','JMP']],['捕球',['GKC']],['配球',['GKD','PAS','LNG']]];
export const abilityValues=(player,gk=primaryPosition(player)==='GK')=>(gk?GK_AXES:FIELD_AXES).map(([label,keys])=>({label,value:keys.reduce((n,k)=>n+player.play.ab[AB[k]],0)/keys.length/10}));
export function annualGrowth(state) {
  const {year,month,date}=calendar(state.clock.day);
  const from=Math.max(0,dayFromDate(year-1,month,Math.min(date,daysInMonth(year-1,month))));
  const totals=new Map();
  for(const report of state.inbox){
    if(report.kind!=='growth'||report.day<=from||report.day>state.clock.day)continue;
    for(const [id,k,before,after] of report.params.changes){
      if(!totals.has(id))totals.set(id,Array(32).fill(0));
      totals.get(id)[k]+=after-before;
    }
  }
  return totals;
}
const rankLimits=[150,130,110,90,70,50,30];
export function highSchoolRank(score) {
  const at=rankLimits.findIndex(min=>score>=min);
  return 'SABCDEFG'[at<0?7:at];
}
export const starsLabel=stars=>stars?'★'.repeat(stars):'—';
export function squadRatings(players) {
  const active=players.filter(isActivePlayer);
  const scores=active.map(p=>roleScore(p));
  return Object.fromEntries(players.map(p=>{
    const score=roleScore(p),rank=highSchoolRank(score);
    if(!isActivePlayer(p)) return [p.id,{score,rank,stars:null}];
    const below=scores.filter(n=>n<score).length, tied=scores.filter(n=>n===score).length;
    const stars=Math.min(5,1+Math.floor(5*(below+tied/2)/scores.length));
    return [p.id,{score,rank,stars}];
  }));
}
export function sortPlayers(players,key,direction=1,status=()=>0,stats=p=>p.play.season) {
  const read=p=>key==='name'?p.kana.join(''):key==='grade'?p.grade:key==='position'?primaryPosition(p):key==='status'?status(p):key==='form'?p.play.cond.form:key==='fatigue'?p.play.cond.fatigue:key.startsWith('axis:')?Math.round(abilityValues(p,false)[+key.slice(5)].value):stats(p)[key]??null;
  return players.slice().sort((a,b)=>{const x=read(a),y=read(b);if(x===null||y===null)return x===y?0:x===null?1:-1;return direction*(typeof x==='string'?x.localeCompare(y,'ja'):x-y)||b.grade-a.grade||a.play.no-b.play.no;});
}
