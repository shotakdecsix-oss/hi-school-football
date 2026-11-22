// B案: 初期50/45/5%で0/1/2個。月次の発現は人物単位の固定乱数で判定する。
// engine/へは既存のtraits入力を使う。演出キューや得点だけからプレーを推定しない。
import {AB} from '../engine/abil.js';
import {TRAITS,MAX_TRAITS} from '../data/traits.js';
import {randomInt,PURPOSE} from './rng.js';
import {calendar} from './clock.js';

const IDS=new Set(TRAITS.map(t=>t.id));
const MENUS=['basic','pass','shoot','defense','physical','running','setplay','tactics','scrimmage','camp'];
export const NEGATIVE_TRAITS=['hold_ball','big_stage_weak'];
const CONFLICTS=[['one_touch','hold_ball'],['big_stage','big_stage_weak']];
export const TRAIT_REASONS={basic:'基礎技術の練習経験',pass:'パス回しの練習経験',shoot:'シュート練習の経験',
  defense:'守備組織の練習経験',physical:'フィジカル練習の経験',running:'走り込みの経験',setplay:'セットプレー練習の経験',
  tactics:'戦術練習の経験',scrimmage:'紅白戦の経験',camp:'夏合宿の練習経験'};
const monthOf=day=>{const c=calendar(day);return c.year*12+c.month-1;};
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export const compatibleTrait=(ids,id)=>!ids.includes(id)&&!CONFLICTS.some(pair=>pair.includes(id)&&pair.some(t=>ids.includes(t)));
export function validTraits(ids) {
  return ids===undefined||Array.isArray(ids)&&ids.length<=MAX_TRAITS&&new Set(ids).size===ids.length&&
    ids.every(id=>IDS.has(id))&&!CONFLICTS.some(pair=>pair.every(id=>ids.includes(id)));
}

