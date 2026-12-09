// B81: 実績の棚・世代の名前・歴代。年度の記録（archive.seasons / archive.records）・自校の試合の記録・卒業生から毎回計算する。
// 保存項目は足さない（版23のまま）。達成日は残さず、「達成した年度」だけを記録から導く。読むだけで状態は変えない。
import {seasonCompetitions,isOwnMatch} from './competitions.js';
import {ownMatchPlayers,reachedRound} from './yearGoals.js';

const PREF_CUPS=['interhigh','championship'];          // 県予選（総体・選手権）
const NATIONAL_CUPS=['national','interhighNational'];  // 全国大会（選手権・総体）
const seasons=state=>[...(state.archive?.seasons||[])].sort((a,b)=>a.year-b.year);
const ownIn=(state,c)=>Array.isArray(c?.teams)&&c.teams.includes(state.ownSchool);
// その年度の自校が出た大会（大会の記録が残っているものだけ）
const entered=(state,year)=>seasonCompetitions(state,year).filter(c=>ownIn(state,c));
const won=(state,c)=>c.champion===state.ownSchool;

// ---------- 年度の顔ぶれ ----------
// 得点王: その年度の公式戦（自校）の記録から集計。記録のない試合は数えない。同点は id の小さい方
export function scorerOf(state,year){
  const total=new Map();
  for(const m of Object.values(state.matches)){
    if(!m.res||!isOwnMatch(state,m))continue;
    const c=state.comps[m.comp];if(!c?.profile||c.season!==year)continue;
    for(const [id,s] of ownMatchPlayers(state,m))if(s.g>0)total.set(id,(total.get(id)||0)+s.g);
  }
  const top=[...total].sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1))[0];
  return top?{id:top[0],g:top[1]}:null;
}
// 年度の主将・10番・得点王と、「いちばんの選手」。いちばん = 得点王（いなければ主将、さらにいなければ10番）
export function yearHonors(state,year){
  const rec=seasons(state).find(s=>s.year===year);if(!rec)return null;
  const alive=id=>id&&state.persons[id]?id:null;
  const captain=alive(rec.captain),no10=alive(state.archive.numbers?.[year]?.[10]),sc=scorerOf(state,year),scorer=sc&&alive(sc.id)?sc:null;
  const star=scorer?.id??captain??no10??null;
  return {year,captain,no10,scorer,star};
}
// 「○○世代」（姓）。いちばんの選手がいなければ null
export const generationName=(state,h)=>h?.star&&state.persons[h.star]?`${state.persons[h.star].name[0]}世代`:null;
// 歴代（新しい年度が先頭）
export function generations(state){
  return seasons(state).map(s=>yearHonors(state,s.year)).filter(Boolean).reverse().map(h=>({...h,name:generationName(state,h)}));
}

// ---------- 実績の棚 ----------
// 各項目: {id,icon,label,years,persons}。years = 達成した年度（昇順・重複なし）。persons = その実績に直接かかわる人（プロ・代表）
// 計算できないもの（教え子の監督就任・代表の通算など）は作らない。
export function achievements(state){
  const yrs=seasons(state).map(s=>s.year),has={up:[],prefTitle:[],nat:[],natTitle:[],triple:[]};
  for(const y of yrs){
    if(state.archive.records?.[`league:${y}`]?.move==='up')has.up.push(y);
    const cs=entered(state,y),rows=state.archive.records?.[`season:${y}`]?.competitions||[];
    const prefWon=cs.filter(c=>PREF_CUPS.includes(c.code)&&won(state,c)),nat=cs.filter(c=>NATIONAL_CUPS.includes(c.code));
    if(prefWon.length)has.prefTitle.push(y);
    if(nat.length)has.nat.push(y);
    if(nat.some(c=>won(state,c)))has.natTitle.push(y);
    // 県三冠: 同じ年度に 県リーグ1位・総体県予選優勝・選手権県予選優勝
    const leagueFirst=cs.some(c=>c.kind==='league'&&rows.find(r=>r.id===c.id)?.rank===1);
    if(leagueFirst&&PREF_CUPS.every(code=>prefWon.some(c=>c.code===code)))has.triple.push(y);
  }
  const alumni=Object.entries(state.archive.alumni||{}).sort((a,b)=>a[1].grad.year-b[1].grad.year||(a[0]<b[0]?-1:1));
  const pro=alumni.filter(([,a])=>a.grad.role==='professionalFootball'||a.pro),nt=alumni.filter(([,a])=>a.cur?.nt||(a.log||[]).some(l=>l[2]));
  const uniq=a=>[...new Set(a)];
  return [
    {id:'up',icon:'stairs',label:'県リーグ昇格',years:has.up,persons:[]},
    {id:'prefTitle',icon:'cups',label:'県大会優勝',years:has.prefTitle,persons:[]},
    {id:'triple',icon:'crown',label:'県三冠',years:has.triple,persons:[]},
    {id:'nat',icon:'flag',label:'全国出場',years:has.nat,persons:[]},
    {id:'natTitle',icon:'cups',label:'全国制覇',years:has.natTitle,persons:[],gold:true},
    {id:'pro',icon:'star',label:'プロ輩出',years:uniq(pro.map(([,a])=>a.grad.year)),persons:pro.filter(([id])=>state.persons[id]).map(([id])=>id)},
    {id:'nt',icon:'medal',label:'代表輩出',years:uniq(nt.map(([,a])=>a.grad.year)),persons:nt.filter(([id])=>state.persons[id]).map(([id])=>id)},
  ].map(a=>({...a,done:a.years.length>0}));
}

// ---------- 長い階段（段の定義は SHO の決定待ち。reachedRound の使い方は judgeTarget の 'reach' と同じ） ----------
// ベストN（N=8,4）に届いたか: 出場した最後の回戦が R-log2(N)+1 以上
export const reachedBest=(state,c,n)=>{
  const R=c?.plan?.days?.length;if(!R)return false;
  const need=R-Math.log2(n)+1;return reachedRound(state,c)>=need;
};
