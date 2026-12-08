// ライバル校（設計6）。公式戦の対戦記録から導出する（新しい保存項目は作らない）。
// 直近2年度に公式戦で2回以上当たった相手のうち、点数が最大の1校。決定性: 同点は直近の対戦が新しい方・校ID順。
import {hashStr} from '../engine/core/rng.js';
import {calendar} from './clock.js';
import {isOwnMatch,powerOf,winnerOf} from './competitions.js';

export const RIVAL_YEARS=2;      // 数える年度の幅（今年度と前年度）
export const RIVAL_MIN_MEET=2;   // 最低の対戦数
export const RIVAL_GAP=2.5;      // 力（powerOf。おおよそ3〜10）の差がこれ以上なら、格が離れていてライバルにならない
export const UPSET_GAP=.4;       // 力の差がこれ以上の相手との勝敗は番狂わせ
export const RS_CLOSE=1, RS_EXTRA=1.5, RS_UPSET=2, RS_REPEAT=1;
const opponentOf=(state,m)=>m.home===state.ownSchool?m.away:m.home;
const diff=(state,m)=>m.home===state.ownSchool?m.res.h-m.res.a:m.res.a-m.res.h;

// 公式戦の対戦を、相手校ごとにまとめる（今年度から数えて RIVAL_YEARS 年度分）
export function meetings(state) {
  const season=calendar(state.clock.day).season,out={};
  for(const m of Object.values(state.matches)) {
    const c=state.comps[m.comp];
    if(!isOwnMatch(state,m)||!m.res||!c?.profile||c.season>season||c.season<=season-RIVAL_YEARS)continue;
    (out[opponentOf(state,m)]??=[]).push(m);
  }
  for(const list of Object.values(out))list.sort((a,b)=>a.day-b.day||a.id.localeCompare(b.id));
  return out;
}
// 対戦の点数: 接戦（1点差以内）・延長/PK・番狂わせ（力で下の相手に負ける/上の相手に勝つ）・同じ相手との再戦
export function rivalScore(state,opp,list) {
  let score=0;const gap=powerOf(state,state.ownSchool)-powerOf(state,opp);
  list.forEach((m,i)=>{
    const d=diff(state,m),won=winnerOf(m)===state.ownSchool;
    if(Math.abs(d)<=RS_CLOSE)score+=RS_CLOSE;
    if(m.res.et||m.res.pk)score+=RS_EXTRA;
    if(won&&gap<-UPSET_GAP||!won&&gap>UPSET_GAP)score+=RS_UPSET;
    if(i>0)score+=RS_REPEAT;
  });
  return Math.round(score*100)/100;
}
export function rivalOf(state) {
  let best=null;
  for(const [opp,list] of Object.entries(meetings(state))) {
    if(list.length<RIVAL_MIN_MEET||!state.schools[opp])continue;
    if(Math.abs(powerOf(state,state.ownSchool)-powerOf(state,opp))>=RIVAL_GAP)continue;
    const score=rivalScore(state,opp,list),last=list[list.length-1].day;
    if(!best||score>best.score||score===best.score&&(last>best.last||last===best.last&&opp<best.id))best={id:opp,score,last,meets:list.length};
  }
  return best;
}
// 通算の公式戦の記録（年度で切らない。ライバルの判定は変えず、表示だけに使う）。recent は新しい順
export function rivalRecord(state,opp,limit=3) {
  const list=Object.values(state.matches).filter(m=>isOwnMatch(state,m)&&m.res&&state.comps[m.comp]?.profile&&opponentOf(state,m)===opp)
    .sort((a,b)=>b.day-a.day||b.id.localeCompare(a.id));
  const rows=list.map(m=>{
    const own=m.home===state.ownSchool,win=winnerOf(m),pk=m.res.pk&&(own?m.res.pk:[m.res.pk[1],m.res.pk[0]]);
    return {id:m.id,season:state.comps[m.comp].season,comp:state.comps[m.comp].name||'',
      result:win===state.ownSchool?'勝':win?'敗':'分',gf:own?m.res.h:m.res.a,ga:own?m.res.a:m.res.h,pk:pk||null,et:!!m.res.et};
  });
  const count=r=>rows.filter(x=>x.result===r).length;
  return {total:rows.length,w:count('勝'),d:count('分'),l:count('敗'),recent:rows.slice(0,limit)};
}
// エースの試合前のひと言。直近の公式戦の結果で選び、同じ試合の前では同じ文になる。学年を問わず言える内容にする
export const ACE_LINES={
  勝:['この前の借りは、今日返す。','同じ相手に、何度も負けるつもりはない。'],
  敗:['今日も、うちが勝つ。','前と同じだと思うなよ。うちはもっと強い。'],
  分:['今度こそ、決着をつけよう。','引き分けは、もういらない。']
};
export function aceLine(record,key) {
  const lines=ACE_LINES[record.recent[0]?.result];
  return lines?lines[hashStr(String(key))%lines.length]:'';
}
export const isRival=(state,opp)=>rivalOf(state)?.id===opp;
