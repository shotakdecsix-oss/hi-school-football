// ライバル校（設計6）。公式戦の対戦記録から導出する（新しい保存項目は作らない）。
// 直近2年度に公式戦で2回以上当たった相手のうち、点数が最大の1校。決定性: 同点は直近の対戦が新しい方・校ID順。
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
// 過去の対戦の短い要約: 「公式戦 3回 · 1勝1分1敗 · 直近 2-2（PK 3-4）」
export function rivalSummary(state,opp) {
  const list=meetings(state)[opp]||[];if(!list.length)return '';
  let w=0,d=0,l=0;
  for(const m of list){const x=diff(state,m);if(x>0)w++;else if(x<0)l++;else{const win=winnerOf(m);if(win===state.ownSchool)w++;else if(win)l++;else d++;}}
  const m=list[list.length-1],gf=m.home===state.ownSchool?m.res.h:m.res.a,ga=m.home===state.ownSchool?m.res.a:m.res.h;
  return `公式戦${list.length}回 · ${w}勝${d?`${d}分`:''}${l}敗 · 直近 ${gf}-${ga}${m.res.pk?`（PK ${m.home===state.ownSchool?m.res.pk[0]:m.res.pk[1]}-${m.home===state.ownSchool?m.res.pk[1]:m.res.pk[0]}）`:m.res.et?'（延長）':''}`;
}
export const isRival=(state,opp)=>rivalOf(state)?.id===opp;