// 能力は保存側と同じ10倍整数。低い学校でも相対的な持ち味が候補になる。
function candidates(profile,pos) {
  const {ab,body={},pers={}}=profile,keeper=pos==='GK';
  const avg=keys=>keys.reduce((s,k)=>s+ab[AB[k]],0)/keys.length;
  const mean=ab.slice(0,27).reduce((s,n)=>s+n,0)/27;
  const on=(id,ok,weight,menus)=>({id,ok,weight,menus});
  const clutch=pers.clutch??50,coop=pers.coop??50;
  return [
    on('run_behind',!keeper&&['FW','LW','RW','AM'].includes(pos),Math.max(5,Math.round(avg(['OFF','ACC'])/3)),['running','scrimmage']),
    on('long_shot',!keeper&&['DM','CM','AM','LW','RW','FW'].includes(pos),Math.max(5,Math.round(avg(['SHT','LNG'])/4)),['shoot','scrimmage']),
    on('one_touch',!keeper,Math.max(5,Math.round(avg(['PAS','TRP','DEC'])/3)),['pass','tactics','scrimmage']),
    on('hold_ball',!keeper,Math.max(5,Math.round(avg(['DRI','BAL'])/3)),['basic','scrimmage']),
    on('cut_in',!keeper&&['LB','RB','LW','RW','AM'].includes(pos),Math.max(5,Math.round(avg(['DRI','ACC'])/3)),['basic','scrimmage']),
    on('long_feed',ab[AB.LNG]>=Math.max(65,mean+8),20,['pass','tactics']),
    on('free_kick',!keeper&&ab[AB.SET]>=Math.max(65,mean+8),15,['setplay']),
    on('pk_master',!keeper&&avg(['SHT','CMP'])>=Math.max(65,mean+8),12,['shoot','setplay']),
    on('long_throw',!keeper&&body.h>=175&&ab[AB.STR]>=65,12,['physical','setplay']),
    on('clutch',clutch>=50,Math.max(5,clutch-20),['scrimmage','tactics']),
    on('late_hero',true,Math.max(5,Math.round(avg(['STM','CON'])/4)),['running','scrimmage']),
    on('big_stage',clutch>=50,Math.max(5,clutch-25),['scrimmage','tactics']),
    on('big_stage_weak',true,Math.max(5,80-clutch),['scrimmage','tactics']),
    on('inspire',coop>=50&&ab[AB.LDR]>=mean,Math.max(5,Math.round(ab[AB.LDR]/3)),['tactics','defense']),
    on('body_block',!keeper&&['CB','LB','RB','DM'].includes(pos),Math.max(5,Math.round(avg(['TCK','ANT','AGG'])/3)),['defense','physical']),
  ].filter(c=>c.ok);
}
function pick(seed,id,field,pool) {
  const negative=randomInt(seed,PURPOSE.traitKind,id,field,0,99)<20;
  const preferred=pool.filter(c=>NEGATIVE_TRAITS.includes(c.id)===negative),choices=preferred.length?preferred:pool;
  if(!choices.length)return null;
  let n=randomInt(seed,PURPOSE.traitPick,id,field,0,choices.reduce((s,c)=>s+c.weight,0)-1);
  for(const c of choices){n-=c.weight;if(n<0)return c;}
  return null;
}
export function initialTraits(seed,id,pos,profile) {
  const roll=randomInt(seed,PURPOSE.traitCount,id,0,0,99),count=roll<50?0:roll<95?1:2,ids=[];
  for(let i=0;i<count;i++){
    const chosen=pick(seed,id,i,candidates(profile,pos).filter(c=>compatibleTrait(ids,c.id)));
    if(chosen)ids.push(chosen.id);
  }
  return ids;
}
// 簡易校も同じ初期特性ルールを使う。年度ごとの固定素材で、再生時に引き直さない。
export function opponentTraits(seed,id,pos,abilities) {
  const pers=Object.fromEntries(['clutch','coop'].map((key,i)=>[key,randomInt(seed,PURPOSE.personality,id,200+i,30,70)]));
  const body={h:randomInt(seed,PURPOSE.body,id,200,165,185)};
  return initialTraits(seed,id,pos,{ab:abilities.map(n=>Math.round(n*10)),pers,body});
}
export function ensureTraitProgress(player,day) {
  return player.play.traitProgress??={version:1,startDay:day,lastTrainingDay:day-1,lastMonth:monthOf(day)-1,
    practice:{},matchTicks:0,matchDay:-1,dayTicks:0,matchIds:[],history:[]};
}
export function startTraitLearning(player,day) {
  delete player.play.traitProgress;return ensureTraitProgress(player,day);
}
export function recordTraitTraining(player,parts,day) {
  const xp=ensureTraitProgress(player,day);if(day<=xp.lastTrainingDay)return;
  for(const part of parts)if(MENUS.includes(part.menu))xp.practice[part.menu]=Math.min(2400,(xp.practice[part.menu]||0)+1);
  xp.lastTrainingDay=day;
}
export function recordTraitMatch(player,matchId,ticks,day) {
  if(ticks<=0)return;
  const xp=ensureTraitProgress(player,day);if(day<xp.matchDay)return;
  if(day!==xp.matchDay){xp.matchDay=day;xp.dayTicks=0;xp.matchIds=[];}
  const key=String(matchId);if(xp.matchIds.includes(key))return;
  xp.matchIds.push(key);
  const credit=Math.max(0,Math.min(ticks,108000-xp.dayTicks));
  xp.dayTicks+=credit;xp.matchTicks=Math.min(1000000000,xp.matchTicks+credit);
}
const primary=p=>Object.keys(p.play.pos).reduce((best,pos)=>p.play.pos[pos]>p.play.pos[best]?pos:best,p.play.mainPosition||'GK');
// 1人につき月1回・最大1個。候補の数が多くても抽選回数は増えない。
export const TRAIT_MONTHLY_CHANCE=20; // 1000分率。B案の年間約2割を固定参加モデルで照合。
export function reviewTraitMonth(state,from,to) {
  const month=monthOf(from),gains=[];
  for(const id of state.schools[state.ownSchool].roster){
    const p=state.persons[id];if(p.status!=='student'||p.life.now.role==='retired-player')continue;
    const xp=ensureTraitProgress(p,to);if(xp.lastMonth>=month||monthOf(xp.startDay)>month)continue;
    xp.lastMonth=month;
    const ids=p.play.traits||[];if(ids.length>=MAX_TRAITS)continue;
    const pool=candidates({ab:p.play.ab,body:p.play.body,pers:p.pers},primary(p)).filter(c=>{
      const halves=c.menus.reduce((s,m)=>s+(xp.practice[m]||0),0)+(xp.practice.camp||0);
      return compatibleTrait(ids,c.id)&&((halves>=24&&xp.matchTicks>=108000)||halves>=80);
    });
    if(!pool.length||randomInt(state.meta.seed,PURPOSE.traitEmerge,id,month,0,999)>=TRAIT_MONTHLY_CHANCE)continue;
    const chosen=pick(state.meta.seed,id,month*10,pool);if(!chosen)continue;
    p.play.traits=[...ids,chosen.id];
    const reason=chosen.menus.slice().sort((a,b)=>(xp.practice[b]||0)-(xp.practice[a]||0)).find(m=>xp.practice[m]>0)||'camp';
    const entry={trait:chosen.id,day:to,reason};xp.history.push(entry);
    gains.push({id,...entry});
  }
  return gains;
}
export function validTraitProgress(x,traits,day) {
  if(x===undefined)return true;
  if(!integer(day,0,3652500))return false;
  return object(x)&&x.version===1&&integer(x.startDay,0,day)&&integer(x.lastTrainingDay,x.startDay-1,day)&&
    integer(x.lastMonth,monthOf(x.startDay)-1,monthOf(day))&&object(x.practice)&&
    Object.entries(x.practice).every(([k,n])=>MENUS.includes(k)&&integer(n,0,2400))&&integer(x.matchTicks,0,1000000000)&&
    integer(x.matchDay,-1,day)&&integer(x.dayTicks,0,108000)&&Array.isArray(x.matchIds)&&
    x.matchIds.every(k=>typeof k==='string'&&k.length>0&&k.length<=120)&&new Set(x.matchIds).size===x.matchIds.length&&
    Array.isArray(x.history)&&x.history.length<=MAX_TRAITS&&new Set(x.history.map(e=>e?.trait)).size===x.history.length&&
    x.history.every((e,i,a)=>object(e)&&IDS.has(e.trait)&&(traits||[]).includes(e.trait)&&integer(e.day,x.startDay,day)&&
      (!i||e.day>=a[i-1].day)&&Object.hasOwn(TRAIT_REASONS,e.reason));
}
export function validTraitGains(list,persons,from,to) {
  return list===undefined||Array.isArray(list)&&new Set(list.map(e=>e?.id)).size===list.length&&list.every(e=>
    object(e)&&persons[e.id]?.play&&IDS.has(e.trait)&&integer(e.day,from,to)&&Object.hasOwn(TRAIT_REASONS,e.reason));
}
