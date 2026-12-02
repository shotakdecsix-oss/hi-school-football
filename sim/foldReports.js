// 年度更新で、古い報告（週報・月報）を年の集計に畳む。保存が毎年ふくらむ最大の原因。
// 畳むのは「去年度より前」の確認済みの分だけ。1年分は残す（年間の成長 annualGrowth が読む）。
import {calendar,dayFromDate} from './clock.js';

// 同じ選手・同じ能力の増減を、最初の値→最後の値の1行にまとめる。
export function foldChanges(changes) {
  const net=new Map();
  for(const [id,k,before,after] of changes){
    const key=`${id}:${k}`, cur=net.get(key);
    if(!cur)net.set(key,[id,k,before,after]);
    else{cur[2]=Math.min(cur[2],before);cur[3]=Math.max(after,cur[2]);}
  }
  return [...net.values()];
}
const add=(into,from)=>{for(const [k,n] of Object.entries(from))into[k]=(into[k]||0)+n;};

export function foldOldReports(next,year) {
  const limit=dayFromDate(year,4,1), old=next.inbox.filter(e=>(e.kind==='growth'||e.kind==='monthly')&&(e.done||!e.need));
  const fold=old.filter(e=>e.day<=limit);
  if(!fold.length)return 0;
  const byYear={};
  for(const e of fold){
    const y=calendar(e.day).season, r=byYear[y]??={year:y,growth:{n:0,menus:{},changes:[]},monthly:{n:0,tally:{}}};
    if(e.kind==='growth'){r.growth.n++;add(r.growth.menus,e.params.menus||{});r.growth.changes.push(...e.params.changes);}
    else{r.monthly.n++;add(r.monthly.tally,e.params.tally||{});}
  }
  for(const [y,r] of Object.entries(byYear)){
    r.growth.changes=foldChanges(r.growth.changes);
    const key=`reports:${y}`, prev=next.archive.records[key];
    if(prev){r.growth.n+=prev.growth.n;add(r.growth.menus,prev.growth.menus);r.growth.changes=foldChanges([...prev.growth.changes,...r.growth.changes]);r.monthly.n+=prev.monthly.n;add(r.monthly.tally,prev.monthly.tally);}
    next.archive.records[key]=r;
  }
  const gone=new Set(fold.map(e=>e.id));
  next.inbox=next.inbox.filter(e=>!gone.has(e.id));
  return gone.size;
}
