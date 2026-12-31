import {copyState} from './cold.js';
import { AB, NAB } from '../engine/abil.js';
import { hash4, hashStr } from '../engine/core/rng.js';
import { ownPlayers, primaryPosition,isActivePlayer } from './players.js';
import { calendar } from './clock.js';
import {THEMES,recommendSession} from './trainingAdvice.js';
export {THEMES} from './trainingAdvice.js';
import { PURPOSE } from './rng.js';
import {squadRatings} from './playerPresentation.js';
import {injured,recordInjuries,recordMatchInjuries} from './injuries.js';
import {careRecovery,supportGain} from './managerPerks.js';
import {isCampDay,recordCampDay,CAMP_GAIN,CAMP_LOAD} from './clubActivities.js';
import {moodTrainingFactor,moodMatchFactor,moodAffectsAbility,reviewPlayerMood,fmgrBoostOf,teamMoodBoostOf} from './playerMood.js';
import {focusKeys} from './trainingFocus.js';
import {activeSeasonFocus,seasonFocusKeys,finishSeasonTraining,validSeasonTraining,SEASON_GAIN} from './trainingSeason.js';
import {formFactor,nextForm} from './condition.js';
import {groundGrowth} from './finance.js';
import {equipProfile,equipBonusFor} from './equipment.js';
import {ENV_CAP} from '../data/equipment-upgrades.js';
import {recordTeamGrowth,playerBreakthrough} from './growthTracking.js';
import {ensureDevelopment,abilityCeiling,developmentRate} from './youthAbility.js';
import {slotPositions} from './friendly.js';
import {regGrowFactor} from './regPosition.js';
import {recordTraitTraining,recordTraitMatch} from './traits.js';
import {trainCohesion,matchCohesion,decayCohesion,matchStyleWeights} from './cohesion.js';
import {recordConversionGain,trainConversion,endConversion} from './conversion.js';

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
  camp: menu('合宿',8,{TRP:100,PAS:90,CON:90,DEC:80,STM:100,WRK:80},{GKC:100,GKR:90,GKD:80}),
  rest: menu('休養',0,{})
};
export const INTENSITIES = { light: { name:'軽め', gain:.65, load:.65 }, normal:{ name:'通常',gain:1,load:1 }, hard:{ name:'強め',gain:1.15,load:1.8 } };
const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
export const REST_RECOVERY=32, MATCH_PLAYED_RECOVERY=4, MATCH_UNUSED_RECOVERY=16;
export const matchFatigueIncrease=(minutes,load=1)=>Math.round(44*minutes/90*load);
// 高校の試合の蓄積疲労は「ポジション×スタミナ」で増え方を変える（B183。SHO 2026-12-23）。
// 位置の係数は、試合中の体力の減り（GK ほぼ0・CB は走る位置の4割ほど）を目安に差を縮めた値。11人の平均がほぼ1。
export const POSITION_LOAD={GK:.4,CB:.8,FW:1.05,DM:1.1,CM:1.1,AM:1.15,LW:1.15,RW:1.15,LB:1.15,RB:1.15};
export const STAMINA_REF=7; // この STM（20段階）で係数1。式はエンジンの消耗の速さ（drainK）と同じ形
export const staminaLoad=stm=>(1+.05*STAMINA_REF)/(1+.05*stm);
const defaults = ['basic','pass','rest','defense','tactics','scrimmage','rest']; // 月〜日
const validEntry = e => !!e && Object.hasOwn(MENUS,e.menu) && Object.hasOwn(INTENSITIES,e.intensity) &&
  e.menu!=='camp' &&
  (e.menu!=='manager'||Object.hasOwn(THEMES,e.theme)) &&
  (e.fixedIntensity===undefined||e.menu==='manager'&&Object.hasOwn(INTENSITIES,e.fixedIntensity));
