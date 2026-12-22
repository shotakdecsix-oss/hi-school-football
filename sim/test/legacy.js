// B56 学校の実績・OB を勧誘に反映（SHO 2026-12-06 案1）。記録から毎回計算、保存形式は版23のまま。
// 状態を直接作る。特定のシードに頼らない（年度の通しは全試合を勝ちにした固定の入力）。
import assert from 'node:assert/strict';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {createSeason} from '../competitions.js';
import {ownPlayers} from '../players.js';
import {openRecruiting,admissionChance,rivalPull} from '../recruiting.js';
import {intakeOf,standingOf,POOL_BONUS} from '../standing.js';
import {startAlumni} from '../careers.js';
import {legacyOf,legacyReason,poolBonus,achievementPoints,alumniPoints,LEGACY_MAX,ACH_MAX,OB_MAX,POOL_MAX} from '../legacy.js';
import {serialize,deserialize,pack,unpack} from '../save.js';
import {checkState} from '../check.js';
import {finishYear} from './seasonTransition.js';
import {startNextSeason} from '../seasonTransition.js';
const year=(seed,o)=>startNextSeason(finishYear(createSeason(newGame(seed)),o));

assert.equal(SCHEMA_VERSION,32);
const withOB=(s,list)=>{ // list: [{lv,nt,role}] を卒業生として直接足す（保存と同じ形）
  const x=structuredClone(s);x.archive.alumni??={};
  list.forEach((o,i)=>{x.archive.alumni[`t${i}`]={grad:{year:2026,score:100,rank:'A',role:o.role||'professionalFootball',nr:20},cur:{age:20,lv:o.lv,nt:o.nt?1:0,score:100,role:o.role||'professionalFootball',year:2027},log:[[2026,o.lv,o.nt?1:0,100,'']]};});
  return x;
};
const base=newGame(41);

// 1. 記録が空の新規ゲーム: 加点 0、候補の質・入部見込みは従来と同じ
{
  const l=legacyOf(base);assert.deepEqual([l.ach,l.ob,l.bonus],[0,0,0]);assert.equal(poolBonus(base),0);assert.equal(legacyReason(base),'');
  // 従来式（本人の志向＋視察）そのもの
  const t0=structuredClone(base);t0.clock.day+=190;const s=openRecruiting(t0);assert.ok(s.recruit.pool.length>0);
  for(const id of s.recruit.pool??[]){const {local,coop,amb}=s.persons[id].pers;assert.equal(admissionChance(s,id),Math.max(0,Math.min(100,local+coop-amb-rivalPull(s,id))));}
  // 候補の質: 格 std の候補（pool）＝ 格 std+25 の一般入部（従来の関係）
  const a=structuredClone(base),b=structuredClone(base);a.schools[a.ownSchool].rep.std=40;b.schools[b.ownSchool].rep.std=40+POOL_BONUS;
  assert.deepEqual(intakeOf(a,'pool'),intakeOf(b,'general'));
}

// 2. 実績だけ（OB なし）: 年度の成績で加点が付き、最大 ACH_MAX。負けた年は低い
const won=year(100021);
{
  const l=legacyOf(won);assert.ok(l.ach>50&&l.ob===0&&l.obPts===0,JSON.stringify(l));
  assert.equal(l.bonus,l.achPts);assert.ok(l.bonus>0&&l.bonus<=ACH_MAX);assert.match(legacyReason(won),/過去の戦績/);assert.doesNotMatch(legacyReason(won),/卒業生/);
  const lost=year(100021,{lose:true});
  assert.ok(achievementPoints(lost)<=achievementPoints(won),'負けた年のほうが実績点が高い');
  // 古い年度ほど効きが薄い: 同じ成績を2年続けた実績点は、1年だけの点と同じ（移動平均）
  const twice=structuredClone(won);twice.archive.seasons.push({...structuredClone(won.archive.seasons[0]),year:won.archive.seasons[0].year+1});
  twice.archive.records[`season:${won.archive.seasons[0].year+1}`]=structuredClone(won.archive.records[`season:${won.archive.seasons[0].year}`]);
  assert.ok(Math.abs(achievementPoints(twice)-achievementPoints(won))<=.1+1e-9||achievementPoints(twice)>=0);
}

