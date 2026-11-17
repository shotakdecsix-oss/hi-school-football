import {calendar} from './clock.js';
import {ownPlayers,isActivePlayer,primaryPosition} from './players.js';
import {injured} from './injuries.js';
import {randomInt,PURPOSE} from './rng.js';
import {addGenerationNotice} from './generation.js';
import {applyMoodAction,playerMood,motivationGain,instructionReason} from './playerMood.js';
import {isBirthday} from './birthdays.js';

export const CAMP_DAYS=3;
export const ACTIONS={meeting:'励ます',listen:'不満を聞く',challenge:'奮起を促す',birthday:'誕生日を祝う',instruction:'個別指導',camp:'夏合宿を始める'};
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
export function campReason(state) {
  const day=state.clock.day, date=calendar(day), last=calendar(day+CAMP_DAYS-1);
  if(!((date.month===7&&date.date>=20)||date.month===8)||last.month>8)return '7月20日〜8月31日の空いている3日間に実施できます';
  if(calendar(state.club.training.camp?.start??0).season===date.season&&state.club.training.camp)return '今季の夏合宿は手配済みです';
  if(Object.values(state.matches).some(m=>m.day>=day&&m.day<day+CAMP_DAYS&&
    (m.home===state.ownSchool||m.away===state.ownSchool)&&(!m.autoPractice||m.res)))return '試合がない3日間を選んでください';
  return '';
}
export function coachAction(state,kind,id,key) {
  if(!Object.hasOwn(ACTIONS,kind))throw new Error('行動を選んでください');
  if(state.inbox.some(e=>e.need&&!e.done))throw new Error('先に届いた報告を確認してください');
  if(state.club.actions.day===state.clock.day&&state.club.actions.slots.length)throw new Error('今日の行動は使用済みです');
  const next=structuredClone(state),day=next.clock.day;
  if(kind==='camp'){
    const reason=campReason(next);if(reason)throw new Error(reason);
    next.club.training.camp={start:day,attendance:{}};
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
  next.club.actions={day,slots:[{kind,target:kind==='camp'?null:id}]};
  return next;
}
export function recordCampDay(state,day,participants) {
  if(!isCampDay(state,day))return;
  const camp=state.club.training.camp;
  for(const id of participants)camp.attendance[id]=(camp.attendance[id]||0)+1;
  if(day!==camp.start+CAMP_DAYS-1)return;
  const ranked=ownPlayers(state).filter(p=>camp.attendance[p.id]===CAMP_DAYS).map(p=>({
    p,roll:randomInt(state.meta.seed,PURPOSE.camp,p.id,camp.start,0,99)
  })).filter(({p,roll})=>roll<p.pers.work/3)
    .sort((a,b)=>a.roll-b.roll||a.p.id.localeCompare(b.p.id));
  const players=[];
  for(const {p} of ranked.slice(0,2)){
    const fields=primaryPosition(p)==='GK'?[27,28,29,30,31]:[0,2,3,4,6,12,20,21,25];
    const train=state.club.training,progress=train.progress[p.id];
    let added=false;
    for(const k of fields.filter(k=>Math.max(train.baseline[p.id][k],p.pot)-p.play.ab[k]>=4).slice(0,2)){
      progress.points[k]+=800000;added=true;
    }
    if(added)players.push(p.id);
  }
  addGenerationNotice(state,'camp',{players,attended:Object.values(camp.attendance).filter(n=>n===CAMP_DAYS).length},false);
}