// menu/intensity は午前。午後を pm に持ち、旧版の1日指定は同じ2コマへ移す。
export const sessionPlan=e=>({menu:e.menu,intensity:e.intensity,...(e.menu==='manager'?{
  theme:e.theme,...(e.fixedIntensity===undefined?{}:{fixedIntensity:e.fixedIntensity})
}:{})});
export const dayPlan=e=>({...sessionPlan(e),pm:sessionPlan(e.pm||e)});
const validPlan=e=>validEntry(e)&&(!e.pm||validEntry(e.pm));
export const sessions=e=>[sessionPlan(e),sessionPlan(e.pm||e)];
const validRestThreshold=value=>value===null||Number.isInteger(value)&&value>=0&&value<=100;
export function changeRestThreshold(state,value) {
  if(!validRestThreshold(value))throw new Error('疲労度は0〜100の整数で指定してください');
  const next=copyState(state);
  next.club.training.restThreshold=value;
  return next;
}
export function upgradeTrainingPlans(state) {
  const t=state.club.training;
  t.week=t.week.map(dayPlan);
  t.overrides=Object.fromEntries(Object.entries(t.overrides).map(([d,e])=>[d,dayPlan(e)]));
  t.patterns=t.patterns.map(p=>({...p,week:p.week.map(dayPlan)}));
  return state;
}
const zeroes = () => Array(NAB).fill(0);
export const MANAGER_FOCUS=1.3; // 「おすすめ」の枠では、自分の重点を決めていない選手の短所3つに、重点の加点のこの割合を足す
export const FOCUS_EXTRA=320; // 重点（短所を鍛える・長所を伸ばす・能力の軸）の加点。重点の能力の数で割る（調整: docs/design/gd-balance-2026-11-29.md）