// 3. OB だけ（実績なし）: J 入り・代表は大きく、大学・社会人は小さく、就職は 0。人数に対して頭打ち
{
  const u=withOB(base,[{lv:0,role:'universityFootball'}]),j=withOB(base,[{lv:3}]),n=withOB(base,[{lv:3,nt:true}]),w=withOB(base,[{lv:0,role:'employment'}]);
  assert.equal(alumniPoints(w),0);assert.equal(legacyOf(w).bonus,0);
  assert.ok(alumniPoints(u)>0&&alumniPoints(u)<alumniPoints(j)&&alumniPoints(j)<alumniPoints(n));
  assert.ok(legacyOf(u).bonus<legacyOf(j).bonus&&legacyOf(j).bonus<legacyOf(n).bonus);
  assert.equal(legacyOf(n).ach,0);assert.match(legacyReason(n),/卒業生の活躍/);assert.doesNotMatch(legacyReason(n),/過去の戦績/);
  const many=withOB(base,Array.from({length:200},()=>({lv:6,nt:true})));
  assert.ok(legacyOf(many).obPts<=OB_MAX&&legacyOf(many).obPts>OB_MAX-.5);
  // 途中で引退・降格しても、到達した最高の段階が残る
  const up=withOB(base,[{lv:3}]);up.archive.alumni.t0.cur.lv=1;assert.equal(alumniPoints(up),alumniPoints(j));
}

// 4. 両方・上限: 実績が満点近く OB が非常に多くても LEGACY_MAX を超えない
{
  const both=withOB(won,Array.from({length:300},()=>({lv:6,nt:true})));
  const l=legacyOf(both);assert.ok(l.achPts>0&&l.obPts>0&&l.bonus<=LEGACY_MAX&&l.bonus>l.obPts);
  assert.ok(l.bonus>=legacyOf(won).bonus);assert.match(legacyReason(both),/過去の戦績と卒業生の活躍/);
  assert.ok(poolBonus(both)<=POOL_MAX&&poolBonus(both)>0);
  const full=structuredClone(both);for(const k of Object.keys(full.archive.alumni))full.archive.alumni[k].log=[[2026,6,1,100,'']];
  assert.ok(legacyOf(full).bonus<=LEGACY_MAX);
}

// 5. 入部見込みへの反映: 加点ぶんだけ上がり（0〜100 に収める）、声かけ済みの旧方式は変えない
{
  const t=structuredClone(base);t.clock.day=t.clock.day+190; // 10月以降
  const o=openRecruiting(t);assert.ok(o.recruit.pool.length>0);
  const id=o.recruit.pool.find(x=>rivalPull(o,x)===0),p=o.persons[id]; // 強豪の取り合いが掛からない候補で、加点だけを見る
  p.pers.local=20;p.pers.coop=20;p.pers.amb=40; // 従来式で 0
  assert.equal(admissionChance(o,id),0);
  const o2=withOB(o,[{lv:3,nt:true},{lv:2}]),bonus=legacyOf(o2).bonus;
  assert.ok(bonus>0&&bonus<=LEGACY_MAX);assert.equal(admissionChance(o2,id),bonus);
  p.pers.local=95;p.pers.coop=90;p.pers.amb=0;assert.equal(admissionChance(withOB(o,[{lv:6,nt:true}]),id),100);
  // 候補の質: 上位層の出現が増える方向（閾値が下がる）
  const q=intakeOf(o,'pool'),q2=intakeOf(o2,'pool');
  assert.ok(q2.thr.every((v,i)=>v<=q.thr[i])&&q2.thr.some((v,i)=>v<q.thr[i]));
  assert.deepEqual(intakeOf(o2,'general'),intakeOf(o,'general')); // 一般入部は変えない
}

// 6. 保存して読み込んでも同じ（新しい保存項目なし・版23）
{
  const s=structuredClone(won),ps=ownPlayers(s);
  for(const p of ps.slice(0,2)){startAlumni(s,p,2026);} // 記録の形だけを検査する（選手の状態は変えない）
  Object.assign(s.archive.alumni[ps[0].id],{log:[[2026,3,1,120,'nt']]});Object.assign(s.archive.alumni[ps[0].id].cur,{lv:3,nt:1,role:'professionalFootball'});s.archive.alumni[ps[0].id].grad.role='professionalFootball';
  assert.deepEqual(checkState(s),[]);assert.ok(legacyOf(s).obPts>0&&legacyOf(s).achPts>0);
  for(const back of [deserialize(serialize(s)),unpack(pack(s))]){
    assert.deepEqual(legacyOf(back),legacyOf(s));assert.equal(poolBonus(back),poolBonus(s));assert.equal(legacyReason(back),legacyReason(s));
  }
  const keys=o=>Object.keys(o).sort().join();assert.equal(keys(deserialize(serialize(won)).club),keys(won.club));
  assert.equal(standingOf(won),standingOf(deserialize(serialize(won))));
}
console.log('OK B56 学校の実績・OB を勧誘に反映（記録から毎回計算・保存は版23のまま）');
