import {copyState} from './cold.js';
import {calendar} from './clock.js';
import {seasonCompetitions,winnerOf} from './competitions.js';
import {ownPlayers,isActivePlayer,primaryPosition,roleAbilityKeys} from './players.js';
import {AB} from '../engine/abil.js';
import {abilityCeiling} from './youthAbility.js';
import {injured} from './injuries.js';
import {randomInt,PURPOSE} from './rng.js';
import {addGenerationNotice} from './generation.js';
import {applyMoodAction,playerMood,motivationGain,instructionReason} from './playerMood.js';
import {isBirthday} from './birthdays.js';
import {startConversion} from './conversion.js';
import {activeSeasonFocus,seasonFocusKeys} from './trainingSeason.js';

export const CAMP_DAYS=3;
// 合宿の効き（B105）。戻すとき: CAMP_BREAK_MIN=2・CAMP_GAIN=1・CAMP_LOAD=1。
export const CAMP_BREAK_MIN=2; // 飛躍の人数は CAMP_BREAK_MIN か、その+1人
export const CAMP_GAIN=3;      // 合宿の日の練習の伸び（points）の倍率
export const CAMP_LOAD=.5;     // 合宿の日の疲労の増えの倍率（怪我の抽選の式は変えない）
export const ACTIONS={meeting:'励ます',listen:'不満を聞く',challenge:'奮起を促す',birthday:'誕生日を祝う',instruction:'個別指導',conversion:'コンバート指導を開始',camp:'合宿を始める',talk:'相談に乗る'};
export function playerVoice(player,day) {
  if(isBirthday(player,day))return '今日は僕の誕生日です。';
  const concern=playerMood(player,day).concerns[0]?.key;
  if(concern==='playingTime')return 'もう少し試合に出たいです。';
  if(concern==='workload')return '少し疲れがたまっています。';
  return '今日も練習を頑張ります。';
}
export const isCampDay=(state,day)=>{
  const camp=state.club.training.camp;
  return !!camp&&day>=camp.start&&day<camp.start+CAMP_DAYS;
};
// 合宿は、夏（7月20日〜8月31日）と春（3月）に、それぞれ年1回。効果は同じ。開始日から3日間が、その期間に収まること。
export const campName=day=>calendar(day).month===3?'春合宿':'夏合宿';
export function campWindow(day) {
  const date=calendar(day),last=calendar(day+CAMP_DAYS-1);
  if(((date.month===7&&date.date>=20)||date.month===8)&&last.month<=8)return 'summer';
  if(date.month===3&&last.month===3)return 'spring';
  return '';
}
// 勝ち残っている大会の、まだ組まれていない回戦の日（B104）。後から自校の試合が入るかもしれない日は予約させない。
// 段のある大会で自校があとの回戦から登場するときは、その回戦より前の日は数えない。
function pendingRound(state,day) {
  const own=state.ownSchool;
  for(const comp of seasonCompetitions(state)){
    if(comp.kind!=='cup'||comp.status==='complete'||!comp.teams.includes(own))continue;
    if(comp.rounds.flat().some(id=>{const m=state.matches[id],w=(m.home===own||m.away===own)&&winnerOf(m);return w&&w!==own;}))continue;
    const entry=Object.entries(comp.plan.entries||{}).find(([,e])=>e.ids.includes(own));
    const from=Math.max(comp.rounds.length,entry?Number(entry[0]):0);
    const next=comp.plan.days.slice(from).find(d=>d>=day&&d<day+CAMP_DAYS);
    if(next!==undefined)return {comp,day:next};
  }
  return null;
}
export function campReason(state) {
  const day=state.clock.day, date=calendar(day), window=campWindow(day);
  if(!window)return '夏（7月20日〜8月31日）と春（3月）の、空いている3日間に実施できます';
  const camp=state.club.training.camp;
  if(camp&&calendar(camp.start).season===date.season&&campWindow(camp.start)===window)return `今季の${campName(day)}は手配済みです`;
  if(Object.values(state.matches).some(m=>m.day>=day&&m.day<day+CAMP_DAYS&&
    (m.home===state.ownSchool||m.away===state.ownSchool)&&(!m.autoPractice||m.res)))return '試合がない3日間を選んでください';
  const pending=pendingRound(state,day);
  if(pending){const d=calendar(pending.day);return `${pending.comp.name}で勝ち残っています。${d.month}月${d.date}日に次の回戦が入るかもしれないので、ほかの3日間を選んでください`;}
  return '';
}
export function coachAction(state,kind,id,key) {
  if(!Object.hasOwn(ACTIONS,kind)||kind==='talk')throw new Error('行動を選んでください');
  if(state.inbox.some(e=>e.need&&!e.done))throw new Error('先に届いた報告を確認してください');
  if(state.club.actions.day===state.clock.day&&state.club.actions.slots.length)throw new Error('今日の行動は使用済みです');
  const next=copyState(state),day=next.clock.day;
  if(kind==='camp'){
    const reason=campReason(next);if(reason)throw new Error(reason);
    next.club.training.camp={start:day,attendance:{}};
  }else if(kind==='conversion'){
    startConversion(next,next.persons[id],key);
  }else{
    const p=next.persons[id];
    if(!isActivePlayer(p)||p.school!==next.ownSchool)throw new Error('現役の部員を選んでください');
    const said=playerVoice(p,day);
    let reversal=false;
    if(kind==='instruction'){
      if(injured(p,day))throw new Error('離脱中は個別指導を行えません');
      if(!Number.isInteger(key)||key<0||key>=p.play.ab.length)throw new Error('指導する能力を選んでください');
      const reason=instructionReason(p,day);if(reason)throw new Error(reason);
      p.play.cond.instruction={ability:key,until:day+7};
    }else if(kind==='birthday'){
      if(!isBirthday(p,day))throw new Error('誕生日当日の選手を選んでください');
      p.play.cond.morale=Math.min(100,p.play.cond.morale+motivationGain(p,15));
    }else reversal=applyMoodAction(p,kind,day,randomInt(next.meta.seed,PURPOSE.motivationTurn,id,day,0,99));
    (p.play.interactions??=[]).push({day,kind,said,...(kind==='instruction'?{ability:key}:{}),...(reversal?{reversal:true}:{})});
  }
  next.club.actions={day,slots:[{kind,target:kind==='camp'?null:id,...(kind==='conversion'?{position:key}:{})}]};
  return next;
}
export function recordCampDay(state,day,participants) {
  if(!isCampDay(state,day))return;
  const camp=state.club.training.camp;
  for(const id of participants)camp.attendance[id]=(camp.attendance[id]||0)+1;
  if(day!==camp.start+CAMP_DAYS-1)return;
  // 全日参加した部員から、5〜6人（くじで決まる）が飛躍的に伸びる。伸びしろ（上限との差）が大きい能力ほど大きく伸びる。
  const seed=state.meta.seed,count=CAMP_BREAK_MIN+randomInt(seed,PURPOSE.camp,'count',camp.start,0,1);
  const ranked=ownPlayers(state).filter(p=>isActivePlayer(p)&&camp.attendance[p.id]===CAMP_DAYS).map(p=>({
    p,roll:randomInt(seed,PURPOSE.camp,p.id,camp.start,0,9999)
  })).sort((x,y)=>x.roll-y.roll||x.p.id.localeCompare(y.p.id));
  const players=[],gains={},focused=new Set(seasonFocusKeys(activeSeasonFocus(state,day)?.focus));
  for(const {p} of ranked){
    if(players.length>=count)break;
    const keeper=primaryPosition(p)==='GK',role=roleAbilityKeys(primaryPosition(p)).map(key=>AB[key]);
    const keeperFields=new Set(['PAS','LNG','TRP','DEC','VIS','POS','ANT','CMP','CON','WRK','AGG','LDR'].map(key=>AB[key]));
    const keys=role.map(k=>({k,room:abilityCeiling(p,k)-p.play.ab[k]}))
      .filter(x=>x.room>=6).sort((x,y)=>y.room-x.room||x.k-y.k).slice(0,3);
    if(keys.length<2)continue;
    if(focused.size&&!keys.some(({k})=>focused.has(k))){
      const extra=[...focused].filter(k=>keeper?k>=AB.SPD||keeperFields.has(k):k<AB.GKR)
        .map(k=>({k,room:abilityCeiling(p,k)-p.play.ab[k]}))
        .filter(x=>x.room>=6).sort((x,y)=>y.room-x.room||x.k-y.k)[0];
      if(extra)keys.push(extra);
    }
    gains[p.id]=keys.map(({k,room})=>{
      const gain=Math.min(room,randomInt(seed,PURPOSE.breakthroughGain,p.id,camp.start*32+k,12,22));
      p.play.ab[k]+=gain;
      return [k,gain];
    });
    if(!p.play.development)p.pot=Math.max(p.pot,...gains[p.id].map(([k])=>p.play.ab[k]));
    players.push(p.id);
  }
  addGenerationNotice(state,'camp',{players,gains,attended:Object.values(camp.attendance).filter(n=>n===CAMP_DAYS).length},false);
}

// 合宿の可能期間の最初の日（夏は7月20日・春は3月1日）に、お知らせ（ポップアップ）を出す。それぞれ年に1回。
export function recordCampOpen(state) {
  const day=state.clock.day,date=calendar(day);
  const period=date.month===7&&date.date===20?'summer':date.month===3&&date.date===1?'spring':'';
  if(!period)return;
  if(state.inbox.some(e=>e.kind==='campOpen'&&calendar(e.day).season===date.season&&(e.params?.period||'summer')===period))return;
  addGenerationNotice(state,'campOpen',period==='spring'?{year:date.season,period}:{year:date.season},false);
}
