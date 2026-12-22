import {cloneState} from './cold.js';
import {AB} from '../engine/abil.js';
import {calendar,dayFromDate} from './clock.js';
import {injured} from './injuries.js';
import {personalityOf} from './personality.js';
import {instructionReason} from './playerMood.js';
import {POSITIONS,isActivePlayer,ownPlayers,positionScore,primaryPosition} from './players.js';

export const CONVERSION_GOAL=16, CONVERSION_SESSIONS=4, CONVERSION_UNIT=10000;
const baseRate={near:1500,medium:1250,far:1000};
const distance=aptitude=>aptitude>=10?'near':aptitude>=6?'medium':'far';
const weekOf=day=>Math.floor((day+2)/7); // 月曜始まり。day 0 は水曜。
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const fieldPositions=POSITIONS.filter(pos=>pos!=='GK');
export const isConversionPosition=pos=>fieldPositions.includes(pos);
const isOwnActive=(state,player)=>isActivePlayer(player)&&player.school===state.ownSchool&&
  Array.isArray(state.schools[state.ownSchool]?.roster)&&state.schools[state.ownSchool].roster.includes(player.id);
export const conversionPlayer=state=>ownPlayers(state).find(p=>isActivePlayer(p)&&p.play.conversion);

function sessionRate(player,aptitude) {
  const basics=(player.play.ab[AB.DEC]+player.play.ab[AB.TRP])/2;
  const modifier=clamp((2-player.grade)*.05+(basics-100)/2000+(player.pers.work-50)/1000,-.15,.15);
  return Math.round(baseRate[distance(aptitude)]*(1+modifier));
}

export function conversionOutlook(player,pos) {
  const aptitude=player.play.pos[pos],active=player.play.conversion?.position===pos?player.play.conversion:null;
  const rate=active?.rate??sessionRate(player,aptitude), progress=active?.progress??0;
  const sessions=Math.max(0,Math.ceil(((CONVERSION_GOAL-aptitude)*CONVERSION_UNIT-progress)/rate));
  return {aptitude,distance:active?.distance??distance(aptitude),weeks:Math.ceil(sessions/CONVERSION_SESSIONS)};
}

export function conversionRetirementRisk(state,player,weeks) {
  if(player.grade!==3)return false;
  const day=state.clock.day,year=calendar(day).season;
  const nextElimination=Object.values(state.matches).filter(m=>!m.res&&m.day>=day&&
    (m.home===state.ownSchool||m.away===state.ownSchool)&&
    ['championship','national'].includes(state.comps[m.comp]?.code)).reduce((min,m)=>Math.min(min,m.day),Infinity);
  const lastDay=Math.min(nextElimination,dayFromDate(year+1,3,31));
  return day+weeks*7>lastDay;
}

const labels={chance:'出番を増やしたい',main:'本職で続けたい',tired:'負担が不安'};
const lines={
  chance:{
    competitive:'この位置でも先発を狙えるなら、やってみたいです。',
    careful:'出番が増えそうなら、練習から試してみたいです。',
    jolly:'試合に出られるなら、この位置も面白そうです。',
    diligent:'出番につながるなら、少しずつ覚えていきたいです。',
    steady:'この位置で出られるなら、やってみてもいいです。',
    leader:'この位置で試合に出て、チームの力になりたいです。'
  },main:{
    competitive:'まずは本職で先発をつかみたいです。',
    careful:'今は本職の動きを固めたいです。',
    jolly:'やっぱり、いつもの位置で勝負したいです。',
    diligent:'まだ本職で磨きたいところがあります。',
    steady:'今の位置で続けたい気持ちの方が強いです。',
    leader:'今は本職でチームを支えたいです。'
  },tired:{
    competitive:'挑戦したい気持ちはありますが、今の疲れも気になります。',
    careful:'今の疲れで新しい動きまで覚えられるか、少し心配です。',
    jolly:'面白そうですけど、今日はちょっと体が重いです。',
    diligent:'練習は続けたいですが、疲れがたまってきました。',
    steady:'今は疲れを取ってから考えたいです。',
    leader:'チームの力になりたいですが、今の負担は気になります。'
  }
};
const completedLine={
  competitive:'今度はこの位置でも先発を狙います。',
  careful:'練習試合からならやれそうです。',
  jolly:'この位置でプレーするの、楽しくなってきました。',
  diligent:'繰り返した動きが試合でも出せそうです。',
  steady:'この位置にも慣れてきました。',
  leader:'この位置が手薄な日は、僕に任せてください。'
};

