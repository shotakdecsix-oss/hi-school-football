import {calendar,dayFromDate,daysInMonth} from './clock.js';
import {AB} from '../engine/abil.js';
import {primaryPosition,roleScore,isActivePlayer} from './players.js';
import {nicknameOf} from './playerTypes.js';
// 上から時計回り。集計用の表示で、保存能力や試合入力は変更しない。
export const FIELD_AXES=[['攻撃',['SHT','OFF','CRS','SET']],['視野・判断',['VIS','DEC','ANT']],['スピード',['SPD','ACC','AGI']],['身体',['STM','STR','BAL','WRK']],['守備',['TCK','MRK','POS']],['精神',['CMP','CON','AGG','LDR']],['空中戦',['HED','JMP']],['技術',['PAS','LNG','TRP','DRI']]];
export const GK_AXES=[['反応',['GKR']],['判断',['DEC','ANT','VIS']],['俊敏',['SPD','ACC','AGI']],['体力',['STM','STR','BAL']],['1対1',['GK1']],['高い球',['GKH','JMP']],['捕球',['GKC']],['配球',['GKD','PAS','LNG']]];
export const abilityValues=(player,gk=primaryPosition(player)==='GK')=>(gk?GK_AXES:FIELD_AXES).map(([label,keys])=>({label,value:keys.reduce((n,k)=>n+player.play.ab[AB[k]],0)/keys.length/10}));
export const PLAYER_TYPE_THRESHOLD=1.0;
const typeGroups=[['スピード系',['SPD','ACC','AGI']],['パワー系',['STR','BAL','JMP','HED']],['スタミナ系',['STM','WRK','AGG']],['テクニック系',['DRI','TRP','PAS','LNG']],['頭脳系',['DEC','VIS','ANT','POS']]];
// 高校の画面かどうかの印。高校は二つ名（sim/playerTypes.js）、印の無い画面（サクセス）は従来の呼び名。
export const playerTypeReference=state=>state?.ownSchool?'hs':null;

export function playerType(player, reference) {
  if(reference)return `${nicknameOf(player)} ${primaryPosition(player)}`;
  const mean=keys=>keys.reduce((sum,key)=>sum+player.play.ab[AB[key]],0)/keys.length/10;
  const scores=typeGroups.map(([label,keys])=>({label,value:mean(keys)})).sort((a,b)=>b.value-a.value);
  const strength=scores[0].value-scores[1].value>=PLAYER_TYPE_THRESHOLD?scores[0].label:'バランス型';
  const direction=mean(['SHT','DRI','OFF','CRS'])-mean(['TCK','MRK','POS','ANT']);
  return `${direction>=PLAYER_TYPE_THRESHOLD?'攻撃的':direction<=-PLAYER_TYPE_THRESHOLD?'守備的':''}${strength} ${primaryPosition(player)}`;
}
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
// 日本の高校年代の総合値に対するゲーム用の固定評価基準。
const rankLimits=[105,92,80,68,56,44,32];
// 段階（S〜G。内部の値）の呼称。総合値（×10 の尺度）の閾値は上の rankLimits: S≥105・A≥92・B≥80・C≥68・D≥56・E≥44・F≥32・G未満
export const RANK_NAMES={S:'全国トップ級',A:'全国上位',B:'県トップ級',C:'県上位',D:'県平均',E:'県下位',F:'発展途上',G:'基礎段階'};
export const rankName=rank=>RANK_NAMES[rank]||String(rank??'');
export function highSchoolRank(score) {
  const at=rankLimits.findIndex(min=>score>=min);
  return 'SABCDEFG'[at<0?7:at];
}
export const starsLabel=stars=>stars?'★'.repeat(stars):'—';
export function squadRatings(players) {
  const active=players.filter(isActivePlayer);
  const scores=active.map(roleScore),n=scores.length;
  const mean=scores.reduce((sum,x)=>sum+x,0)/(n||1);
  const spread=Math.sqrt(scores.reduce((sum,x)=>sum+(x-mean)**2,0)/(n||1));
  return Object.fromEntries(players.map(p=>{
    const score=roleScore(p),rank=highSchoolRank(score);
    if(!isActivePlayer(p)) return [p.id,{score,rank,stars:null}];
    const z=spread>1e-9?(score-mean)/spread:0;
    const stars=z>=1.25?5:z>=.5?4:z>-.5?3:z>-1.25?2:1;
    return [p.id,{score,rank,stars}];
  }));
}
export function sortPlayers(players,key,direction=1,status=()=>0,stats=p=>p.play.season) {
  const read=p=>key==='name'?p.kana.join(''):key==='grade'?p.grade:key==='position'?primaryPosition(p):key==='status'?status(p):key==='form'?p.play.cond.form:key==='fatigue'?p.play.cond.fatigue:key.startsWith('axis:')?Math.round(abilityValues(p,false)[+key.slice(5)].value):stats(p)[key]??null;
  return players.slice().sort((a,b)=>{const x=read(a),y=read(b);if(x===null||y===null)return x===y?0:x===null?1:-1;return direction*(typeof x==='string'?x.localeCompare(y,'ja'):x-y)||b.grade-a.grade||a.play.no-b.play.no;});
}
