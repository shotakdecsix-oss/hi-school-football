import { AB, NAB } from '../engine/abil.js';
import { hash4, hashStr } from '../engine/core/rng.js';
import { ownPlayers, primaryPosition,isActivePlayer } from './players.js';
import { calendar } from './clock.js';
import {THEMES,recommendSession} from './trainingAdvice.js';
export {THEMES} from './trainingAdvice.js';
import { PURPOSE } from './rng.js';

const menu = (name, load, weights, gk = {}) => ({ name, load, weights, gk });
export const MENUS = {
  manager: menu('マネージャーおすすめ',0,{}),
  basic: menu('基礎技術',4,{TRP:100,DRI:70,BAL:40,CON:40},{GKC:100,GKH:70,GKR:50}),
  pass: menu('パス回し',5,{PAS:100,LNG:80,TRP:60,VIS:50,DEC:50},{GKD:100,GKC:50}),
  shoot: menu('シュート',5,{SHT:100,OFF:80,CMP:60,HED:60},{GKR:100,GK1:100}),
  defense: menu('守備組織',6,{TCK:100,MRK:100,POS:100,ANT:80,CON:50},{GKR:100,GK1:80,GKH:60}),
  physical: menu('フィジカル',9,{SPD:80,ACC:100,AGI:80,STR:100,JMP:100,BAL:80,STM:50}),
  running: menu('走り込み',10,{STM:100,WRK:80,AGG:40}),
  setplay: menu('セットプレー',3,{SET:100,CRS:100,HED:70,CMP:50},{GKH:100,GKC:80}),
  tactics: menu('戦術練習',3,{DEC:100,VIS:80,OFF:80,POS:80,ANT:70,LDR:50},{GKD:80,ANT:80,DEC:100}),
  scrimmage: menu('紅白戦',10,Object.fromEntries(Object.keys(AB).filter(k=>AB[k]<27).map(k=>[k,40])),{GKR:100,GKC:100,GK1:100,GKH:100,GKD:100}),
  rest: menu('休養',0,{})
};
export const INTENSITIES = { light: { name:'軽め', gain:.65, load:.65 }, normal:{ name:'通常',gain:1,load:1 }, hard:{ name:'強め',gain:1.15,load:1.8 } };
const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
const defaults = ['basic','pass','rest','defense','tactics','scrimmage','rest']; // 月〜日
const validEntry = e => !!e && Object.hasOwn(MENUS,e.menu) && Object.hasOwn(INTENSITIES,e.intensity) && (e.menu!=='manager'||Object.hasOwn(THEMES,e.theme));
// menu/intensity は午前。午後を pm に持ち、旧版の1日指定は同じ2コマへ移す。
export const sessionPlan=e=>({menu:e.menu,intensity:e.intensity,...(e.menu==='manager'?{theme:e.theme}:{})});
export const dayPlan=e=>({...sessionPlan(e),pm:sessionPlan(e.pm||e)});
const validPlan=e=>validEntry(e)&&(!e.pm||validEntry(e.pm));
export const sessions=e=>[sessionPlan(e),sessionPlan(e.pm||e)];
export function upgradeTrainingPlans(state) {
  const t=state.club.training;
  t.week=t.week.map(dayPlan);
  t.overrides=Object.fromEntries(Object.entries(t.overrides).map(([d,e])=>[d,dayPlan(e)]));
  t.patterns=t.patterns.map(p=>({...p,week:p.week.map(dayPlan)}));
  return state;
}
const zeroes = () => Array(NAB).fill(0);

