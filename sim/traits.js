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
const MID=['DM','CM','AM'], FRONT=['LW','RW','FW'], WIDE=['LB','RB','LW','RW'];
const NEW_TRAITS = [
  {id:'playmaker', positions:MID, abilities:['VIS','PAS','DEC'], menus:['pass','tactics']},
  {id:'link_up', positions:[...MID,...FRONT], abilities:['PAS','TRP','DEC'], menus:['pass','scrimmage']},
  {id:'target_man', positions:['FW'], abilities:['STR','HED','TRP'], menus:['physical','basic']},
  {id:'finisher', positions:['AM',...FRONT], abilities:['SHT','OFF','CMP'], menus:['shoot']},
  {id:'overlap', positions:['LB','RB'], abilities:['WRK','ACC','CRS'], menus:['running','tactics']},
  {id:'switch_play', positions:[...MID,...WIDE], abilities:['LNG','VIS'], menus:['pass']},
  {id:'press_resist', positions:MID, abilities:['TRP','BAL','CMP'], menus:['basic','scrimmage']},
  {id:'second_ball', positions:[...MID,...FRONT], abilities:['ANT','DEC','ACC'], menus:['scrimmage','basic']},
  {id:'captain', abilities:['LDR'], menus:['tactics','scrimmage']},
];
const NEW_IDS = new Set(NEW_TRAITS.map(t=>t.id));
export const isNewTrait = id => NEW_IDS.has(id);
export const NEW_TRAIT_ENTRY_CHANCE = 50;
export const NEW_TRAIT_MONTHLY_CHANCE = 35; // 1000分率
export const TRAIT_REASONS={basic:'基礎技術の練習経験',pass:'パス回しの練習経験',shoot:'シュート練習の経験',
  defense:'守備組織の練習経験',physical:'フィジカル練習の経験',running:'走り込みの経験',setplay:'セットプレー練習の経験',
  tactics:'戦術練習の経験',scrimmage:'紅白戦の経験',camp:'合宿の練習経験',admission:'入部時からの持ち味',arc:'先輩から受け継いだ',event:'兆しをつかんだ'};
const monthOf=day=>{const c=calendar(day);return c.year*12+c.month-1;};
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export const compatibleTrait=(ids,id)=>!ids.includes(id)&&!CONFLICTS.some(pair=>pair.includes(id)&&pair.some(t=>ids.includes(t)));
export function validTraits(ids) {
  return ids===undefined||Array.isArray(ids)&&ids.length<=MAX_TRAITS&&new Set(ids).size===ids.length&&
    ids.every(id=>IDS.has(id))&&ids.filter(isNewTrait).length<=1&&!CONFLICTS.some(pair=>pair.every(id=>ids.includes(id)));
}

function weaponCandidates({ab,body={}}, keeper, mean) {
  const threshold = Math.max(65,mean+8);
  return [
    {id:'long_feed',gap:threshold-ab[AB.LNG],weight:20,menus:['pass','tactics']},
    {id:'free_kick',gap:threshold-ab[AB.SET],weight:15,menus:['setplay'],excluded:keeper},
    {id:'pk_master',gap:threshold-(ab[AB.SHT]+ab[AB.CMP])/2,weight:12,menus:['shoot','setplay'],excluded:keeper},
    {id:'long_throw',gap:65-ab[AB.STR],weight:12,menus:['physical','setplay'],excluded:keeper||!(body.h>=175)},
  ].filter(c=>!c.excluded);
}

export function futureWeaponTraits(player) {
  const {ab,body,traits=[]}=player.play;
  if(traits.length>=MAX_TRAITS)return [];
  const mean=ab.slice(0,27).reduce((sum,n)=>sum+n,0)/27;
  return weaponCandidates({ab,body},primary(player)==='GK',mean)
    .filter(c=>c.gap<=5&&!traits.includes(c.id)).map(c=>c.id);
}

