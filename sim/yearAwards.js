// 今年の表彰（年度末の振り返り。SHO 2026-12-26）。記録から毎回計算し、保存は足さない。
import {isOwnMatch,winnerOf} from './competitions.js';
import {ownPlayers,roleScore} from './players.js';
import {scorerOf} from './honors.js';

const BIG={national:4,interhighNational:4,championship:3,interhigh:3,rookie:2,winterKanto:2};
// 一番伸びた3人。今の年度は総合力の 年度はじめ→今（1〜20）。記録した年度は順位だけ（値は残していない）。
export function topGrowth(state,review,live) {
  if(!live)return review.growth.filter(p=>p.gain>0&&state.persons[p.id]).slice(0,3).map(p=>({id:p.id}));
  const base=state.club.training.baseline;
  return ownPlayers(state).filter(p=>base[p.id]).map(p=>({id:p.id,from:roleScore({...p,play:{...p.play,ab:base[p.id]}})/10,to:roleScore(p)/10}))
    .filter(r=>r.to>r.from).sort((a,b)=>(b.to-b.from)-(a.to-a.from)).slice(0,3);
}
// 今年の1試合: 勝った公式戦のうち、大きい大会・先の回戦・点差の順
export function bestMatch(state,year) {
  const score=m=>(BIG[state.comps[m.comp].code]??1)*1000+(m.round||0)*10+Math.min(9,Math.abs(m.res.h-m.res.a));
  return Object.values(state.matches).filter(m=>m.res&&isOwnMatch(state,m)&&state.comps[m.comp]?.profile&&state.comps[m.comp].season===year&&winnerOf(m)===state.ownSchool)
    .sort((a,b)=>score(b)-score(a)||b.day-a.day)[0]??null;
}
export const yearAwards=(state,review,live)=>({growth:topGrowth(state,review,live),scorer:scorerOf(state,review.year),best:bestMatch(state,review.year),
  tally:review.summary.tally,prev:state.archive.records[`season:${review.year-1}`]?.summary.tally??null});