export function conversionPreference(player,pos) {
  const {fatigue,concerns}=player.play.cond;
  const aptitude=player.play.pos[pos];
  const suited=aptitude>=6&&positionScore(player,pos)>=.8*positionScore(player,primaryPosition(player));
  const key=fatigue>=70||(concerns?.workload??0)>=20?'tired':
    (concerns?.playingTime??0)>0&&suited?'chance':'main';
  return {key,label:labels[key],said:lines[key][personalityOf(player).type],effect:key==='chance'?3:key==='main'?-3:0};
}

export function conversionStartReason(state,player,pos) {
  if(!isOwnActive(state,player))return '自校の現役部員を選んでください';
  const main=primaryPosition(player),aptitude=player.play.pos[pos],day=state.clock.day;
  if(main==='GK')return 'コンバート指導はフィールドプレーヤーが対象です';
  if(!isConversionPosition(pos)||pos===main||!Number.isInteger(aptitude))return '本職以外の外野ポジションを選んでください';
  if(aptitude>=CONVERSION_GOAL)return 'この位置は起用可能です';
  if(injured(player,day))return '離脱中は指導を開始できません';
  if(conversionPlayer(state))return 'チームでコンバート指導中の選手がいます';
  const instruction=instructionReason(player,day);
  if(instruction)return instruction;
  if(state.inbox.some(e=>e.need&&!e.done))return '先に届いた報告を確認してください';
  if(state.club.actions.day===day&&state.club.actions.slots.length)return '今日の行動は使用済みです';
  return '';
}

// coachAction が複製・検証した状態へ開始を記録する。
export function startConversion(state,player,position) {
  const reason=conversionStartReason(state,player,position);
  if(reason)throw new Error(reason);
  const day=state.clock.day,play=player.play,initial=play.pos[position];
  const {key,said,effect}=conversionPreference(player,position);
  const recent=play.interactions?.some(e=>e.kind==='conversion'&&e.reaction===key&&day-e.day<28);
  const reaction=effect&&!recent?{reaction:key}:{};
  if(reaction.reaction)play.cond.morale=clamp(play.cond.morale+effect,0,100);
  play.mainPosition??=primaryPosition(player);
  const week=weekOf(day),carry=state.club.training.conversionUsage;
  play.conversion={position,day,initial,distance:distance(initial),rate:sessionRate(player,initial),progress:0,week,sessions:carry?.week===week?carry.sessions:0};
  delete state.club.training.conversionUsage;
  (play.interactions??=[]).push({day,kind:'conversion',position,said,...reaction});
  report(state,{id:player.id,position,day,from:initial,to:initial,source:'start',said});
}

export function stopConversion(state,id) {
  const player=state.persons[id];
  if(!isOwnActive(state,player)||!player.play.conversion)throw new Error('指導中の選手を選んでください');
  const next=cloneState(state);
  endConversion(next,next.persons[id]);
  return next;
}

export function endConversion(state,player) {
  const c=player.play.conversion;
  if(!c)return;
  // 同じ週に指導を替えても、すでに振り替えたコマは戻らない。
  if(c.sessions&&c.week===weekOf(state.clock.day))state.club.training.conversionUsage={week:c.week,sessions:c.sessions};
  delete player.play.conversion;
}

