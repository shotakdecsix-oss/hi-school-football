import {AB,NAB} from '../engine/abil.js';
import {randomInt,PURPOSE} from './rng.js';

// ゲーム用の世界共通尺度。生成時の項目の相関と、高校年代の母集団を扱う。
const clamp=n=>Math.max(10,Math.min(200,Math.round(n)));
const technical=['PAS','LNG','TRP','DRI','SHT','CRS','HED','TCK','MRK','SET'];
const mental=['DEC','VIS','OFF','POS','ANT','CMP','CON'];
const physical=['SPD','ACC','AGI','STM','STR','JMP','BAL'];
const temper=['WRK','AGG','LDR'];
const goalkeeping=['GKR','GKC','GK1','GKH','GKD'];
const keys=Object.keys(AB);
const groups=[technical,mental,physical,temper,goalkeeping];
const pace=['SPD','ACC','AGI'],power=['STR','JMP','BAL'];
const specialties=[['PAS','TRP','VIS'],['DRI','ACC','AGI'],['SHT','OFF','CMP'],
  ['TCK','MRK','POS'],['SPD','ACC'],['STR','JMP','HED'],['SET','CRS','LNG']];
export const EXPERIENCE_LABELS={beginner:'高校から本格的に競技を始めた',school:'小中学校の部活動で経験を積んだ',academy:'クラブで継続して指導を受けた'};

