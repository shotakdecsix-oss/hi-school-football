import {copyState} from './cold.js';
import {calendar} from './clock.js';
import {addPlayers,primaryPosition,ownPlayers,isActivePlayer,roleScore,roleAbilityKeys,roleAbilityAverage,nextShirtNumber} from './players.js';
import {NAME_MATERIALS} from './materials.js';
import {intakeOf,standingOf,lowStartOn,poolShiftOf} from './standing.js';
import {ENTRY_DROP} from './startConditions.js';
import {legacyOf} from './legacy.js';
import {highSchoolRank} from './playerPresentation.js';
import {addGenerationNotice} from './generation.js';
import {abilityValues} from './playerPresentation.js';
import {randomInt,PURPOSE} from './rng.js';
import {generateYouthAbility} from './youthAbility.js';
import {startTraitLearning,recordTraitAdmission} from './traits.js';
import {JUNIOR_SCHOOL_NAMES} from '../data/junior-school-names.js';
import {prefData,prefCode} from './prefs.js';

export const INTAKE_ROLES=['GK','CB','CB','LB','RB','DM','CM','CM','AM','LW','RW','FW'];
// 視察・声かけは10月1日〜1月31日（2月以降は締切。入部の決定は3月31日の年度更新で、結果は日付と既存の状態から先に分かる）
export const recruitingOpen=state=>{const m=calendar(state.clock.day).month;return m>=10||m<=1;};
// 旧セーブ（神奈川）に残る仮の名前を表示だけ新しい名前にする（保存は変えない）
export function jhsDisplayName(name) {
  const label = String(name || '');
  const legacy = /^(?:県内中学(\d+)|県内・試験中学(\d+)（仮）)$/.exec(label);
  return legacy ? JUNIOR_SCHOOL_NAMES[Number(legacy[1] ?? legacy[2]) - 1] ?? label : label;
}
export function initializeRecruiting(state){
  state.recruit.year??=calendar(state.clock.day).season;
  if(!Number.isSafeInteger(state.club.actions.day))state.club.actions={day:state.clock.day,slots:[]};
  return state;
}
// 当面の試験候補は、一般入部と同じ1学年12人分。県内全中学生を表すものではない。
export function ensureCandidates(state){
  initializeRecruiting(state);
  const year=calendar(state.clock.day).season;
  // 大会のない旧練習試合版でも暦は進む。過去候補を翌学年の候補として流用しない。
  if(state.recruit.year!==year)state.recruit={pool:[],obs:{},offers:{},pipes:{...state.recruit.pipes},year};
  if(!recruitingOpen(state)||state.recruit.pool.length)return state;
  addCandidates(state,year,INTAKE_ROLES);
  addGenerationNotice(state,'recruiting',{year});
  return state;
}
// 視察で見つけた追加の候補（最初の12人のあと）は、能力をこれだけ下げる。毎日探して24人から選ぶ分の上乗せを抑える（2026-12-19）
export const DISCOVER_DROP=16;
function candidateShift(state,intake,id,role,extraDrop) {
  let shift=poolShiftOf(state,intake,id)+extraDrop;
  if(!lowStartOn(state)||intake.shift<=ENTRY_DROP)return shift;
  // 一芸が突出した例でも、弱小校の候補が A・S にならないようにする。
  while(true){
    const y=generateYouthAbility(state.meta.seed,id,role,1,roleAbilityKeys(role),intake.thr,shift,true);
    if(!['A','S'].includes(highSchoolRank(roleAbilityAverage(y.ab,role))))return shift;
    shift+=4;
  }
}
function addCandidates(state,year,roles,extraDrop=0) {
  const offset=state.recruit.pool.length;
  const intake=intakeOf(state,'pool'),ids=addPlayers(state,NAME_MATERIALS,state.ownSchool,roles.map(()=>1),year+1,roles,0,intake.thr,(id,role)=>candidateShift(state,intake,id,role,extraDrop));
  ids.forEach((id,i)=>{
    const number=offset+i+1,p=state.persons[id],jhs=`j${year}-${number}`;
    state.jhs[jhs]={name:prefData(state).juniorSchoolNames[number - 1],area:prefCode(state)};
    p.status='prospect';p.school=null;p.grade=null;p.play.obs=0;
    p.life.now={kind:'jhs',org:jhs,role:'player'};
    state.recruit.obs[id]=0;
  });
  state.recruit.pool.push(...ids);
  return ids;
}
export function openRecruiting(state){return ensureCandidates(copyState(state));}
export function actionUsed(state){return state.club.actions.day===state.clock.day&&state.club.actions.slots.length>0;}
function checkRecruitAction(state){
  if(!recruitingOpen(state))throw new Error('視察・声かけは10月から翌年1月末までです');
  if(state.inbox.some(e=>e.need&&!e.done))throw new Error('先に届いた報告を確認してください');
  if(actionUsed(state))throw new Error('今日の行動は使用済みです。翌日また行動できます');
}
export function recruitmentAction(state,id,kind){
  checkRecruitAction(state);
  if(!state.recruit.pool.includes(id)||state.recruit.hidden?.includes(id)||!['scout','invite'].includes(kind))throw new Error('候補と行動を選んでください');
  if(kind==='invite'&&state.recruit.obs[id]===0)throw new Error('声をかける前に、一度視察してください');
  if(kind==='invite'&&state.recruit.offers[id])throw new Error('この選手には既に声をかけています');
  if(kind==='invite'&&Object.keys(state.recruit.offers).length>=12)throw new Error('今季の声かけは12人までです');
  if(kind==='scout'&&state.recruit.obs[id]>=100)throw new Error('この候補の視察は十分にできています');
  const next=copyState(state);
  if(kind==='scout')next.recruit.obs[id]=Math.min(100,next.recruit.obs[id]+25);
  else next.recruit.offers[id]='invited';
  next.club.actions={day:next.clock.day,slots:[{kind,target:id}]};
  return next;
}
export const RECRUIT_LIMIT=24;
export function discoverRecruit(state){
  checkRecruitAction(state);
  if(state.recruit.pool.length>=RECRUIT_LIMIT)throw new Error('今季の候補は上限に達しています');
  const next=ensureCandidates(copyState(state)),day=next.clock.day;
  const year=next.recruit.year,seed=next.meta.seed;
  const found=randomInt(seed,PURPOSE.discoverRecruit,next.ownSchool,day,0,99)<35;
  const roles=[INTAKE_ROLES[randomInt(seed,PURPOSE.discoverRecruit,next.ownSchool,day+4000000,0,INTAKE_ROLES.length-1)]];
  const id=found?addCandidates(next,year,roles,DISCOVER_DROP)[0]:null;
  next.club.actions={day,slots:[{kind:'discover',target:id}]};
  next.recruit.lastSearch={day,id};
  return next;
}
export function setRecruitHidden(state,id,hidden){
  if(!state.recruit.pool.includes(id))throw new Error('候補を選んでください');
  const next=copyState(state),ids=new Set(next.recruit.hidden);
  if(hidden)ids.add(id);else ids.delete(id);
  next.recruit.hidden=[...ids];
  return next;
}
export function recruitRecommendation(state,id){
  const observation=state.recruit.obs[id]||0;
  if(!observation)return {label:'視察してから判断',reason:'まだプレーを確認していません。'};
  const p=state.persons[id],position=primaryPosition(p);
  const peers=ownPlayers(state).filter(q=>isActivePlayer(q)&&q.grade<=2&&primaryPosition(q)===position);
  const target=peers.length?peers.reduce((sum,q)=>sum+roleScore(q),0)/peers.length:55;
  const estimate=roleScore(p)+randomInt(state.meta.seed,PURPOSE.scoutBand,id,100, -12,12)*(1-observation/100);
  const fit=estimate-target,shortOnPlayers=peers.length<=1;
  const scoreWithoutDepth=fit;
  const score=scoreWithoutDepth+(shortOnPlayers?8:0);
  const developing='EFG'.includes(highSchoolRank(estimate));
  const depthRaisedRecommendation=(score>=10&&scoreWithoutDepth<10)||(score>=0&&scoreWithoutDepth<0);
  let label=score>=0?'おすすめ':'見送りも検討';
  if(depthRaisedRecommendation)label='補強向き';
  else if(score>=10&&fit>0&&!developing)label='戦力として期待';

  let reason='今の部員も含めて比較したい候補です。';
  if(developing)reason='現時点の力は発展途上と見ています。';
  else if(fit>0)reason=peers.length?'同ポジションの1・2年生の平均を上回る見立てです。':'来季の戦力として期待できる見立てです。';
  if(shortOnPlayers)reason=`${position}の人数補強を検討できます。${reason}`;
  return {label,reason};
}
// 視察4回（100）で、高校レベル基準のランク（S〜G）が確定する。それまでは null。
export const scoutRank=(state,id)=>(state.recruit.obs[id]||0)>=100?highSchoolRank(roleScore(state.persons[id])):null;
export function scoutingNotes(state,id){
  const p=state.persons[id],obs=state.recruit.obs[id]||0;
  if(!obs)return ['まだ視察していません。能力や志向は未確認です。'];
  const axes=abilityValues(p).sort((a,b)=>b.value-a.value);
  const notes=[`${primaryPosition(p)}でのプレーを確認しました。`,
    `${axes[0].label}が持ち味に見えます。`,
    p.pers.work>=50?'練習に積極的な様子が見えます。':'練習への取り組みは、もう少し見たいところです。'];
  if(obs>=50)notes.push(`次いで${axes[1].label}が目を引きます。`);
  if(obs>=75)notes.push(`${axes.at(-1).label}には伸びしろがありそうです。`);
  if(obs>=50)notes.push(p.pers.local>=p.pers.amb?'地元でプレーを続けたい気持ちが強そうです。':'高い水準の環境にも関心がありそうです。');
  if(obs>=75)notes.push(p.pers.coop>=50?'こちらの話にも耳を傾けてくれそうです。':'本人の希望をよく確かめる必要がありそうです。');
  return notes;
}
export function scoutingRanges(state,id){
  const obs=state.recruit.obs[id]||0;
  if(!obs)return [];
  const width=10*(1-obs/100);
  return abilityValues(state.persons[id]).map(({label,value},i)=>{
    if(!width)return {label,low:Math.round(value*10)/10,high:Math.round(value*10)/10};
    const share=randomInt(state.meta.seed,PURPOSE.scoutBand,id,i,30,70)/100;
    const low=Math.floor(Math.max(0,value-width*share)*10)/10;
    const high=Math.ceil(Math.min(20,value+width*(1-share))*10)/10;
    return {label,low,high};
  });
}
// 勧誘の取り合い（台帳 No.18）。高く評価された選手ほど強い学校に取られ、格の低い学校ほど入部の確率が下がる。
// 評価は新入生の下げ幅を戻した尺度（旧尺度の S・A・B）。格 100 で半分になる。
export const RIVAL_PULL={S:0,A:0,B:0}; // 保留（2026-12-19 SHO）: 0 で無効。新入生の質が下がり S/A/B の候補がほぼ居ないため効きが見えない
export const rivalPull=(state,id)=>(RIVAL_PULL[highSchoolRank(roleScore(state.persons[id])+ENTRY_DROP)]??0)*(1-Math.min(100,standingOf(state))/200);
export function admissionChance(state,id) {
  const {local,coop,amb}=state.persons[id].pers,obs=state.recruit.obs[id]||0;
  // 学校の実績・OB の加点（sim/legacy.js。記録から毎回計算、最大 +15pt。記録が空なら 0）
  return Math.max(0,Math.min(100,local+coop-amb+Math.max(0,obs/25-1)*10+legacyOf(state).bonus-rivalPull(state,id)));
}
// ゲーム用の暫定的な進路モデル。確率の再抽選はせず、本人の既存の志向で選ぶ。
export function choosesOwnSchool(player){return player.pers.local+player.pers.coop>=player.pers.amb+50;}
// 入部するかどうか。種・人物・年・視察量と志向だけで決まる（保存なし）。年度更新（3/31）の実際の判定も、2月の結果発表も、この関数を使う。year は入部する年度
export const admissionResult=(state,id,year)=>state.recruit.legacyOffers?.includes(id)
  ?choosesOwnSchool(state.persons[id])
  :randomInt(state.meta.seed,PURPOSE.recruitRoll,id,year,0,99)<admissionChance(state,id);
