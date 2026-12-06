import {AB} from '../engine/abil.js';
import {MEETING_COOLDOWN} from './condition.js';

export const CONCERNS={playingTime:'出場機会が少ない',workload:'疲労がたまっている'};
const clamp=n=>Math.max(0,Math.min(100,n));
const matchAbilities=new Set([AB.DEC,AB.CMP,AB.CON,AB.WRK,AB.OFF,AB.POS]);
const emptyConcerns=()=>({playingTime:0,workload:0,missedWeeks:0});

export function playerMood(player,day,boost=0) {
  const cond=player.play.cond;
  const concerns=Object.entries(CONCERNS).flatMap(([key,label])=>{
    const value=cond.concerns?.[key]??0;
    return value>0?[{key,label,value}]:[];
  }).sort((a,b)=>b.value-a.value);
  const motivation=clamp((cond.morale??50)+boost), dissatisfied=clamp(concerns.reduce((sum,c)=>sum+c.value,0));
  const driveDays=Math.max(0,(cond.driveUntil??day)-day);
  return {motivation,dissatisfied,concerns,driveDays};
}
export function moodActionReason(player,kind,day) {
  if(!player)return '選手を選んでください';
  const lastTalk=player.play.talk?.hist.at(-1);
  if(kind==='meeting'&&lastTalk?.[0]===day&&lastTalk[2]==='encourage')return '今日はすでに会話で励ましました';
  if(kind==='meeting'&&player.play.cond.meetUntil>day)return `励ましは${player.play.cond.meetUntil-day}日後にまた使えます`;
  if(kind==='listen'&&!playerMood(player,day).dissatisfied)return '現在の不満はありません';
  if(kind==='challenge'&&playerMood(player,day).driveDays)return 'すでに奮起しています';
  return '';
}
const trait=(player,key)=>player.pers?.[key]??50;
export const motivationGain=(player,amount)=>Math.round(amount*(.65+(trait(player,'coop')+trait(player,'work'))/300));
export const listenRelief=player=>Math.round(15+trait(player,'coop')*.3);
export const challengeChance=player=>20+Math.round((trait(player,'clutch')+trait(player,'work'))/8);
export function instructionReason(player,day) {
  if(player?.play.conversion)return 'コンバート指導中です';
  return player?.play.cond.instruction?.until>day?'個別指導中です':'';
}
export function applyMoodAction(player,kind,day,roll=100) {
  const reason=moodActionReason(player,kind,day);
  if(reason)throw new Error(reason);
  const cond=player.play.cond;
  if(kind==='meeting'){
    cond.morale=clamp(cond.morale+motivationGain(player,20));
    cond.form=Math.min(3,cond.form+2);
    cond.meetUntil=day+MEETING_COOLDOWN;
  }else if(kind==='listen'){
    const [{key}]=playerMood(player,day).concerns;
    cond.concerns[key]=clamp(cond.concerns[key]-listenRelief(player));
    cond.morale=clamp(cond.morale+motivationGain(player,5));
  }else if(kind==='challenge'){
    const reverses=playerMood(player,day).dissatisfied>0&&roll<challengeChance(player);
    cond.driveUntil=day+7;
    cond.morale=reverses?Math.max(cond.morale,90):clamp(cond.morale+motivationGain(player,5));
    if(reverses){
      cond.concerns.playingTime=Math.floor(cond.concerns.playingTime/2);
      cond.concerns.workload=Math.floor(cond.concerns.workload/2);
    }
    return reverses;
  }
}
export const FMGR_MAX=3; // 女性マネージャーは最大3人（SHO 2026-12-06 B55）
export const FMGR_BOOST=[0,3,6,9]; // 人数別の「全選手のやる気への下駄」（0〜100の点。直線。SHO 2026-12-06 案B）
export const fmgrBoost=n=>FMGR_BOOST[Math.max(0,Math.min(FMGR_MAX,Math.trunc(Number(n))||0))];
// 下駄は保存値（cond.morale）を変えず、読むときだけ足す。払えない月は効果停止（グラウンド効果と同じ finance.active の判定）。
export const fmgrBoostOf=state=>state.club.finance?.active===false?0:fmgrBoost(state.club.fmgr?.n??0);
export function reviewPlayerMood(player,day,{teamPlayed,minutes}) { // 保存値の更新。女性マネージャーの下駄は含めない（読むときだけ足す）
  const cond=player.play.cond;
  const concerns=cond.concerns??=emptyConcerns();
  if(teamPlayed){
    const required=player.grade===1&&player.pers.amb<60?15:25;
    if(minutes>=required){
      concerns.missedWeeks=0;
      concerns.playingTime=clamp(concerns.playingTime-Math.round(6+trait(player,'coop')*.12));
    }else{
      concerns.missedWeeks=Math.min(2,concerns.missedWeeks+1);
      if(concerns.missedWeeks===2)concerns.playingTime=clamp(concerns.playingTime+Math.round(2+trait(player,'amb')*.12));
    }
  }else concerns.missedWeeks=0;
  concerns.workload=clamp(concerns.workload+(cond.fatigue>=70?Math.round(20-trait(player,'stab')*.16):cond.fatigue<=35?-Math.round(6+trait(player,'stab')*.12):cond.fatigue<55?-5:0));
  const {dissatisfied,motivation}=playerMood(player,day);
  const drift=Math.sign(50-motivation)*Math.min(trait(player,'stab')>=60?1:trait(player,'stab')<40?3:2,Math.abs(50-motivation));
  cond.morale=clamp(motivation+drift-Math.floor(dissatisfied/(15+trait(player,'stab')/5)));
}
export const MOOD_TRAIN=.008; // 士気 1 点あたりの練習の効きの増減（調整: docs/design/gd-balance-2026-11-29.md）
export function moodTrainingFactor(player,day,boost=0) {
  const {motivation,dissatisfied,driveDays}=playerMood(player,day,boost);
  return (1+(motivation-50)*MOOD_TRAIN-dissatisfied*.001)*(driveDays>0?1.2:1);
}
export function moodMatchFactor(player,boost=0) {
  const {motivation,dissatisfied}=playerMood(player,0,boost);
  return 1+(motivation-50)*.001-dissatisfied*.0005;
}
export const moodAffectsAbility=index=>matchAbilities.has(index);

export function validPlayerMood(cond) {
  const valid=n=>Number.isInteger(n)&&n>=0&&n<=100;
  const concerns=cond?.concerns;
  return !!cond&&valid(cond.morale)&&(concerns===undefined||!!concerns&&valid(concerns.playingTime)&&valid(concerns.workload)&&
    Number.isInteger(concerns.missedWeeks)&&concerns.missedWeeks>=0&&concerns.missedWeeks<=2)&&
    (cond.instruction===undefined||!!cond.instruction&&Number.isInteger(cond.instruction.ability)&&cond.instruction.ability>=0&&cond.instruction.ability<32&&Number.isSafeInteger(cond.instruction.until)&&cond.instruction.until>=0)&&
    (cond.driveUntil===undefined||Number.isSafeInteger(cond.driveUntil)&&cond.driveUntil>=0);
}