function newCandidates(pos,{ab,pers={}}) {
  const mean=ab.slice(0,27).reduce((sum,n)=>sum+n,0)/27;
  return NEW_TRAITS.filter(c=>c.positions ? c.positions.includes(pos) : (pers.coop??50)>=58 && ab[AB.LDR]>=mean)
    .map(c=>({...c,weight:Math.max(1,Math.round(c.abilities.reduce((sum,k)=>sum+ab[AB[k]],0)/c.abilities.length))}));
}
function weightedTrait(seed,purpose,id,field,pool) {
  if(!pool.length)return null;
  let n=randomInt(seed,purpose,id,field,0,pool.reduce((sum,c)=>sum+c.weight,0)-1);
  for(const c of pool){n-=c.weight;if(n<0)return c;}
  return null;
}
function withNewTrait(ids,seed,id,pos,profile,chance) {
  if(ids.length>=MAX_TRAITS||ids.some(isNewTrait)||randomInt(seed,PURPOSE.comboTraitRoll,id,-1,0,999)>=chance)return ids;
  const trait=weightedTrait(seed,PURPOSE.comboTraitPick,id,-1,newCandidates(pos,profile));
  return trait ? [...ids,trait.id] : ids;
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
    ...weaponCandidates({ab,body},keeper,mean).map(c=>on(c.id,c.gap<=0,c.weight,c.menus)),
    on('clutch',clutch>=50,Math.max(5,clutch-20),['scrimmage','tactics']),
    on('late_hero',true,Math.max(5,Math.round(avg(['STM','CON'])/4)),['running','scrimmage']),
    on('big_stage',clutch>=50,Math.max(5,clutch-25),['scrimmage','tactics']),
    on('big_stage_weak',true,Math.max(5,80-clutch),['scrimmage','tactics']),
    on('inspire',coop>=50&&ab[AB.LDR]>=mean,Math.max(5,Math.round(ab[AB.LDR]/3)),['tactics','defense']),
    on('body_block',!keeper&&['CB','LB','RB','DM'].includes(pos),Math.max(5,Math.round(avg(['TCK','ANT','AGG'])/3)),['defense','physical']),
  ].filter(c=>c.ok);
}
// B79: 続きもの（sim/arcClub.js）が使う。練習の条件は reviewTraitMonth と同じ式。
const practicedWith=(xp,menus)=>{const halves=menus.reduce((s,m)=>s+(xp.practice[m]||0),0)+(xp.practice.camp||0);
  return (halves>=24&&xp.matchTicks>=108000)||halves>=80;};
// 特性ごとの練習メニュー（candidates の表と同じ）。条件をすべて満たす仮の人物で一度だけ作る。
const MENUS_OF=Object.fromEntries(['CM','FW','LW','CB'].flatMap(pos=>
  candidates({ab:Array(32).fill(100),body:{h:190},pers:{clutch:99,coop:99}},pos)).map(c=>[c.id,c.menus]));
