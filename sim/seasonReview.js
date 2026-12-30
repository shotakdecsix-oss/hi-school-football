import {copyState} from './cold.js';
import { calendar, dayFromDate } from './clock.js';
import { seasonCompetitions, isOwnMatch } from './competitions.js';
import {isNewTrait,reviewTraitMonth,NEW_TRAIT_MONTHLY_CHANCE,TRAIT_MONTHLY_CHANCE} from './traits.js';
import {ARC} from './arc.js';
import {campChanges} from './campReport.js';

export const SEASON_END = dayFromDate(2027,3,31);
export const seasonEndDay=state=>dayFromDate(calendar(state.clock.day).season+1,3,31);
export function seasonEnded(state) { return seasonCompetitions(state).length>0 && state.clock.day>=seasonEndDay(state); }
export function pendingReports(state) {
  // 合宿の報告は「要対応」にしない。届いた日だけ自動で開き、過去の日の分はニュースから読む（B105）。
  return state.inbox.filter(e=>!e.done&&(e.kind==='camp'?e.day===state.clock.day:
    e.need&&['growth','monthly','retirement','generation','recruiting','trainingSeason'].includes(e.kind)));
}
export function acknowledgeReport(state,id) {
  const next=copyState(state), item=next.inbox.find(e=>e.id===id);
  if (!item || !['growth','monthly','retirement','generation','recruiting','birthday','camp','campOpen','compEnd','cupSeed','alumni','trainingSeason'].includes(item.kind)) throw new Error('報告がありません');
  item.done=true; return next;
}
// 期間は開始日を含み終了日を含まない。試合は実際に確定した結果のみ集計。
// camp: 合宿の飛躍も changes に足す。週報は合宿の報告が別に開くので足さない。
export function periodSummary(state,from,to,officialOnly=false,camp=true) {
  const games=Object.values(state.matches).filter(m=>isOwnMatch(state,m)&&m.res&&m.day>=from&&m.day<to&&(!officialOnly||state.comps[m.comp]?.profile));
  const tally={played:games.length,win:0,draw:0,loss:0,gf:0,ga:0,pkWin:0,pkLoss:0};
  for(const m of games) {
    const k=m.home===state.ownSchool?0:1, goals=[m.res.h,m.res.a], gf=goals[k],ga=goals[1-k];
    tally.gf+=gf;tally.ga+=ga;
    tally[gf>ga?'win':gf<ga?'loss':'draw']++;
    if(m.res.pk) tally[m.res.pk[k]>m.res.pk[1-k]?'pkWin':'pkLoss']++;
  }
  const changes=state.inbox.filter(e=>(e.kind==='growth'||camp&&e.kind==='camp')&&e.day>from&&e.day<=to)
    .flatMap(e=>e.kind==='camp'?campChanges(state,e):e.params.changes);
  const menus={};
  for(const e of state.inbox.filter(e=>e.kind==='growth'&&e.day>from&&e.day<=to))
    for(const [key,n] of Object.entries(e.params.menus)) menus[key]=(menus[key]||0)+n;
  return {from,to,tally,changes,menus};
}
export function processReports(state,beforeDay) {
  const before=calendar(beforeDay), after=calendar(state.clock.day);
  if(before.month!==after.month) {
    const from=dayFromDate(before.year,before.month,1), to=state.clock.day;
    let id; do{id=`e${(state.meta.nextId.e++).toString(36)}`;}while(state.inbox.some(e=>e.id===id));
    const traits=reviewTraitMonth(state,from,to,NEW_TRAIT_MONTHLY_CHANCE,ARC.enabled?ARC.monthlyChance:TRAIT_MONTHLY_CHANCE);
    state.inbox.push({id,day:to,kind:'monthly',params:{...periodSummary(state,from,to),...(traits.length?{traits}:{})},need:true,done:false});
  }
  for(const e of state.inbox) if(e.kind==='growth'&&e.day===state.clock.day) {
    e.need=true;
    const days=Object.values(e.params.menus).reduce((sum,n)=>sum+n,0);
    e.params.summary=periodSummary(state,Math.max(state.club.training.startedDay,e.day-days),e.day,false,false);
    const from=Math.max(0,e.day-7);
    // 月次処理と同日の発現を含める。週報の発行後に同日入部した選手は次の週報で扱う。
    const reported=new Set(state.inbox.filter(r=>r.kind==='growth'&&r.day===from&&r.day<e.day)
      .flatMap(r=>(r.params.traits||[]).map(g=>g.id)));
    const traits=Object.values(state.persons).flatMap(p=>(p.play?.traitProgress?.history||[])
      .filter(g=>isNewTrait(g.trait)&&g.day>=from&&g.day<=e.day&&(g.day!==from||!reported.has(p.id)))
      .map(g=>({id:p.id,...g})));
    if(traits.length)e.params.traits=traits;
  }
}
export function seasonReview(state,year=calendar(state.clock.day).season) {
  const summary=periodSummary(state,dayFromDate(year,4,1),Math.min(state.clock.day+1,dayFromDate(year+1,3,31)+1),true);
  const competitions=seasonCompetitions(state,year).map(c=>({id:c.id,name:c.name,status:c.status,
    rank:c.kind==='league'?c.table.findIndex(r=>r[0]===state.ownSchool)+1:null,
    champion:c.champion===state.ownSchool,
    played:Object.values(state.matches).filter(m=>m.comp===c.id&&isOwnMatch(state,m)&&m.res).length}));
  const growth=Object.entries(state.club.training.baseline).map(([id,ab])=>({id,
    gain:state.persons[id].play.ab.reduce((sum,n,k)=>sum+n-ab[k],0)/10})).sort((a,b)=>b.gain-a.gain);
  return {year,summary,competitions,growth};
}
export function validPeriodSummary(s,persons) {
  const integer=n=>Number.isSafeInteger(n)&&n>=0;
  return !!s&&integer(s.from)&&integer(s.to)&&s.to>=s.from&&!!s.tally&&
    ['played','win','draw','loss','gf','ga','pkWin','pkLoss'].every(k=>integer(s.tally[k]))&&
    s.tally.played===s.tally.win+s.tally.draw+s.tally.loss&&
    s.menus&&typeof s.menus==='object'&&!Array.isArray(s.menus)&&Object.values(s.menus).every(n=>Number.isSafeInteger(n*2)&&n>=0)&&
    Array.isArray(s.changes)&&s.changes.every(c=>Array.isArray(c)&&c.length===4&&persons[c[0]]&&
      integer(c[1])&&c[1]<32&&integer(c[2])&&integer(c[3])&&c[2]<=c[3]&&c[3]<=200);
}