// 視察量に応じてぼかした能力ランクの見立て（視察100で確定。recruitRecommendation と同じ式）
export function estimatedRank(state,id){
  const p=state.persons[id],obs=state.recruit.obs[id]||0;
  if(!obs)return null;
  return highSchoolRank(roleScore(p)+randomInt(state.meta.seed,PURPOSE.scoutBand,id,100,-12,12)*(1-obs/100));
}
export function enrollRecruits(state,year){
  const r=state.recruit,invited=r.pool.filter(id=>r.offers[id]==='invited');
  const joined=invited.filter(id=>admissionResult(state,id,year));
  const declined=invited.filter(id=>!joined.includes(id)),roles=INTAKE_ROLES.slice();
  const numbers=new Set(state.schools[state.ownSchool].roster.map(id=>state.persons[id].play.no));
  for(const id of joined){
    const p=state.persons[id];p.status='student';p.school=state.ownSchool;p.grade=1;p.play.obs=100;
    p.play.no=nextShirtNumber(numbers);
    p.life.now={kind:'student',org:state.ownSchool,role:'player'};
    p.life.log.push([year,'admission',{day:state.clock.day,school:state.ownSchool,route:'contact'}]);
    startTraitLearning(p,state.clock.day);recordTraitAdmission(p,state.clock.day,state.meta.seed);
    const at=roles.indexOf(primaryPosition(p));roles.splice(at<0?roles.length-1:at,1);
    state.schools[state.ownSchool].roster.push(id);
  }
  for(const id of declined){
    const p=state.persons[id];p.status='student';p.grade=1;
    p.life.now={kind:'other-school',org:null,role:'player'};
    p.life.log.push([year,'admission',{day:state.clock.day,school:null,route:'other'}]);
  }
  state.archive.records[`recruit:${r.year}`]={year:r.year,invited,joined,declined};
  state.recruit={pool:[],obs:{},offers:{},pipes:{...r.pipes},year};
  return {joined,roles};
}
export function validateRecruiting(state){
  const r=state.recruit,object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  let year;try{year=calendar(state.clock.day).season;}catch{return false;}
  return object(r.obs)&&object(r.offers)&&object(state.archive.records)&&Number.isSafeInteger(r.year)&&r.year===year&&Array.isArray(r.pool)&&r.pool.length<=(state.meta.schemaVersion>=16?RECRUIT_LIMIT:12)&&new Set(r.pool).size===r.pool.length&&
    r.pool.every(id=>state.persons[id]?.status==='prospect'&&state.persons[id].school===null&&state.persons[id].grade===null&&
      Number.isInteger(r.obs[id])&&r.obs[id]>=0&&r.obs[id]<=100&&!!state.jhs[state.persons[id].life?.now?.org])&&
    (r.hidden===undefined||Array.isArray(r.hidden)&&new Set(r.hidden).size===r.hidden.length&&r.hidden.every(id=>r.pool.includes(id)))&&
    (r.lastSearch===undefined||object(r.lastSearch)&&Number.isInteger(r.lastSearch.day)&&r.lastSearch.day>=0&&r.lastSearch.day<=state.clock.day&&(r.lastSearch.id===null||r.pool.includes(r.lastSearch.id)))&&
    Object.keys(r.obs).every(id=>r.pool.includes(id))&&Object.keys(r.offers).length<=12&&Object.entries(r.offers).every(([id,v])=>r.pool.includes(id)&&v==='invited')&&
    (r.legacyOffers===undefined||Array.isArray(r.legacyOffers)&&new Set(r.legacyOffers).size===r.legacyOffers.length&&r.legacyOffers.every(id=>r.offers[id]==='invited'))&&
    Number.isSafeInteger(state.club.actions.day)&&state.club.actions.day<=state.clock.day&&Array.isArray(state.club.actions.slots)&&state.club.actions.slots.length<=1&&
    Object.entries(state.archive.records).filter(([key])=>key.startsWith('recruit:')).every(([key,result])=>result&&Number.isSafeInteger(result.year)&&key===`recruit:${result.year}`&&
      ['invited','joined','declined'].every(k=>Array.isArray(result[k])&&new Set(result[k]).size===result[k].length&&result[k].every(id=>!!state.persons[id]))&&
      result.joined.every(id=>result.invited.includes(id)&&!result.declined.includes(id))&&result.declined.every(id=>result.invited.includes(id)));
}
