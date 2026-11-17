import {AB} from '../engine/abil.js';

export const CONCERNS={playingTime:'出場機会が少ない',workload:'疲労がたまっている'};
const clamp=n=>Math.max(0,Math.min(100,n));
const matchAbilities=new Set([AB.DEC,AB.CMP,AB.CON,AB.WRK,AB.OFF,AB.POS]);
const emptyConcerns=()=>({playingTime:0,workload:0,missedWeeks:0});

export function playerMood(player,day) {
  const cond=player.play.cond;
  const concerns=Object.entries(CONCERNS).flatMap(([key,label])=>{
    const value=cond.concerns?.[key]??0;
    return value>0?[{key,label,value}]:[];
  }).sort((a,b)=>b.value-a.value);
  const motivation=cond.morale??50, dissatisfied=clamp(concerns.reduce((sum,c)=>sum+c.value,0));
  const driveDays=Math.max(0,(cond.driveUntil??day)-day);
  return {motivation,dissatisfied,concerns,driveDays};
}
export function moodActionReason(player,kind,day) {
  if(!player)return '選手を選んでください';
  if(kind==='listen'&&!playerMood(player,day).dissatisfied)return '現在の不満はありません';
  if(kind==='challenge'&&playerMood(player,day).driveDays)return 'すでに奮起しています';
  return '';
}
export function applyMoodAction(player,kind,day) {
  const reason=moodActionReason(player,kind,day);
  if(reason)throw new Error(reason);
  const cond=player.play.cond;
  if(kind==='meeting'){
    cond.morale=clamp(cond.morale+20);
    cond.form=Math.min(3,cond.form+2);
  }else if(kind==='listen'){
    const [{key}]=playerMood(player,day).concerns;
    cond.concerns[key]=clamp(cond.concerns[key]-30);
    cond.morale=clamp(cond.morale+5);
  }else if(kind==='challenge'){
    cond.driveUntil=day+7;
    cond.morale=clamp(cond.morale+5);
  }
}
export function reviewPlayerMood(player,day,{teamPlayed,minutes}) {
  const cond=player.play.cond;
  const concerns=cond.concerns??=emptyConcerns();
  if(teamPlayed){
    const required=player.grade===1&&player.pers.amb<60?15:25;
    if(minutes>=required){
      concerns.missedWeeks=0;
      concerns.playingTime=clamp(concerns.playingTime-12);
    }else{
      concerns.missedWeeks=Math.min(2,concerns.missedWeeks+1);
      if(concerns.missedWeeks===2)concerns.playingTime=clamp(concerns.playingTime+(player.pers.amb>=60?10:7));
    }
  }else concerns.missedWeeks=0;
  concerns.workload=clamp(concerns.workload+(cond.fatigue>=70?12:cond.fatigue<=35?-12:cond.fatigue<55?-5:0));
  const {dissatisfied,motivation}=playerMood(player,day);
  const drift=Math.sign(50-motivation)*Math.min(2,Math.abs(50-motivation));
  cond.morale=clamp(motivation+drift-Math.floor(dissatisfied/25));
}
export function moodTrainingFactor(player,day) {
  const {motivation,dissatisfied,driveDays}=playerMood(player,day);
  return (1+(motivation-50)*.003-dissatisfied*.001)*(driveDays>0?1.2:1);
}
export function moodMatchFactor(player) {
  const {motivation,dissatisfied}=playerMood(player,0);
  return 1+(motivation-50)*.001-dissatisfied*.0005;
}
export const moodAffectsAbility=index=>matchAbilities.has(index);

export function validPlayerMood(cond) {
  const valid=n=>Number.isInteger(n)&&n>=0&&n<=100;
  const concerns=cond?.concerns;
  return !!cond&&valid(cond.morale)&&(concerns===undefined||!!concerns&&valid(concerns.playingTime)&&valid(concerns.workload)&&
    Number.isInteger(concerns.missedWeeks)&&concerns.missedWeeks>=0&&concerns.missedWeeks<=2)&&
    (cond.driveUntil===undefined||Number.isSafeInteger(cond.driveUntil)&&cond.driveUntil>=0);
}
