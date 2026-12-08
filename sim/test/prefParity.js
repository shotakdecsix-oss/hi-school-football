// B92 N1: 県データ経由にしても、神奈川の新規開始と1年後の年度替わりが変更前（main 979658a）と1ビットも変わらない。
// 変更前の値は state の JSON の sha256 で持つ。自校の試合は既知の得点を入れる（seasonTransition.js の finishYear と同じ）。
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {newSeasonState,nextSeasonState,prepareOpen,prepareStart,openState,stepDay} from '../session.js';
import {serialize,deserialize} from '../save.js';
import {SCHEMA_VERSION} from '../state.js';
import {validStart} from '../startConditions.js';
import {PREFS,QUOTA_SOURCES,REGIONS} from '../../data/prefs/index.js';
import {loadPref,prefData,prefCode,schoolPref,regionalShort} from '../prefs.js';
import {shortComp} from '../coach.js';
import {dueMatch,resolveOtherMatches,processRetirement} from '../competitions.js';
import {advanceDay} from '../advance.js';
import {seasonEnded} from '../seasonReview.js';
import {readReports} from './reportHelpers.js';

const sha=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex');
function finishYear(s){
  while(!seasonEnded(s)){
    s=readReports(s);
    const m=dueMatch(s);
    if(m){const home=m.home===s.ownSchool;m.res={h:home?2:1,a:home?1:2,pk:null,et:false};resolveOtherMatches(s);processRetirement(s);}
    else{const r=advanceDay(s);assert.equal(r.advanced,true);s=r.state;}
  }
  return readReports(s);
}
const EXPECTED={
  7:['7d82e5e436d8f9cb7d168f0f514c0e42a32d4d6860492ee39f761703a0d62fa6','d0a0980ccb35485eb95e287566fa1ba37d34b7f7ba259ec71bcca8e5f920c343'],
  11:['bacf12f1f7fe47a998c484de8a19d7b1acdf9c2c98a9961248f9e858ae68b257','a1e01726a1651f920101a665b1348b246e414237dae37b309075116e8713b2d2'],
  100001:['ddbac98077b11c2013be55c31958aea5b9b834f2c12fc1b7977e041bec9a0306','cc901317a0c9aaae26a8c8eee1cdfb946b46bcb48abec700ae4bc6d8b26cbe0b']
};
const start={pref:'kanagawa',schoolKind:'public',level:'weak'},times=[];
for(const seed of [7,11,100001]){
  let t=performance.now();const s0=newSeasonState(seed,start);const tNew=performance.now()-t;
  const s1=finishYear(structuredClone(s0));
  t=performance.now();const s2=nextSeasonState(s1);const tNext=performance.now()-t;
  const got=[sha(s0),sha(s2)];times.push({seed,new:Math.round(tNew),next:Math.round(tNext)});
  if(process.env.PRINT)console.log(seed,JSON.stringify(got));
  else assert.deepEqual(got,EXPECTED[seed],`種${seed}: 変更前と同じ state`);
}
if(process.env.PRINT||process.env.TIMES)console.log(JSON.stringify(times));

// 県の一覧（47・地域9・枠の合計は出典の年度の値）
assert.equal(PREFS.length,47);assert.equal(new Set(PREFS.map(p=>p.code)).size,47);
assert.ok(PREFS.every(p=>REGIONS.includes(p.region)&&p.top.length===0&&p.teams===null));
assert.equal(PREFS.reduce((n,p)=>n+p.quota.championship,0),QUOTA_SOURCES.championship.total);
assert.equal(PREFS.reduce((n,p)=>n+p.quota.interhigh,0),QUOTA_SOURCES.interhigh.total);
assert.deepEqual(PREFS.filter(p=>p.detail).map(p=>p.code),['tokyo','kanagawa','tottori','fukuoka']);
// 開始条件: 詳細のある県だけ通す。詳細の無い県は読み込めない
assert.equal(validStart(start),true);
for(const pref of ['osaka','saitama','nowhere'])assert.equal(validStart({...start,pref}),false);
await assert.rejects(loadPref('osaka'));
assert.equal(await prepareStart(start),prefData('kanagawa'));
// 旧セーブ（版23）: 保存→読み込み→県の読み込み→1日進む。自校の area:'kanagawa' は県として読む（書き換えない）
assert.equal(SCHEMA_VERSION,23);
{
  const s0=newSeasonState(7,start),text=serialize(s0),s=deserialize(text);
  assert.equal(serialize(s),text);
  assert.equal(await prepareOpen(s),prefData('kanagawa'));
  const own=s.schools[s.ownSchool];assert.equal(own.area,'kanagawa');assert.equal(own.pref,undefined);
  assert.equal(schoolPref(s,own),'kanagawa');assert.equal(schoolPref(s,Object.values(s.schools).find(x=>x.area==='川崎')),'kanagawa');
  const noPref=structuredClone(s);delete noPref.meta.start.pref;assert.equal(prefCode(noPref),'kanagawa');
  const r=stepDay(openState(s),{force:true});assert.equal(r.advanced,true);assert.equal(r.state.clock.day,s0.clock.day+1);
}
assert.equal(shortComp({code:'winterKanto',name:'冬の関東大会県予選'}),'冬の関東予選');
assert.equal(regionalShort({name:'冬の関東大会県予選'}),'冬の関東予選');
console.log('ok prefParity');