export function initializeTraining(state) {
  const t = state.club.training;
  if (Array.isArray(t.week)) return state;
  Object.assign(t,{week:defaults.map(menu=>({menu,intensity:'normal'})),overrides:{},patterns:[],
    startedDay:state.clock.day,lastDay:state.clock.day-1,progress:{},baseline:{},weekLog:{}});
  for (const p of ownPlayers(state)) {
    initializePlayerTraining(state,p);
  }
  return upgradeTrainingPlans(state);
}
export function initializePlayerTraining(state,p) {
  const t=state.club.training;
    // 表示0.1刻みの丸め時期を種・人物・能力から分ける。初期能力は変更しない。
    const bank=Array.from({length:NAB},(_,k)=>hash4(state.meta.seed,PURPOSE.growthRound,hashStr(p.id),k)%1000000);
    t.progress[p.id] = { points:zeroes(), bank, weekMinutes:0, matchDay:-1, dayMinutes:0 };
    t.baseline[p.id] = p.play.ab.slice();
}
export function isMatchDay(state,day) {
  return Object.values(state.matches).some(m=>m.day===day && (m.home===state.ownSchool || m.away===state.ownSchool));
}
export function planForDay(state,day) {
  if (isMatchDay(state,day)) return { menu:'match',intensity:'normal',automatic:true };
  return state.club.training.overrides?.[day] || state.club.training.week[(calendar(day).weekday+6)%7];
}
export function menuForDay(state,day) {
  const plan=planForDay(state,day);if(plan.automatic)return plan;
  const parts=sessions(plan).map((e,i)=>e.menu==='manager'?recommendSession(state,day,i,e.theme):e);
  return {...parts[0],pm:parts[1]};
}
export const trainingFatigueFactor=fatigue=>clamp(1-fatigue/110,.1,1);
export const abilityFatigueFactor=fatigue=>1-fatigue/300;
export const sessionLabel = entry => entry.menu === 'match' ? '試合（自動）' : entry.menu==='manager'?`おすすめ・${THEMES[entry.theme]}`:MENUS[entry.menu].name;
export const menuLabel = entry => entry.pm ? `午前 ${sessionLabel(entry)} ／ 午後 ${sessionLabel(entry.pm)}` : sessionLabel(entry);
export function changeWeek(state,week) {
  if (!Array.isArray(week) || week.length!==7 || !week.every(validPlan)) throw new Error('1週間のメニューが不正です');
  const next=structuredClone(state); next.club.training.week=week.map(dayPlan); return next;
}
export function changeDay(state,day,entry) {
  if (!Number.isSafeInteger(day) || day<state.clock.day || day>state.clock.day+365) throw new Error('過去の日の練習は変更できません');
  if (isMatchDay(state,day)) throw new Error('試合日の練習は「試合」で固定です');
  if (entry!==null && !validPlan(entry)) throw new Error('日別メニューが不正です');
  const next=structuredClone(state);
  if (entry===null) delete next.club.training.overrides[day];
  else next.club.training.overrides[day]=dayPlan(entry);
  return next;
}
export function savePattern(state,name) {
  name=name.trim();
  if (!name || name.length>20) throw new Error('パターン名は1〜20文字で入力してください');
  const next=structuredClone(state), t=next.club.training, found=t.patterns.find(p=>p.name===name);
  if (found) found.week=structuredClone(t.week);
  else {
    if (t.patterns.length>=5) throw new Error('保存パターンは5つまでです');
    t.patterns.push({name,week:structuredClone(t.week)});
  }
  return next;
}
export function loadPattern(state,name) {
  const p=state.club.training.patterns.find(p=>p.name===name);
  if (!p) throw new Error('保存パターンがありません');
  return changeWeek(state,p.week);
}
function weightFor(p,entry,k) {
  const m=MENUS[entry.menu], isGK=primaryPosition(p)==='GK', key=Object.keys(AB)[k];
  if (!isGK && k>=AB.GKR) return 0;
  if (isGK && Object.hasOwn(m.gk,key)) return m.gk[key];
  if (isGK && k<AB.SPD && !['PAS','LNG','TRP','DEC','VIS','POS','ANT','CMP','CON','WRK','AGG','LDR'].includes(key)) return 0;
  return m.weights[key] || 0;
}
// 1日分を終えて翌日に進むときに呼ぶ。時刻や乱数の呼出順には依存しない。
export function processTrainingDay(state,day) {
  const t=state.club.training;
  if (!t.week || day<=t.lastDay) return;
  if (day!==t.lastDay+1) throw new Error('練習日の連続性が崩れました');
  const entry=menuForDay(state,day);
  const parts=sessions(entry);
  for(const part of parts)t.weekLog[part.menu]=(t.weekLog[part.menu]||0)+.5;
  for (const p of ownPlayers(state)) {
    const progress=t.progress[p.id], cond=p.play.cond;
    if(!isActivePlayer(p)){cond.fatigue=clamp(cond.fatigue-32,0,100);continue;}
    if (entry.menu==='match') cond.fatigue=clamp(cond.fatigue-(progress.matchDay===day ? 4 : 16),0,100);
    else {
      const quality=trainingFatigueFactor(cond.fatigue), work=.5+p.pers.work/100;
      const timing=p.growth==='early' ? [1.2,1,.8][p.grade-1] : p.growth==='late' ? [.8,1,1.2][p.grade-1] : 1;
      for(let k=0;k<NAB;k++) {
        const cap=Math.max(t.baseline[p.id][k],p.pot), room=clamp((cap-p.play.ab[k])/30,0,1.25);
        const weight=parts.reduce((sum,e)=>sum+weightFor(p,e,k)*INTENSITIES[e.intensity].gain/2,0);
        progress.points[k]+=Math.round(weight*100*quality*work*timing*room);
      }
      const load=parts.reduce((sum,e)=>sum+(e.menu==='rest'?-32:Math.round(MENUS[e.menu].load*INTENSITIES[e.intensity].load*2)-4)/2,0);
      cond.fatigue=clamp(cond.fatigue+load,0,100);
    }
    const target=hash4(state.meta.seed,PURPOSE.form,hashStr(p.id),day)%7-3;
    cond.form=clamp(Math.trunc((cond.form*2+target)/3),-3,3)||0;
  }
  delete t.overrides[day]; t.lastDay=day;
  if ((state.clock.day-t.startedDay)%7===0) growWeek(state);
}
function growWeek(state) {
  const t=state.club.training, changes=[];
  for(const p of ownPlayers(state)) {
    const progress=t.progress[p.id];
    if(!isActivePlayer(p)){progress.points=zeroes();progress.weekMinutes=0;continue;}
    for(let k=0;k<NAB;k++) {
      progress.bank[k]+=progress.points[k]*6; // 1,000,000で保存能力の1（表示0.1）
      const increase=Math.floor(progress.bank[k]/1000000), before=p.play.ab[k];
      const cap=clamp(Math.max(before,t.baseline[p.id][k],p.pot),0,200);
      p.play.ab[k]=Math.min(cap,before+increase);
      progress.bank[k]%=1000000; progress.points[k]=0;
      if (p.play.ab[k]!==before) changes.push([p.id,k,before,p.play.ab[k]]);
    }
    progress.weekMinutes=0;
  }
  let id;
  do { id=`e${(state.meta.nextId.e++).toString(36)}`; } while(state.inbox.some(e=>e.id===id));
  state.inbox.push({id,day:state.clock.day,kind:'growth',params:{changes,menus:{...t.weekLog}},need:false,done:false});
  t.weekLog={};
}
// 保存済み入力を変えず、出場実績・試合による疲労・成長用の経験だけを世界へ加える。
export function recordTrainingMatch(state,result) {
  const t=state.club.training;
  if (!t.week) return;
  const input=result.input, lineup=input.teams[0].players.map(p=>p.id), starts=Array(11).fill(0), played=new Map();
  const et=result.events.some(e=>e[1]===7), end=2*(input.rules.half+(et?input.rules.et:0))*60*20;
  const add=(id,ticks)=>{if(state.persons[id]) played.set(id,(played.get(id)||0)+Math.max(0,ticks));};
  for(const e of result.events) {
    if(e[1]===1 && e[2]===0 && !e[5]) {
      const scorer=e[3]>=0 && e[3]<11 ? state.persons[lineup[e[3]]] : null;
      const assist=e[4]>=0 && e[4]<11 ? state.persons[lineup[e[4]]] : null;
      if(scorer) scorer.play.season.g++;
      if(assist) assist.play.season.a++;
    }
    if(e[1]===10 && e[2]===0 && e[5]===1) {
      const slot=e[3], tick=Math.min(end,e[0]); add(lineup[slot],tick-starts[slot]);
      lineup[slot]=input.teams[0].bench[e[4]].id; starts[slot]=tick;
    }
  }
  lineup.forEach((id,i)=>add(id,end-starts[i]));
  for(const [id,ticks] of played) {
    if(ticks<=0) continue;
    const p=state.persons[id], progress=t.progress[id], minutes=ticks/1200;
    p.play.season.apps++; p.play.season.min+=Math.round(minutes);
    p.play.cond.fatigue=clamp(p.play.cond.fatigue+Math.round(44*minutes/90),0,100);
    if(progress.matchDay!==state.clock.day) {progress.matchDay=state.clock.day;progress.dayMinutes=0;}
    const credit=Math.max(0,Math.min(minutes,90-progress.dayMinutes,180-progress.weekMinutes));
    progress.dayMinutes+=credit; progress.weekMinutes+=credit;
    for(const k of [AB.DEC,AB.ANT,AB.CMP,AB.CON]) progress.points[k]+=Math.round(credit/90*30000);
  }
}
export function conditionFactor(player,k) {
  const {fatigue,form}=player.play.cond;
  const tired=[AB.SPD,AB.ACC,AB.AGI,AB.STM,AB.WRK,AB.DEC,AB.CON,AB.GKR,AB.GKC,AB.GK1,AB.GKH,AB.GKD].includes(k);
  return (tired ? abilityFatigueFactor(fatigue) : 1)*(1+form*.01);
}
export function growthReports(state) {return state.inbox.filter(e=>e.kind==='growth').slice().reverse();}
export function markGrowthRead(state) {
  const next=structuredClone(state);
  for(const e of next.inbox) if(e.kind==='growth') e.done=true;
  return next;
}
export function validateTraining(state) {
  const t=state.club.training, integer=n=>Number.isSafeInteger(n)&&n>=0;
  const valid=e=>validPlan(e)&&(state.meta.schemaVersion<7||validEntry(e.pm))&&(state.meta.schemaVersion>=10||sessions(e).every(p=>p.menu!=='manager'));
  if (!Array.isArray(t.week)||t.week.length!==7||!t.week.every(valid)||!t.overrides||Array.isArray(t.overrides)||
      !Array.isArray(t.patterns)||t.patterns.length>5||t.patterns.some(p=>!p||typeof p.name!=='string'||!p.name.trim()||p.name.length>20||!Array.isArray(p.week)||p.week.length!==7||!p.week.every(valid))||
      !integer(t.startedDay)||t.startedDay>state.clock.day||!Number.isSafeInteger(t.lastDay)||t.lastDay<t.startedDay-1||t.lastDay>=state.clock.day||!t.progress||!t.baseline||!t.weekLog) return false;
  if(new Set(t.patterns.map(p=>p.name)).size!==t.patterns.length || Object.entries(t.weekLog).some(([key,n])=>(key==='manager'||!Object.hasOwn(MENUS,key)&&key!=='match')||!Number.isSafeInteger(n*2)||n<0||n>7)) return false;
  if(Object.entries(t.overrides).some(([day,e])=>!integer(+day)||+day<state.clock.day||!valid(e))) return false;
  for(const p of ownPlayers(state)) {
    const b=t.baseline[p.id], a=t.progress[p.id];
    if(!Array.isArray(b)||b.length!==NAB||b.some(v=>!integer(v)||v>200)||!a||
        ![a.points,a.bank].every(v=>Array.isArray(v)&&v.length===NAB&&v.every(integer))||
        a.bank.some(v=>v>=1000000)||!Number.isFinite(a.weekMinutes)||a.weekMinutes<0||a.weekMinutes>180||!Number.isSafeInteger(a.matchDay)||!Number.isFinite(a.dayMinutes)||a.dayMinutes<0||a.dayMinutes>90||
        !integer(p.pot)||p.pot>200||!['early','normal','late'].includes(p.growth)||!Number.isFinite(p.pers?.work)||p.pers.work<0||p.pers.work>100||
        !p.play.season||['apps','min','g','a'].some(k=>!integer(p.play.season[k]))) return false;
  }
  return true;
}
