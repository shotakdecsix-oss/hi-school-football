import {calendar} from './clock.js';
import {addPlayers,primaryPosition} from './players.js';
import {NAME_MATERIALS} from './materials.js';
import {addGenerationNotice} from './generation.js';
import {abilityValues} from './playerPresentation.js';
import {randomInt,PURPOSE} from './rng.js';

export const INTAKE_ROLES=['GK','CB','CB','LB','RB','DM','CM','CM','AM','LW','RW','FW'];
export const recruitingOpen=state=>{const m=calendar(state.clock.day).month;return m>=10||m<=3;};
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
  const ids=addPlayers(state,NAME_MATERIALS,state.ownSchool,Array(12).fill(1),year+1);
  ids.forEach((id,i)=>{
    const p=state.persons[id],jhs=`j${year}-${i+1}`;
    state.jhs[jhs]={name:`県内・試験中学${String(i+1).padStart(2,'0')}（仮）`,area:'kanagawa'};
    p.status='prospect';p.school=null;p.grade=null;p.play.obs=0;
    p.life.now={kind:'jhs',org:jhs,role:'player'};
    state.recruit.obs[id]=0;
  });
  state.recruit.pool=ids;
  addGenerationNotice(state,'recruiting',{year});
  return state;
}
export function openRecruiting(state){return ensureCandidates(structuredClone(state));}
export function actionUsed(state){return state.club.actions.day===state.clock.day&&state.club.actions.slots.length>0;}
export function recruitmentAction(state,id,kind){
  if(!recruitingOpen(state))throw new Error('視察・声かけは10月から翌年3月までです');
  if(state.inbox.some(e=>e.need&&!e.done))throw new Error('先に届いた報告を確認してください');
  if(actionUsed(state))throw new Error('今日の行動は使用済みです。翌日また行動できます');
  if(!state.recruit.pool.includes(id)||!['scout','invite'].includes(kind))throw new Error('候補と行動を選んでください');
  if(kind==='invite'&&state.recruit.obs[id]===0)throw new Error('声をかける前に、一度視察してください');
  if(kind==='invite'&&state.recruit.offers[id])throw new Error('この選手には既に声をかけています');
  if(kind==='scout'&&state.recruit.obs[id]>=100)throw new Error('この候補の視察は十分にできています');
  const next=structuredClone(state);
  if(kind==='scout')next.recruit.obs[id]=Math.min(100,next.recruit.obs[id]+25);
  else next.recruit.offers[id]='invited';
  next.club.actions={day:next.clock.day,slots:[{kind,target:id}]};
  return next;
}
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
export function admissionChance(state,id) {
  const {local,coop,amb}=state.persons[id].pers,obs=state.recruit.obs[id]||0;
  return Math.max(0,Math.min(100,local+coop-amb+Math.max(0,obs/25-1)*10));
}
// ゲーム用の暫定的な進路モデル。確率の再抽選はせず、本人の既存の志向で選ぶ。
export function choosesOwnSchool(player){return player.pers.local+player.pers.coop>=player.pers.amb+50;}
export function enrollRecruits(state,year){
  const r=state.recruit,invited=r.pool.filter(id=>r.offers[id]==='invited');
  const joined=invited.filter(id=>state.meta.schemaVersion<12||r.legacyOffers?.includes(id)
    ?choosesOwnSchool(state.persons[id])
    :randomInt(state.meta.seed,PURPOSE.recruitRoll,id,year,0,99)<admissionChance(state,id));
  const declined=invited.filter(id=>!joined.includes(id)),roles=INTAKE_ROLES.slice();
  const numbers=new Set(state.schools[state.ownSchool].roster.map(id=>state.persons[id].play.no));
  for(const id of joined){
    const p=state.persons[id];p.status='student';p.school=state.ownSchool;p.grade=1;p.play.obs=100;
    let no=1;while(numbers.has(no))no++;numbers.add(no);p.play.no=no;
    p.life.now={kind:'student',org:state.ownSchool,role:'player'};
    p.life.log.push([year,'admission',{day:state.clock.day,school:state.ownSchool,route:'contact'}]);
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
  return object(r.obs)&&object(r.offers)&&object(state.archive.records)&&Number.isSafeInteger(r.year)&&r.year===year&&Array.isArray(r.pool)&&r.pool.length<=12&&new Set(r.pool).size===r.pool.length&&
    r.pool.every(id=>state.persons[id]?.status==='prospect'&&state.persons[id].school===null&&state.persons[id].grade===null&&
      Number.isInteger(r.obs[id])&&r.obs[id]>=0&&r.obs[id]<=100&&!!state.jhs[state.persons[id].life?.now?.org])&&
    Object.keys(r.obs).every(id=>r.pool.includes(id))&&Object.entries(r.offers).every(([id,v])=>r.pool.includes(id)&&v==='invited')&&
    (r.legacyOffers===undefined||Array.isArray(r.legacyOffers)&&new Set(r.legacyOffers).size===r.legacyOffers.length&&r.legacyOffers.every(id=>r.offers[id]==='invited'))&&
    Number.isSafeInteger(state.club.actions.day)&&state.club.actions.day<=state.clock.day&&Array.isArray(state.club.actions.slots)&&state.club.actions.slots.length<=1&&
    Object.entries(state.archive.records).filter(([key])=>key.startsWith('recruit:')).every(([key,result])=>result&&Number.isSafeInteger(result.year)&&key===`recruit:${result.year}`&&
      ['invited','joined','declined'].every(k=>Array.isArray(result[k])&&new Set(result[k]).size===result[k].length&&result[k].every(id=>!!state.persons[id]))&&
      result.joined.every(id=>result.invited.includes(id)&&!result.declined.includes(id))&&result.declined.every(id=>result.invited.includes(id)));
}