export const conversionSessionsUsed=(player,day)=>player.play.conversion?.week===weekOf(day)?player.play.conversion.sessions:0;

// 1日1コマ。最初に参加した通常コマの能力練習だけを振り替える。
export function trainConversion(state,player,day) {
  const conversion=player.play.conversion;
  if(!conversion)return false;
  if(!isOwnActive(state,player)){
    endConversion(state,player);
    return false;
  }
  const used=conversionSessionsUsed(player,day);
  if(used>=CONVERSION_SESSIONS)return false;
  conversion.week=weekOf(day);
  conversion.sessions=used+1;
  conversion.progress+=conversion.rate;
  if(conversion.progress>=CONVERSION_UNIT){
    conversion.progress-=CONVERSION_UNIT;
    const pos=conversion.position,before=player.play.pos[pos];
    player.play.pos[pos]=Math.min(CONVERSION_GOAL,before+1);
    recordConversionGain(state,player,pos,before,'training',day);
  }
  return true;
}

function report(state,change) {
  (state.club.training.positionChanges??=[]).push(change);
}

export function recordConversionGain(state,player,position,from,source,day) {
  if(player.play.conversion?.position!==position)return;
  const to=player.play.pos[position];
  if(to<=from)return;
  const change={id:player.id,position,day,from,to,source};
  if(to>=CONVERSION_GOAL){
    const said=completedLine[personalityOf(player).type];
    change.said=said;
    (player.play.interactions??=[]).push({day,kind:'conversionComplete',position,said});
    endConversion(state,player);
  }
  report(state,change);
}

const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function validConversionUsage(usage,day) {
  return usage===undefined||object(usage)&&integer(usage.week,0,weekOf(day))&&integer(usage.sessions,1,CONVERSION_SESSIONS);
}

export function validConversionInteraction(e) {
  if(e.kind==='conversion')return isConversionPosition(e.position)&&(e.reaction===undefined||e.reaction==='chance'||e.reaction==='main');
  if(e.kind==='conversionComplete')return isConversionPosition(e.position)&&e.reaction===undefined;
  return e.position===undefined&&e.reaction===undefined;
}

export function validConversion(state,player) {
  const c=player.play.conversion;
  if(c===undefined)return true;
  if(!object(c)||!isOwnActive(state,player)||!isConversionPosition(c.position)||!object(player.play.pos))return false;
  const current=player.play.pos[c.position],main=primaryPosition(player);
  return main!=='GK'&&main!==c.position&&!(player.play.cond?.instruction?.until>state.clock.day)&&
    integer(c.initial,0,CONVERSION_GOAL-1)&&integer(current,c.initial,CONVERSION_GOAL-1)&&
    Object.hasOwn(baseRate,c.distance)&&c.distance===distance(c.initial)&&integer(c.rate,Math.round(baseRate[c.distance]*.85),Math.round(baseRate[c.distance]*1.15))&&
    integer(c.day,0,state.clock.day)&&integer(c.week,weekOf(c.day),weekOf(state.clock.day))&&
    integer(c.sessions,0,CONVERSION_SESSIONS)&&integer(c.progress,0,CONVERSION_UNIT-1);
}

export function validPositionChanges(changes,state,day) {
  return changes===undefined||Array.isArray(changes)&&changes.every(e=>{
    if(!object(e)||!Object.hasOwn(state.persons,e.id)||!state.persons[e.id].play||!isConversionPosition(e.position)||
      !integer(e.day,0,day)||!integer(e.from,0,CONVERSION_GOAL-1))return false;
    const hasLine=typeof e.said==='string'&&e.said.length>0&&e.said.length<=100;
    if(e.source==='start')return e.to===e.from&&hasLine;
    if(e.source!=='training'&&e.source!=='match')return false;
    return integer(e.to,e.from+1,e.source==='training'?CONVERSION_GOAL:20)&&(e.to>=CONVERSION_GOAL?hasLine:e.said===undefined);
  });
}
