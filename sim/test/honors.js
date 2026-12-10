// B81 実績の棚・世代の名前・歴代。記録から毎回同じ結果になる（保存項目は足さない・古いセーブでも続けられる）。
// 特定のシードに頼らず、状態を直接作る（年度の通しは全試合を勝ちにした固定の入力）。
import assert from 'node:assert/strict';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {createSeason,isOwnMatch} from '../competitions.js';
import {startNextSeason} from '../seasonTransition.js';
import {serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {achievements,generations,yearHonors,generationName,scorerOf,stairsOf,STAIRS} from '../honors.js';
import {finishYear} from './seasonTransition.js';

assert.equal(SCHEMA_VERSION,28);
const base=startNextSeason(finishYear(createSeason(newGame(100021))));
const Y=2026,json=s=>JSON.stringify(s);

// 1. 計算は状態を変えず、毎回同じ（保存して読み直しても同じ）
{
  const before=json(base);
  const a=[achievements(base),generations(base)],b=[achievements(structuredClone(base)),generations(structuredClone(base))];
  assert.equal(json(base),before);assert.deepEqual(a,b);
  const again=deserialize(serialize(base));assert.deepEqual([achievements(again),generations(again)],a);
  assert.deepEqual(checkState(base),[]);
}
// 2. 記録が空の新規ゲーム: 棚はすべて未達成、歴代は空
{
  const s=newGame(41),acs=achievements(s);
  assert.ok(acs.every(x=>!x.done&&x.years.length===0));assert.deepEqual(generations(s),[]);assert.equal(yearHonors(s,Y),null);
}
// 3. 年度の顔ぶれ: 10番は背番号の記録から。得点王は記録が無ければ null、いちばんは 主将→10番 の順に決まる
const h0=yearHonors(base,Y);
{
  assert.equal(h0.year,Y);assert.equal(h0.scorer,null);
  const no10=base.archive.numbers[Y]?.[10];assert.equal(h0.no10,no10??null);
  assert.equal(h0.star,h0.captain??h0.no10??null);
  if(h0.star)assert.equal(generationName(base,h0),`${base.persons[h0.star].name[0]}世代`);else assert.equal(generationName(base,h0),null);
}
// 4. 得点王: 公式戦（自校）の記録の得点から。2人の合計で上回った方がいちばん。世代の名は姓
const own=base.ownSchool,m=Object.values(base.matches).find(x=>isOwnMatch(base,x)&&x.res&&base.comps[x.comp]?.profile&&base.comps[x.comp].season===Y);
assert.ok(m);
const withGoals=(s,list)=>{ // list: [[選手番号 0..10, 得点数]]。自校側の得点として記録の形で直接足す
  const x=structuredClone(s),mm=x.matches[m.id],side=0; // 自校は試合の中で常にチーム0（アウェイでも同じ）
  const ids=[...Object.keys(x.persons)].filter(id=>x.persons[id].school===own).sort().slice(0,11);
  const team={players:ids.map(id=>({id})),bench:[]},ev=[];
  list.forEach(([slot,n])=>{for(let i=0;i<n;i++)ev.push([100+ev.length,1,side,slot,-1,0]);});
  mm.own={input:{lineups:[team,{players:[],bench:[]}],rules:{half:40,et:0}},sum:{ev}};
  return {x,ids};
};
{
  const {x,ids}=withGoals(base,[[9,2],[4,1]]);
  assert.deepEqual(scorerOf(x,Y),{id:ids[9],g:2});
  const h=yearHonors(x,Y);assert.equal(h.star,ids[9]);assert.equal(generationName(x,h),`${x.persons[ids[9]].name[0]}世代`);
  assert.equal(generations(x)[0].name,generationName(x,h));
  // 同点は id の小さい方
  const t=withGoals(base,[[9,1],[4,1]]);assert.equal(scorerOf(t.x,Y).id,[t.ids[9],t.ids[4]].sort()[0]);
}
// 5. 棚: 県大会優勝・県三冠・全国は大会の記録から。年度は昇順で重複なし。三冠は県優勝の部分集合
{
  const x=structuredClone(base);
  for(const c of Object.values(x.comps))if(c.season===Y&&c.profile&&['interhigh','championship'].includes(c.code)){c.champion=x.ownSchool;if(!c.teams.includes(x.ownSchool))c.teams.push(x.ownSchool);}
  for(const r of x.archive.records[`season:${Y}`].competitions)if(x.comps[r.id]?.kind==='league'){r.rank=1;if(!x.comps[r.id].teams.includes(x.ownSchool))x.comps[r.id].teams.push(x.ownSchool);}
  const a=Object.fromEntries(achievements(x).map(v=>[v.id,v]));
  assert.ok(a.prefTitle.done&&a.prefTitle.years.includes(Y));assert.ok(a.triple.years.includes(Y));
  for(const v of Object.values(a))assert.deepEqual(v.years,[...new Set(v.years)].sort((p,q)=>p-q));
  for(const y of a.triple.years)assert.ok(a.prefTitle.years.includes(y));
  // 総体だけ優勝なら三冠にならない
  const y2=structuredClone(x);for(const c of Object.values(y2.comps))if(c.season===Y&&c.code==='championship')c.champion='other';
  assert.ok(!achievements(y2).find(v=>v.id==='triple').years.includes(Y));
}
// 6. 棚: プロ輩出・代表輩出は卒業生の記録から（卒業年度）。古いセーブ（卒業生・背番号の記録なし）でも落ちない
{
  const x=structuredClone(base);x.archive.alumni={
    [Object.keys(x.persons)[0]]:{grad:{year:2026,score:90,rank:'A',role:'professionalFootball',nr:20},cur:{age:20,lv:3,nt:0,score:90,role:'professionalFootball',year:2026},log:[]},
    [Object.keys(x.persons)[1]]:{grad:{year:2027,score:70,rank:'B',role:'universityFootball',nr:900},cur:{age:20,lv:1,nt:1,score:70,role:'universityFootball',year:2027},log:[]}};
  const a=Object.fromEntries(achievements(x).map(v=>[v.id,v]));
  assert.deepEqual(a.pro.years,[2026]);assert.equal(a.pro.persons.length,1);assert.deepEqual(a.nt.years,[2027]);assert.equal(a.nt.persons.length,1);
  const old=structuredClone(base);delete old.archive.alumni;old.archive.numbers={};
  assert.doesNotThrow(()=>{achievements(old);generations(old);});
  assert.ok(achievements(old).every(v=>v.id!=='pro'||!v.done));
}

// 7. 長い階段（SHO 2026-12-10）: 達成なし・飛び級・最初から最上位・全部・古いセーブ
{
  const fresh=()=>{const x=createSeason(newGame(41));x.archive.records={};for(const c of Object.values(x.comps))c.champion=undefined;x.schools[x.ownSchool].tier=2;return x;};
  const addCup=(x,code,round,champ)=>{const id=`t-${code}`;x.comps[id]={id,code,name:id,kind:'cup',season:2026,profile:true,teams:[x.ownSchool,'x'],status:'playing',plan:{days:[0,1,2,3,4,5]},champion:champ?x.ownSchool:undefined};
    x.matches[`m-${id}-${round}`]={id:`m-${id}-${round}`,comp:id,round,day:1,home:x.ownSchool,away:'x'};};
  // 達成なし: 現在の段は先頭（県リーグ昇格）、達成 0
  { const x=fresh(),before=json(x),a=stairsOf(x);
    assert.deepEqual(a.steps.map(v=>v.id),STAIRS.map(v=>v.id));assert.equal(a.current,'up');assert.equal(a.doneCount,0);assert.ok(a.steps.every(v=>!v.done&&v.years.length===0));
    assert.equal(json(x),before);assert.deepEqual(stairsOf(structuredClone(x)),a); }
  // 昇格の記録が一度でもあれば達成（県リーグは上位から降りても消えない）
  { const x=fresh();x.archive.records['league:2026']={from:'K5',rank:1,to:'K4',move:'up'};x.archive.records['league:2027']={from:'K4',rank:10,to:'K5',move:'down'};
    const a=stairsOf(x);assert.deepEqual(a.steps[0].years,[2026]);assert.equal(a.current,'p8'); }
  // 最初から最上位（tier 0・昇格の記録なし）と、県リーグの段が無い県（tier なし）は、昇格の段を飛ばす（達成扱い・年度なし）
  for(const t of [0,undefined]){const x=fresh();x.schools[x.ownSchool].tier=t;const a=stairsOf(x);
    assert.ok(a.steps[0].skipped&&a.steps[0].done&&a.steps[0].years.length===0);assert.equal(a.current,'p8');assert.equal(a.doneCount,1);}
  // 飛び級: 県の記録なしで全国の準々決勝（R=6 の4回戦）に出た → 全国・全国8強は達成、下の段（昇格・県8強・県4強）も達成、現在は全国制覇
  { const x=fresh();addCup(x,'interhighNational',4,false);const a=stairsOf(x),d=Object.fromEntries(a.steps.map(v=>[v.id,v]));
    assert.ok(d.nat.done&&d.n8.done&&d.up.done&&d.p8.done&&d.p4.done&&!d.nWin.done);assert.deepEqual(d.n8.years,[2026]);assert.deepEqual(d.p8.years,[]);assert.equal(a.current,'nWin'); }
  // 県の4強（選手権予選の準決勝＝5回戦）: 県8強・4強は達成、全国はまだ。総体予選でも同じ
  for(const code of ['championship','interhigh']){const x=fresh();addCup(x,code,5,false);const a=stairsOf(x);
    assert.deepEqual(a.steps.filter(v=>v.done).map(v=>v.id),['up','p8','p4']);assert.equal(a.current,'nat');}
  // 県の2回戦止まりでは県8強にならない
  { const x=fresh();addCup(x,'championship',2,false);assert.equal(stairsOf(x).current,'up'); }
  // 全国選手権で優勝: 全段達成、現在の段は null
  { const x=fresh();addCup(x,'national',6,true);const a=stairsOf(x);assert.equal(a.current,null);assert.equal(a.doneCount,6);assert.equal(a.currentLabel,null); }
  // 古いセーブ（年度の記録・大会・段の項目が無い）でも落ちない
  { const x=fresh();delete x.archive.records;x.comps={};delete x.schools[x.ownSchool].tier;assert.doesNotThrow(()=>stairsOf(x));
    const y=deserialize(serialize(base));assert.deepEqual(stairsOf(y),stairsOf(base));assert.doesNotThrow(()=>stairsOf(structuredClone(base)));
    const z=structuredClone(base);delete z.archive;z.archive={seasons:[],records:{},numbers:{},alumni:{}};assert.doesNotThrow(()=>stairsOf(z)); }
}
console.log('OK honors（実績の棚・世代・歴代）');
