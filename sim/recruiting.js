import {copyState} from './cold.js';
import {scoutGain,discoverRate} from './managerPerks.js';
import {calendar,dayFromDate} from './clock.js';
import {seasonCompetitions} from './competitions.js';
import {addPlayers,primaryPosition,ownPlayers,isActivePlayer,roleScore,roleAbilityKeys,roleAbilityAverage,nextShirtNumber} from './players.js';
import {NAME_MATERIALS} from './materials.js';
import {intakeOf,standingOf,lowStartOn,poolShiftOf,poolGemShiftOf,poolSpreadOf,poolRankCap,nextStanding} from './standing.js';
import {ENTRY_DROP} from './startConditions.js';
import {AB} from '../engine/abil.js';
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
// 視察で見つけた追加の候補（extraDrop>0）には、素材の抽選も項目のばらつきの拡大も掛けない。
function candidateShift(state,intake,id,role,extraDrop,spread) {
  let shift=(extraDrop?poolShiftOf(state,intake,id):poolGemShiftOf(state,intake,id))+extraDrop;
  if(!lowStartOn(state)||intake.shift<=ENTRY_DROP)return shift;
  // 弱小校の候補の総合は、学校の格から3ランク上まで（開始時は D）。個別の能力が突出するのは可。
  const cap='SABCDEFG'.indexOf(poolRankCap(state));
  while(true){
    const y=generateYouthAbility(state.meta.seed,id,role,1,roleAbilityKeys(role),intake.thr,shift,true,spread);
    if('SABCDEFG'.indexOf(highSchoolRank(roleAbilityAverage(y.ab,role)))>=cap)return shift;
    shift+=4;
  }
}
function addCandidates(state,year,roles,extraDrop=0) {
  const offset=state.recruit.pool.length;
  const intake=intakeOf(state,'pool'),spread=extraDrop?0:poolSpreadOf(state,intake);
  const ids=addPlayers(state,NAME_MATERIALS,state.ownSchool,roles.map(()=>1),year+1,roles,0,intake.thr,(id,role)=>candidateShift(state,intake,id,role,extraDrop,spread),spread);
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
  if(kind==='scout')next.recruit.obs[id]=Math.min(100,next.recruit.obs[id]+scoutGain(state));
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
  const found=randomInt(seed,PURPOSE.discoverRecruit,next.ownSchool,day,0,99)<discoverRate(state);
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
  const estimate=estimatedScore(state,id);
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
// 視察が100（マネージャーがいなければ4回）で、高校レベル基準のランク（S〜G）が確定する。それまでは null。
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
// 勧誘の取り合い（台帳 No.18。SHO 2026-12-23）。力のある選手ほど強豪からも声がかかり、入部の確率が下がる。
// 値は格 0 の学校で引く pt。格が上がると減り、格 50 以上は 0（標準校・強豪と、しるしの無い古い保存は従来どおり）。
export const RIVAL_PULL={S:55,A:50,B:45,C:38,D:28,E:12};
export const rivalPull=(state,id)=>lowStartOn(state)?(RIVAL_PULL[highSchoolRank(roleScore(state.persons[id]))]??0)*Math.max(0,1-standingOf(state)/50):0;
// 入部判定の材料。2/5 の発表と 3/31 の実際の入部を一致させるため、どちらも「発表日より前に終わる大会の成績で更新した格・実績」で判定する
// （発表日より後に終わる大会と、その春の卒業生の OB 加点は、次の年の勧誘から）。保存は足さない。年度更新で記録した後の state はそのまま返す。
export function intakeBasis(state,intake=calendar(state.clock.day).season+1) {
  const season=intake-1,own=state.ownSchool;
  if(state.archive.seasons.some(s=>s.year===season))return state;
  const before=dayFromDate(season+1,2,5),school=state.schools[own];
  const competitions=seasonCompetitions(state,season).filter(c=>c.teams.includes(own)&&!(c.plan?.days?.at(-1)>=before)).map(c=>({id:c.id,champion:c.champion===own,
    played:Object.values(state.matches).filter(m=>m.comp===c.id&&m.res&&(m.home===own||m.away===own)).length}));
  return {...state,schools:{...state.schools,[own]:{...school,rep:{...school.rep,std:nextStanding(state,season,before)}}},
    archive:{...state.archive,seasons:[...state.archive.seasons,{year:season}],records:{...state.archive.records,[`season:${season}`]:{competitions}}}};
}
export function admissionChance(state,id,year) {
  const basis=intakeBasis(state,year),{local,coop,amb}=state.persons[id].pers,obs=state.recruit.obs[id]||0;
  // 学校の実績・OB の加点（sim/legacy.js。記録から毎回計算、最大 +15pt。記録が空なら 0）
  return Math.max(0,Math.min(100,local+coop-amb+Math.max(0,obs/25-1)*10+legacyOf(basis,year).bonus-rivalPull(basis,id)));
}
// ゲーム用の暫定的な進路モデル。確率の再抽選はせず、本人の既存の志向で選ぶ。
export function choosesOwnSchool(player){return player.pers.local+player.pers.coop>=player.pers.amb+50;}
// 入部するかどうか。種・人物・年・視察量と志向だけで決まる（保存なし）。年度更新（3/31）の実際の判定も、2月の結果発表も、この関数を使う。year は入部する年度
export const admissionResult=(state,id,year)=>state.recruit.legacyOffers?.includes(id)
  ?choosesOwnSchool(state.persons[id])
  :randomInt(state.meta.seed,PURPOSE.recruitRoll,id,year,0,99)<admissionChance(state,id,year);
// 視察量に応じてぼかした能力ランクの見立て（視察100で確定。recruitRecommendation と同じ式）
export function estimatedRank(state,id){
  return state.recruit.obs[id]?highSchoolRank(estimatedScore(state,id)):null;
}
function estimatedScore(state,id){
  return roleScore(state.persons[id])+randomInt(state.meta.seed,PURPOSE.scoutBand,id,100,-12,12)*(1-(state.recruit.obs[id]||0)/100);
}
// 勧誘の印（能力の見立てだけで決める。入部の見込みは含めない）。視察済みの候補（非表示を除く）の中で ◎上位3・○次の5・△残り。
// 視察済みが3人未満の間は「暫定」。
export function recruitMarks(state){
  const seen=state.recruit.pool.filter(id=>state.recruit.obs[id]>0&&!state.recruit.hidden?.includes(id))
    .map(id=>[id,estimatedScore(state,id)]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  return {provisional:seen.length<3,marks:Object.fromEntries(seen.map(([id],i)=>[id,i<3?'◎':i<8?'○':'△']))};
}
// 来春の同じポジション（今の1・2年生＋この候補）の中で何番目に当たるか。視察前は null。
export function positionStanding(state,id){
  if(!state.recruit.obs[id])return null;
  const position=primaryPosition(state.persons[id]),score=estimatedScore(state,id);
  const peers=ownPlayers(state).filter(q=>isActivePlayer(q)&&q.grade<=2&&primaryPosition(q)===position);
  return {position,count:peers.length+1,rank:1+peers.filter(q=>roleScore(q)>score).length};
}
// 一芸: 総合は県下位以下（D 未満）でも、1項目だけ県トップ級の能力（本人の位置で使う項目群のうち、気質以外）。無ければ null。
export function standoutAbility(state,id){
  if(!state.recruit.obs[id])return null;
  const p=state.persons[id];
  if(roleScore(p)>=56)return null;
  const gk=primaryPosition(p)==='GK',keys=Object.keys(AB).filter(k=>!['WRK','AGG','LDR'].includes(k)&&(gk||AB[k]<AB.GKR));
  const best=keys.reduce((a,b)=>p.play.ab[AB[b]]>p.play.ab[AB[a]]?b:a);
  return p.play.ab[AB[best]]>=80?best:null;
}
// 声かけした候補のうち入部する人。年度更新は、state を書き換える前にこれで決めて enrollRecruits へ渡す
export const admittedRecruits=(state,year)=>state.recruit.pool.filter(id=>state.recruit.offers[id]==='invited'&&admissionResult(state,id,year));
export function enrollRecruits(state,year,joined=admittedRecruits(state,year)){
  const r=state.recruit,invited=r.pool.filter(id=>r.offers[id]==='invited');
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