function cohortTier(roll,level) {
  const thresholds=Array.isArray(level)?level:level==='strong'?[3,22,83,98.5]:level==='standard'?[12,65,95,99.5]:
    level==='pool'?[16,73,95,99.5]:[28,86,98,99.8];
  const tier=thresholds.findIndex(n=>roll<n);
  return tier<0?4:tier;
}
// 上位の絞り（2026-12-19 SHO）: 能力の値が PIVOT を超えた分を SLOPE 倍にする。素質層・特技・学年加算の積み上がりで上位が出すぎるのを抑え、下位は変えない。
// 測定用に tools から値を差し替えられる（ゲーム本体は書き換えない）。SLOPE=1 で従来と同じ。
export const YOUTH_SOFT={pivot:58,slope:0.6,ceil:20}; // ceil: 伸びしろ（潜在）の一律の下げ幅。練習の伸びの式（room）は変えず、潜在を下げて伸びが頭打ちになるようにする
export const YOUTH_SPREAD={noise:8,spikePermille:12,spikeMin:30,spikeMax:80};
const soften=v=>v>YOUTH_SOFT.pivot?YOUTH_SOFT.pivot+(v-YOUTH_SOFT.pivot)*YOUTH_SOFT.slope:v;
export function generateYouthAbility(seed,id,role,grade,important,level='weak',shift=0,soft=false,spread=0) {
  const r=(field,min,max)=>randomInt(seed,PURPOSE.youthProfile,id,field,min,max);
  const tier=cohortTier(r(0,0,9999)/100,level);
  const experience=tier===0?'beginner':tier<=1?'school':'academy';
  const maturity=['early','normal','late'][r(1,0,2)];
  const talentRoll=r(2,0,9999),talent=talentRoll>=9990?4:talentRoll>=9850?3:talentRoll>=8500?2:talentRoll>=4500?1:0;
  const specialty=role==='GK'?goalkeeping.filter((_,i)=>i===r(3,0,4)):specialties[r(3,0,specialties.length-1)];
  const offset=groups.map((_,i)=>r(20+i,-9,9));
  const core=[23,39,55,71,84][tier]+r(4,-7,7)-shift; // shift: 開始時の部員を下げる（弱小スタート）
  const ceilingCore=[72,95,119,146,170][talent]+r(5,-9,9)-(soft?YOUTH_SOFT.ceil:0);
  const maturation=maturity==='early'?9:maturity==='late'?-8:0;
  const naturalPace=r(6,-18,20),naturalPower=r(7,-15,18);
  const ab=keys.map((key,i)=>{
    if(i>=AB.GKR&&role!=='GK')return r(100+i,10,24);
    const group=groups.findIndex(g=>g.includes(key));
    const useful=important.includes(key),gift=specialty.includes(key);
    let value=core+offset[group]+r(100+i,-11,11)+(useful?12:0)+(gift?r(200+i,23,40):0);
    if(technical.includes(key)||goalkeeping.includes(key))value+=(grade-1)*5;
    if(mental.includes(key))value+=-5+(grade-1)*6;
    if(physical.includes(key)){
      value+=maturation+(grade-1)*(maturity==='late'?11:6)+15;
      if(pace.includes(key))value+=naturalPace;
      if(power.includes(key))value+=naturalPower;
    }
    if(temper.includes(key))value=r(300+i,35,155);
    else if(soft)value=soften(value); // 高校モードの生成だけ（成功モードなど他のモードは従来のまま）
    // spread（0〜1。弱小校の勧誘候補だけ）: 項目ごとのばらつきを広げ、まれに1項目だけ飛び抜ける。
    if(spread>0&&!temper.includes(key)){
      const noise=Math.round(YOUTH_SPREAD.noise*spread);
      value=clamp(value+r(600+i,-noise,noise));
      if(r(700+i,0,999)<YOUTH_SPREAD.spikePermille*spread)value+=r(800+i,YOUTH_SPREAD.spikeMin,YOUTH_SPREAD.spikeMax);
    }
    return clamp(value);
  });
  // 低い総合力でも、稀に世界の尺度で突出した一芸を持つ。
  if(r(8,0,9999)>=9850){
    const candidates=role==='GK'?goalkeeping:[...pace,...power];
    const key=candidates[r(9,0,candidates.length-1)];
    ab[AB[key]]=Math.max(ab[AB[key]],r(10,130,165));
  }
  const ceiling=keys.map((key,i)=>{
    if(i>=AB.GKR&&role!=='GK')return ab[i];
    const personal=ceilingCore+r(400+i,-17,17)+(important.includes(key)?12:0)+(specialty.includes(key)?20:0);
    const room=temper.includes(key)?r(500+i,4,18):physical.includes(key)?r(500+i,8,22):r(500+i,12,25);
    return clamp(Math.max(ab[i]+room,personal));
  });
  const potential=important.reduce((n,key)=>n+ceiling[AB[key]],0)/important.length;
  return {ab,pot:Math.round(potential),growth:maturity,development:{ceiling,experience,maturity}};
}
export function ensureDevelopment(state,p) {
  if(p.play.development)return;
  const ceiling=p.play.ab.map((value,i)=>Math.min(200,Math.max(value,p.pot+
    randomInt(state.meta.seed,PURPOSE.youthLegacy,p.id,i,-20,20))));
  p.play.development={ceiling,experience:'legacy',maturity:p.growth};
}
export function abilityCeiling(p,i) {
  return Math.max(p.play.ab[i],p.play.development?.ceiling[i]??p.pot);
}
export function developmentRate(p,i) {
  if(!p.play.development)return p.growth==='early'?[1.2,1,.8][p.grade-1]:p.growth==='late'?[.8,1,1.2][p.grade-1]:1;
  const key=keys[i],{maturity,experience}=p.play.development;
  const grade=p.grade??1;
  if(physical.includes(key))return (maturity==='early'?[1.35,.85,.55]:maturity==='late'?[.75,1.3,1.5]:[1.1,1.1,.9])[grade-1];
  if(mental.includes(key))return [.8,1.05,1.25][grade-1];
  if(temper.includes(key))return .45;
  return experience==='beginner'?1.2:1;
}
export function validDevelopment(value,abilities) {
  return value===undefined||value!==null&&typeof value==='object'&&!Array.isArray(value)&&
    ['beginner','school','academy','legacy'].includes(value.experience)&&['early','normal','late'].includes(value.maturity)&&
    Array.isArray(value.ceiling)&&value.ceiling.length===NAB&&value.ceiling.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=200&&n>=abilities?.[i]);
}