export const traitHasMenus=id=>Object.hasOwn(MENUS_OF,id);
export function traitPracticed(player,id,day) {
  const xp=player.play.traitProgress;
  return !!xp&&traitHasMenus(id)&&monthOf(xp.startDay)<=monthOf(day)&&practicedWith(xp,MENUS_OF[id]);
}
// 練習の条件を満たした、その選手の従来の候補（壁を越える）。
export function practicedCandidates(player,day) {
  const xp=player.play.traitProgress;if(!xp)return [];
  return candidates({ab:player.play.ab,body:player.play.body,pers:player.pers},primary(player))
    .filter(c=>practicedWith(xp,c.menus)).map(c=>c.id);
}
export const traitGainedInMonth=(player,day)=>!!player.play.traitProgress?.history.some(e=>monthOf(e.day)===monthOf(day));
export function grantArcTrait(player,trait,day,reason='arc') {
  player.play.traits=[...(player.play.traits||[]),trait];
  ensureTraitProgress(player,day).history.push({trait,day,reason});
}
function pick(seed,id,field,pool) {
  const negative=randomInt(seed,PURPOSE.traitKind,id,field,0,99)<20;
  const preferred=pool.filter(c=>NEGATIVE_TRAITS.includes(c.id)===negative),choices=preferred.length?preferred:pool;
  return weightedTrait(seed,PURPOSE.traitPick,id,field,choices);
}
export function initialTraits(seed,id,pos,profile,entrant=false) {
  const roll=randomInt(seed,PURPOSE.traitCount,id,0,0,99),count=roll<50?0:roll<95?1:2,ids=[];
  for(let i=0;i<count;i++){
    const chosen=pick(seed,id,i,candidates(profile,pos).filter(c=>compatibleTrait(ids,c.id)));
    if(chosen)ids.push(chosen.id);
  }
  return entrant ? withNewTrait(ids,seed,id,pos,profile,NEW_TRAIT_ENTRY_CHANCE) : ids;
}
// 簡易校も同じ初期特性ルールを使う。年度ごとの固定素材で、再生時に引き直さない。
export function opponentTraits(seed,id,pos,abilities,experience) {
  const pers=Object.fromEntries(['clutch','coop'].map((key,i)=>[key,randomInt(seed,PURPOSE.personality,id,200+i,30,70)]));
  const body={h:randomInt(seed,PURPOSE.body,id,200,165,185)};
  const scaled=values=>values.map(n=>Math.round(n*10));
  const ids=initialTraits(seed,id,pos,{ab:scaled(abilities),pers,body});
  if(!experience)return ids;
  const chance=1000-Math.round((1000-NEW_TRAIT_ENTRY_CHANCE)*(1-NEW_TRAIT_MONTHLY_CHANCE/1000)**experience.months);
  return withNewTrait(ids,seed,id,pos,{ab:scaled(experience.abilities),pers,body},chance);
}
export function ensureTraitProgress(player,day) {
  return player.play.traitProgress??={version:1,startDay:day,lastTrainingDay:day-1,lastMonth:monthOf(day)-1,
    practice:{},matchTicks:0,matchDay:-1,dayTicks:0,matchIds:[],history:[]};
}
export function startTraitLearning(player,day) {
  delete player.play.traitProgress;return ensureTraitProgress(player,day);
}
export function recordTraitAdmission(player,day,seed) {
  if(player.grade!==1)return;
  const {ab,body}=player.play;
  player.play.traits=withNewTrait(player.play.traits||[],seed,player.id,primary(player),{ab,body,pers:player.pers},NEW_TRAIT_ENTRY_CHANCE);
  const trait=player.play.traits?.find(isNewTrait);
  if(!trait)return;
  const xp=ensureTraitProgress(player,day);
  if(!xp.history.some(e=>e.trait===trait))xp.history.push({trait,day,reason:'admission'});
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
// 候補が複数ある月は、対応する練習の累計が多い特性ほど選ばれやすい（SHO 2026-12-26。能力の重みは補助で最大2倍。抽選の確率は変えない）。
// 累計はメニュー1つあたりの平均（対応メニューが多い特性が有利にならないように）。合宿はどれにも足す。
function byPractice(pool,xp){
  const top=Math.max(1,...pool.map(c=>c.weight));
  return pool.map(c=>({...c,weight:Math.max(1,Math.round((c.menus.reduce((s,m)=>s+(xp.practice[m]||0),0)/c.menus.length+(xp.practice.camp||0))*(1+c.weight/top)*10))}));
}
// 選手の画面用: これから覚える可能性のある特性と、対応する練習の累計。条件は reviewTraitMonth と同じ。
export function traitOutlook(player){
  const ids=player.play.traits||[],xp=player.play.traitProgress;
  if(!xp||ids.length>=MAX_TRAITS)return [];
  const profile={ab:player.play.ab,body:player.play.body,pers:player.pers},pos=primary(player);
  const sum=c=>c.menus.reduce((s,m)=>s+(xp.practice[m]||0),0);
  const old=candidates(profile,pos).map(c=>{const count=sum(c)+(xp.practice.camp||0);return {id:c.id,menus:c.menus,count,ready:(count>=24&&xp.matchTicks>=108000)||count>=80};});
  const fresh=ids.some(isNewTrait)?[]:newCandidates(pos,profile).map(c=>({id:c.id,menus:c.menus,count:sum(c),ready:sum(c)>=24&&xp.matchTicks>=(c.id==='captain'?4:1)*108000}));
  return [...old,...fresh].filter(c=>compatibleTrait(ids,c.id)&&!NEGATIVE_TRAITS.includes(c.id)).sort((a,b)=>b.ready-a.ready||b.count-a.count||a.id.localeCompare(b.id));
}
// 1人につき月に最大1個。従来の発現を先に判定する。
export const TRAIT_MONTHLY_CHANCE=20; // 1000分率。B案の年間約2割を固定参加モデルで照合。
// oldChance: 続きもの（B79）がオンのときは呼び出し側が ARC.monthlyChance を渡す。続きもので特性を得た月は、その人は月の発現を見ない（1人月1個）。
export function reviewTraitMonth(state,from,to,newChance=NEW_TRAIT_MONTHLY_CHANCE,oldChance=TRAIT_MONTHLY_CHANCE) {
  const month=monthOf(from),gains=[];
  for(const id of state.schools[state.ownSchool].roster){
    const p=state.persons[id];if(p.status!=='student'||p.life.now.role==='retired-player')continue;
    const xp=ensureTraitProgress(p,to);if(xp.lastMonth>=month||monthOf(xp.startDay)>month)continue;
    xp.lastMonth=month;
    const ids=p.play.traits||[];if(ids.length>=MAX_TRAITS)continue;
    if(xp.history.some(e=>(e.reason==='arc'||e.reason==='event')&&monthOf(e.day)===month))continue;
    const profile={ab:p.play.ab,body:p.play.body,pers:p.pers},pos=primary(p);
    const pool=candidates(profile,pos).filter(c=>{
      const halves=c.menus.reduce((s,m)=>s+(xp.practice[m]||0),0)+(xp.practice.camp||0);
      return compatibleTrait(ids,c.id)&&((halves>=24&&xp.matchTicks>=108000)||halves>=80);
    });
    let chosen=pool.length&&randomInt(state.meta.seed,PURPOSE.traitEmerge,id,month,0,999)<oldChance
      ? pick(state.meta.seed,id,month*10,byPractice(pool,xp)) : null;
    if(!chosen&&!ids.some(isNewTrait)&&xp.matchTicks>=108000&&randomInt(state.meta.seed,PURPOSE.comboTraitRoll,id,month,0,999)<newChance){
      const newPool=newCandidates(pos,profile).filter(c=>
        (c.id!=='captain'||xp.matchTicks>=4*108000)&&c.menus.reduce((n,m)=>n+(xp.practice[m]||0),0)>=24);
      chosen=weightedTrait(state.meta.seed,PURPOSE.comboTraitPick,id,month,byPractice(newPool,xp));
    }
    if(!chosen)continue;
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