export function initializeTraining(state) {
  const t = state.club.training;
  if (Array.isArray(t.week)) return state;
  Object.assign(t,{week:defaults.map(menu=>({menu,intensity:'normal'})),overrides:{},patterns:[],
    startedDay:state.clock.day,lastDay:state.clock.day-1,progress:{},baseline:{},weekLog:{}});
  t.restThreshold=null;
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
export function isWinterBreak(day) {
  const {month,date}=calendar(day);
  return month===12&&date>=29 || month===1&&date<=3;
}
export function planForDay(state,day) {
  if (isMatchDay(state,day)) return { menu:'match',intensity:'normal',automatic:true };
  if (isWinterBreak(day)) return { menu:'rest',intensity:'normal',automatic:true,winterBreak:true };
  if (isCampDay(state,day)) return { menu:'camp',intensity:'normal',automatic:true,camp:true };
  return state.club.training.overrides?.[day] || state.club.training.week[(calendar(day).weekday+6)%7];
}
export function menuForDay(state,day) {
  const plan=planForDay(state,day);if(plan.automatic)return plan;
  const parts=sessions(plan).map((e,i)=>e.menu==='manager'?recommendSession(state,day,i,e.theme,e.fixedIntensity):e);
  return {...parts[0],pm:parts[1]};
}
export function individualRestPlayers(state,plan,day=state.clock.day) {
  const threshold=state.club.training.restThreshold;
  if(threshold==null||plan.menu==='match'||sessions(plan).every(e=>e.menu==='rest'))return [];
  return ownPlayers(state).filter(p=>isActivePlayer(p)&&!injured(p,day)&&p.play.cond.fatigue>=threshold);
}
export const trainingFatigueFactor=fatigue=>clamp(1-fatigue/220,.1,1);
export const abilityFatigueFactor=fatigue=>1-fatigue/300;
export const sessionLabel = entry => entry.menu === 'match' ? '試合（自動）' : entry.menu==='manager'?`おすすめ・${THEMES[entry.theme]}`:MENUS[entry.menu].name;
export const menuLabel = entry => entry.pm ? `午前 ${sessionLabel(entry)} ／ 午後 ${sessionLabel(entry.pm)}` : sessionLabel(entry);
export function changeWeek(state,week) {
  if (!Array.isArray(week) || week.length!==7 || !week.every(validPlan)) throw new Error('1週間のメニューが不正です');
  const next=copyState(state); next.club.training.week=week.map(dayPlan); return next;
}
// ルーチンの「おすすめの重点・強度」を保存する（club.training.bulk。任意フィールド）。無効な重点・強度は保存しない
export function setBulk(state,bulk) {
  const next=copyState(state);
  if(bulk===null){delete next.club.training.bulk;return next;}
  if(!validBulk(bulk))throw new Error('おすすめの重点・強度が不正です');
  next.club.training.bulk={theme:bulk.theme,intensity:bulk.intensity};return next;
}
export const validBulk=b=>!!b&&typeof b==='object'&&Object.hasOwn(THEMES,b.theme)&&(b.intensity==='auto'||Object.hasOwn(INTENSITIES,b.intensity));
// 表示する重点・強度: 保存した選択（有効なら）→ 週のメニューのおすすめ（午前）→ 既定
export function bulkChoice(state) {
  const t=state.club.training;
  if(validBulk(t.bulk))return t.bulk;
  const e=t.week.flatMap(d=>[d,d.pm]).find(x=>x?.menu==='manager'&&Object.hasOwn(THEMES,x.theme));
  return {theme:e?.theme||'balanced',intensity:e?.fixedIntensity&&Object.hasOwn(INTENSITIES,e.fixedIntensity)?e.fixedIntensity:'auto'};
}
export function changeDay(state,day,entry) {
  if (!Number.isSafeInteger(day) || day<state.clock.day || day>state.clock.day+365) throw new Error('過去の日の練習は変更できません');
  if (isMatchDay(state,day)) throw new Error('試合日の練習は「試合」で固定です');
  if (isWinterBreak(day)) throw new Error('年末年始は部活動の休養日です');
  if (isCampDay(state,day)) throw new Error('合宿の日程です');
  if (entry!==null && !validPlan(entry)) throw new Error('日別メニューが不正です');
  const next=copyState(state);
  if (entry===null) delete next.club.training.overrides[day];
  else next.club.training.overrides[day]=dayPlan(entry);
  return next;
}
export function savePattern(state,name) {
  name=name.trim();
  if (!name || name.length>20) throw new Error('パターン名は1〜20文字で入力してください');
  const next=copyState(state), t=next.club.training, found=t.patterns.find(p=>p.name===name);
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
const abilityKeys=Object.keys(AB),keeperFieldKeys=new Set(['PAS','LNG','TRP','DEC','VIS','POS','ANT','CMP','CON','WRK','AGG','LDR']);
function applicableAbility(keeper,k) {
  return keeper?k>=AB.SPD||keeperFieldKeys.has(abilityKeys[k]):k<AB.GKR;
}
function weightFor(keeper,entry,k) {
  const m=MENUS[entry.menu],key=abilityKeys[k];
  if(keeper&&Object.hasOwn(m.gk,key))return m.gk[key];
  return applicableAbility(keeper,k)?m.weights[key]||0:0;
}
// 1日分を終えて翌日に進むときに呼ぶ。時刻や乱数の呼出順には依存しない。
export function processTrainingDay(state,day) {
  const t=state.club.training;
  if (!t.week || day<=t.lastDay) return;
  if (day!==t.lastDay+1) throw new Error('練習日の連続性が崩れました');
  const entry=menuForDay(state,day);
  if(!state.archive.growth.team?.length)recordTeamGrowth(state,day);
  if(t.ratingSnapshot===undefined||t.ratingModel!==state.meta.schemaVersion){
    t.ratingSnapshot=squadRatings(ownPlayers(state));
    t.ratingModel=state.meta.schemaVersion;
  }
  const parts=sessions(entry),guided=sessions(planForDay(state,day)).map(e=>e.menu==='manager');
  const normalSession=parts.findIndex(e=>e.menu!=='rest'&&e.menu!=='camp');
  const ground=groundGrowth(state);
  const equipmentMultiplier=bonus=>bonus>0?Math.min(ground+bonus,ENV_CAP)/ground:1;
  const equipment=parts.map(({menu})=>{
    const profile=equipProfile(state,menu);
    return {base:equipmentMultiplier(equipBonusFor(profile)),byRole:profile.scoped.length
      ?[false,true].map(keeper=>abilityKeys.map(key=>equipmentMultiplier(equipBonusFor(profile,key,keeper))))
      :null};
  });
  const restIds=new Set(individualRestPlayers(state,entry,day).map(p=>p.id));
  const seasonKeys=new Set(seasonFocusKeys(activeSeasonFocus(state,day)?.focus));
  const participants=[],cohIds=[];
  for(const part of parts)t.weekLog[part.menu]=(t.weekLog[part.menu]||0)+.5;
  for (const p of ownPlayers(state)) {
    const progress=t.progress[p.id], cond=p.play.cond;
    if(isActivePlayer(p))ensureDevelopment(state,p);
    if(!isActivePlayer(p)){endConversion(state,p);cond.fatigue=clamp(cond.fatigue-REST_RECOVERY,0,100);continue;}
    if (entry.menu==='match') cond.fatigue=clamp(cond.fatigue-(progress.matchDay===day ? MATCH_PLAYED_RECOVERY : MATCH_UNUSED_RECOVERY+careRecovery(state)),0,100);
    else if(restIds.has(p.id)||injured(p,day))cond.fatigue=clamp(cond.fatigue-REST_RECOVERY-careRecovery(state),0,100);
    else {
      const conversionSession=normalSession>=0&&trainConversion(state,p,day)?normalSession:-1;
      recordTraitTraining(p,parts,day);
      cohIds.push(p.id);
      const quality=trainingFatigueFactor(cond.fatigue)*moodTrainingFactor(p,day,teamMoodBoostOf(state)), work=.5+p.pers.work/100;
      const focus=focusKeys(p.play.focus,p).map(key=>AB[key]),guide=focus.length||!guided.some(Boolean)?[]:focusKeys('weakness',p).map(key=>AB[key]);
      const keeper=primaryPosition(p)==='GK',instruction=cond.instruction?.until>day?cond.instruction.ability:-1;
      const equipped=equipment.map(part=>part.byRole?.[Number(keeper)]??part.base);
      for(let k=0;k<NAB;k++) {
        const cap=Math.max(t.baseline[p.id][k],abilityCeiling(p,k)),room=clamp((cap-p.play.ab[k])/(p.play.development?45:30),0,1.25);
        const timing=developmentRate(p,k);
        const weight=parts.reduce((sum,e,pi)=>{
          const extra=e.menu==='rest'||e.menu==='camp'?0:focus.includes(k)?FOCUS_EXTRA/focus.length:guided[pi]&&guide.includes(k)?MANAGER_FOCUS*FOCUS_EXTRA/guide.length:0;
          const training=e.menu!=='rest';
          const foundation=training&&applicableAbility(keeper,k)?42:0;
          const individual=training&&k===instruction?65:0;
          const specific=weightFor(keeper,e,k)*1.12;
          const multiplier=equipped[pi];
          const normalShare=pi===conversionSession ? .75 : 1;
          return sum+(specific+foundation+extra+individual)*INTENSITIES[e.intensity].gain/2*(typeof multiplier==='number'?multiplier:multiplier[k])*normalShare;
        },0);
        progress.points[k]+=Math.round(weight*100*quality*work*timing*room*(p.play.development?1.65:1)*ground*(entry.camp?CAMP_GAIN:1)*supportGain(state)*(seasonKeys.has(k)?SEASON_GAIN:1));
      }
      const load=parts.reduce((sum,e)=>sum+(e.menu==='rest'?-REST_RECOVERY:Math.round(MENUS[e.menu].load*INTENSITIES[e.intensity].load*2)-4)/2,0);
      cond.fatigue=clamp(cond.fatigue+(entry.camp?Math.round(load*CAMP_LOAD):load),0,100);
      const effort=parts.reduce((sum,e)=>sum+(e.menu==='rest'?0:INTENSITIES[e.intensity].load/2),0);
      if(effort>0)participants.push([p.id,effort]);
    }
    const target=hash4(state.meta.seed,PURPOSE.form,hashStr(p.id),day)%7-3;
    cond.form=nextForm(cond.form,target);
  }
  recordCampDay(state,day,entry.camp?participants.map(([id])=>id):[]);
  recordInjuries(state,day,participants);
  trainCohesion(state,parts,cohIds); // 戦術浸透・連携の育成
  if(day%7===0)decayCohesion(state);
  delete t.overrides[day]; t.lastDay=day;
  const loggedDays=Object.values(t.weekLog).reduce((sum,n)=>sum+n,0);
  // 旧セーブは途中の7日集計を一度締め、以降は月曜日に締める。
  if (calendar(state.clock.day).weekday===1 || loggedDays>=7) growWeek(state);
  finishSeasonTraining(state,day);
}
function growWeek(state) {
  const t=state.club.training, changes=[],breakthroughs=[];
  const day=state.clock.day;
  const from=day-Object.values(t.weekLog).reduce((a,b)=>a+b,0);
  const games=Object.values(state.matches).filter(m=>m.own&&m.res&&m.day>=from&&m.day<day&&
    (m.home===state.ownSchool||m.away===state.ownSchool));
  const absences=games.length?state.inbox.filter(e=>e.kind==='injury'&&e.params.until>from&&e.day<day):[];
  for(const p of ownPlayers(state)) {
    const progress=t.progress[p.id];
    if(!isActivePlayer(p)){progress.points=zeroes();progress.weekMinutes=0;continue;}
    ensureDevelopment(state,p);
    const breakthrough=playerBreakthrough(state,p,progress,day);
    if(breakthrough)breakthroughs.push({id:p.id,trigger:breakthrough.trigger});
    for(let k=0;k<NAB;k++) {
      progress.bank[k]+=Math.round(progress.points[k]*GROW_K); // 1,000,000で保存能力の1（表示0.1）
      const increase=Math.floor(progress.bank[k]/1000000), before=p.play.ab[k];
      const cap=clamp(Math.max(before,t.baseline[p.id][k],abilityCeiling(p,k)),0,200);
      p.play.ab[k]=Math.min(cap,before+increase+(breakthrough?.gains.get(k)??0));
      progress.bank[k]%=1000000; progress.points[k]=0;
      if (p.play.ab[k]!==before) changes.push([p.id,k,before,p.play.ab[k]]);
    }
    {
      const teamPlayed=games.length>0&&(progress.weekMinutes>0||games.some(m=>
        p.grade<=(state.comps[m.comp]?.plan?.maxGrade??3)&&
        !absences.some(e=>e.params.id===p.id&&m.day>=e.day&&m.day<e.params.until)));
      reviewPlayerMood(p,day,{teamPlayed,minutes:progress.weekMinutes});
    }
    progress.weekMinutes=0;
  }
  let id;
  do { id=`e${(state.meta.nextId.e++).toString(36)}`; } while(state.inbox.some(e=>e.id===id));
  const previous=t.ratingSnapshot, current=previous?squadRatings(ownPlayers(state)):null;
  const ratings=current?Object.entries(current).flatMap(([pid,after])=>{
    const before=previous[pid];
    return before&&after.stars!==null&&(after.rank!==before.rank||after.stars!==before.stars)
      ?[{id:pid,from:[before.stars,before.rank],to:[after.stars,after.rank]}]:[];
  }):[];
  if(current)t.ratingSnapshot=current;
  const positionChanges=t.positionChanges;
  const reportedIds=new Set([...changes.map(([pid])=>pid),...ratings.map(r=>r.id),...breakthroughs.map(b=>b.id),...(positionChanges??[]).map(c=>c.id)]);
  const playerSnapshots=Object.fromEntries([...reportedIds].map(pid=>{
    const p=state.persons[pid];
    return [pid,{grade:p.grade,form:p.play.cond.form}];
  }));
  state.inbox.push({id,day,kind:'growth',params:{
    changes,menus:{...t.weekLog},playerSnapshots,
    ...(ratings.length?{ratings}:{}),...(breakthroughs.length?{breakthroughs}:{}),...(positionChanges?.length?{positionChanges}:{})
  },need:false,done:false});
  delete t.positionChanges;
  recordTeamGrowth(state,day);
  t.weekLog={};
}
// 保存済み入力を変えず、出場実績・試合による疲労・成長用の経験だけを世界へ加える。
export const emptyMatchStats=()=>({apps:0,min:0,g:0,a:0});
export function matchPlayerStats(input,events,onAppearance) {
  const lineup=input.teams[0].players.map(p=>p.id), starts=Array(11).fill(0), played=new Map();
  const end=matchEndTick(input,events);
  const row=id=>{if(!played.has(id))played.set(id,{...emptyMatchStats(),ticks:0});return played.get(id);};
  const add=(id,ticks,slot)=>{if(id){row(id).ticks+=Math.max(0,ticks);if(ticks>0)onAppearance?.(id,slot,ticks);}};
  for(const e of events) {
    if(e[1]===1 && e[2]===0 && !e[5]) {
      const scorer=lineup[e[3]], assist=lineup[e[4]];
      if(scorer) row(scorer).g++;
      if(assist) row(assist).a++;
    }
    if(e[1]===10 && e[2]===0 && e[5]===1) {
      const slot=e[3], tick=Math.min(end,e[0]); add(lineup[slot],tick-starts[slot],slot);
      lineup[slot]=input.teams[0].bench[e[4]].id; starts[slot]=tick;
    }
    if(e[1]===18 && e[2]===0 && e[5]===1) { // 入れ替え（E2）: 出場時間は選手について行く。持ち場ごとの位置経験のため、2枠とも区切って入れ替える
      const a=e[3], b=e[4], tick=Math.min(end,e[0]);
      add(lineup[a],tick-starts[a],a); add(lineup[b],tick-starts[b],b);
      [lineup[a],lineup[b]]=[lineup[b],lineup[a]]; starts[a]=tick; starts[b]=tick;
    }
    // 退場後を出場扱いにせず、疲労・位置経験・特性の学習分を実際の出場時刻で止める。
    if(e[1]===14 && e[2]===0 && e[4]>=2) {
      const slot=e[3],tick=Math.min(end,e[0]);add(lineup[slot],tick-starts[slot],slot);
      lineup[slot]=null;starts[slot]=tick;
    }
    if(e[1]===17&&e[2]===0&&e[5]>0){
      const slot=e[3],tick=Math.min(end,e[0]);add(lineup[slot],tick-starts[slot],slot);
      lineup[slot]=null;starts[slot]=tick;
    }
  }
  lineup.forEach((id,i)=>add(id,end-starts[i],i));
  for(const stats of played.values()) {
    stats.apps=Number(stats.ticks>0); stats.min=Math.round(stats.ticks/1200);
  }
  return played;
}
export const GROW_K=6; // 練習の点を能力に換える係数（据え置き 6。2026-12-19 SHO: 進行中セーブの伸びは変えない）
export const POSITION_TICKS_PER_LEVEL=180*1200;
function addPositionExperience(state,player,pos,ticks) {
  if(!player||player.play.pos[pos]>=20)return;
  const play=player.play;
  play.mainPosition??=primaryPosition(player);
  const experience=play.positionExperience??={};
  const total=(experience[pos]||0)+Math.round(ticks*regGrowFactor(player,pos,state.clock.day)),before=play.pos[pos];
  play.pos[pos]=Math.min(20,before+Math.floor(total/POSITION_TICKS_PER_LEVEL));
  if(play.pos[pos]===20)delete experience[pos];
  else experience[pos]=total%POSITION_TICKS_PER_LEVEL;
  recordConversionGain(state,player,pos,before,'match',state.clock.day);
}
// 試合の最後の tick（終了の記録。無ければ規定の時間）
export const matchEndTick=(input,events)=>{const et=events.some(e=>e[1]===7);return events.find(e=>e[1]===8||e[1]===5)?.[0]??2*(input.rules.half+(et?input.rules.et:0))*60*20;};
export function recordTrainingMatch(state,result,matchId=result.input.seed) {
  const t=state.club.training;
  if(!t.week) return;
  const positions=slotPositions(result.input.teams[0].formation,result.input.teams[0].shape);
  const loadTicks=new Map(); // 出場した持ち場の係数×時間
  const appearances=matchPlayerStats(result.input,result.events,(id,slot,ticks)=>{
    loadTicks.set(id,(loadTicks.get(id)??0)+(POSITION_LOAD[positions[slot]]??1)*ticks);
    addPositionExperience(state,state.persons[id],positions[slot],ticks);
  });
  for(const [id,stats] of appearances) {
    const p=state.persons[id], progress=t.progress[id], minutes=stats.ticks/1200;
    if(!p)continue;
    for(const key of Object.keys(emptyMatchStats()))p.play.season[key]+=stats[key];
    if(!stats.apps)continue;
    recordTraitMatch(p,matchId,stats.ticks,state.clock.day);
    const load=loadTicks.get(id)/stats.ticks*staminaLoad(p.play.ab[AB.STM]/10);
    p.play.cond.fatigue=clamp(p.play.cond.fatigue+matchFatigueIncrease(minutes,load),0,100);
    if(progress.matchDay!==state.clock.day) {progress.matchDay=state.clock.day;progress.dayMinutes=0;}
    const credit=Math.max(0,Math.min(minutes,90-progress.dayMinutes,180-progress.weekMinutes));
    progress.dayMinutes+=credit; progress.weekMinutes+=credit;
    for(const k of [AB.DEC,AB.ANT,AB.CMP,AB.CON]) progress.points[k]+=Math.round(credit/90*30000);
  }
  matchCohesion(state,appearances,matchStyleWeights(result.input,matchEndTick(result.input,result.events))); // 戦術浸透（使った時間でスタイルに配る）・連携
  if(result.input.rules.injury)recordMatchInjuries(state,result,matchId);
  else recordInjuries(state,state.clock.day,[...appearances].map(([id,stats])=>[id,Math.min(1.34,stats.ticks/108000)]),true);
}
export function conditionFactor(player,k,boost=0) {
  const {fatigue,form}=player.play.cond;
  const tired=[AB.SPD,AB.ACC,AB.AGI,AB.STM,AB.WRK,AB.DEC,AB.CON,AB.GKR,AB.GKC,AB.GK1,AB.GKH,AB.GKD].includes(k);
  return (tired ? abilityFatigueFactor(fatigue) : 1)*formFactor(form)*(moodAffectsAbility(k)?moodMatchFactor(player,boost):1);
}
export function growthReports(state) {return state.inbox.filter(e=>e.kind==='growth').slice().reverse();}
export function markGrowthRead(state) {
  const next=copyState(state);
  for(const e of next.inbox) if(e.kind==='growth') e.done=true;
  return next;
}
export function validateTraining(state) {
  const t=state.club.training, integer=n=>Number.isSafeInteger(n)&&n>=0;
  if(!validSeasonTraining(state))return false;
  const valid=e=>validPlan(e)&&validEntry(e.pm);
  if(!validRestThreshold(t.restThreshold))return false;
  if(t.bulk!==undefined&&!validBulk(t.bulk))return false;
  if(t.camp!==undefined&&(!t.camp||!Number.isInteger(t.camp.start)||t.camp.start<0||t.camp.start>state.clock.day||
    !t.camp.attendance||Array.isArray(t.camp.attendance)||typeof t.camp.attendance!=='object'||
    Object.entries(t.camp.attendance).some(([id,n])=>!state.persons[id]||!Number.isInteger(n)||n<1||n>3)))return false;
  if(t.ratingSnapshot!==undefined&&(!t.ratingSnapshot||Array.isArray(t.ratingSnapshot)||typeof t.ratingSnapshot!=='object'||
    Object.entries(t.ratingSnapshot).some(([id,r])=>!state.persons[id]||!r||!Number.isFinite(r.score)||r.score<0||r.score>200||
      typeof r.rank!=='string'||!(/^[SABCDEFG]$/).test(r.rank)||
      r.stars!==null&&(!Number.isInteger(r.stars)||r.stars<1||r.stars>5))))return false;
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
