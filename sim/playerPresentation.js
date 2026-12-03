import {calendar,dayFromDate,daysInMonth} from './clock.js';
import {AB} from '../engine/abil.js';
import {primaryPosition,roleScore,isActivePlayer} from './players.js';
import {lowStartOn,standingOf} from './standing.js';
// 上から時計回り。集計用の表示で、保存能力や試合入力は変更しない。
export const FIELD_AXES=[['攻撃',['SHT','OFF','CRS','SET']],['視野・判断',['VIS','DEC','ANT']],['スピード',['SPD','ACC','AGI']],['身体',['STM','STR','BAL','WRK']],['守備',['TCK','MRK','POS']],['精神',['CMP','CON','AGG','LDR']],['空中戦',['HED','JMP']],['技術',['PAS','LNG','TRP','DRI']]];
export const GK_AXES=[['反応',['GKR']],['判断',['DEC','ANT','VIS']],['俊敏',['SPD','ACC','AGI']],['体力',['STM','STR','BAL']],['1対1',['GK1']],['高い球',['GKH','JMP']],['捕球',['GKC']],['配球',['GKD','PAS','LNG']]];
export const abilityValues=(player,gk=primaryPosition(player)==='GK')=>(gk?GK_AXES:FIELD_AXES).map(([label,keys])=>({label,value:keys.reduce((n,k)=>n+player.play.ab[AB[k]],0)/keys.length/10}));
export const PLAYER_TYPE_THRESHOLD=1.0;
const typeGroups=[['スピード系',['SPD','ACC','AGI']],['パワー系',['STR','BAL','JMP','HED']],['スタミナ系',['STM','WRK','AGG']],['テクニック系',['DRI','TRP','PAS','LNG']],['頭脳系',['DEC','VIS','ANT','POS']]];
const RELATIVE_TYPE_THRESHOLD = 0.50;

// 学年ごとの各系統平均。一般入部と同じ能力生成（seed 1000〜1199、各学年2400人）。
const WEAK = [
  [2.78615, 2.15521, 7.03033, 1.58396, 1.26891],
  [3.30489, 2.69353, 7.19906, 1.78024, 1.42930],
  [3.92188, 3.19829, 7.46071, 1.97758, 1.64593],
];
const LEGACY_WEAK = [
  [6.18542, 5.36883, 8.17878, 4.41069, 3.61426],
  [6.89207, 6.17295, 8.42057, 4.86322, 4.19685],
  [7.62365, 6.81253, 8.71468, 5.28766, 4.75698],
];
const STANDARD = [
  [6.83128, 6.01633, 8.39540, 5.05701, 4.24971],
  [7.56396, 6.84574, 8.64539, 5.53722, 4.86684],
  [8.26617, 7.45482, 8.92900, 5.93061, 5.39905],
];
const STRONG = [
  [7.84837, 7.03511, 8.73581, 6.07550, 5.26314],
  [8.55742, 7.84043, 8.97751, 6.53328, 5.86122],
  [9.29653, 8.48591, 9.27319, 6.96316, 6.43146],
];

export function playerTypeReference(state) {
  if (!state?.ownSchool) return null;
  const standing = Math.min(100, Math.max(0, standingOf(state)));
  const [from, to, weight] = standing <= 50
    ? [lowStartOn(state) ? WEAK : LEGACY_WEAK, STANDARD, standing / 50]
    : [STANDARD, STRONG, (standing - 50) / 50];
  return {
    school: state.ownSchool,
    means: from.map((row, grade) => row.map((value, i) => value + (to[grade][i] - value) * weight)),
  };
}

export function playerType(player, reference) {
  const mean=keys=>keys.reduce((sum,key)=>sum+player.play.ab[AB[key]],0)/keys.length/10;
  const baseline = reference && reference.school === player.school ? reference.means[player.grade - 1] : undefined;
  const scores=typeGroups.map(([label,keys],i)=>({label,value:mean(keys)-(baseline?.[i] ?? 0)})).sort((a,b)=>b.value-a.value);
  const threshold = baseline ? RELATIVE_TYPE_THRESHOLD : PLAYER_TYPE_THRESHOLD;
  const strength=scores[0].value-scores[1].value>=threshold?scores[0].label:'バランス型';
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
export const RANK_NAMES={S:'全国トップ級',A:'全国上位',B:'県トップ級',C:'県上位',D:'県平均',E:'県下位',F:'発展途上',G:'入部したて'};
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
