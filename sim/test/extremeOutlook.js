// スタメンの連携の見込み（C の可否・T の段階）。戦術・試合前の2画面が呼ぶ1つの関数を確かめる。
// 実行と見込みが同じ式であること（prepareFriendly の入力で作った試合のエンジン判定と一致）も見る。
import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {lineupOutlook} from '../extremeOutlook.js';
import {baseSetup,prepareFriendly} from '../friendly.js';
import {pairKey} from '../cohesion.js';
import {TACTIC_STYLE_IDS} from '../../data/tacticStyles.js';
import {dayFromDate} from '../clock.js';
import {createMatch} from '../../engine/match.js';
import {teamTier,tierOf,combosAmong,XT_TIERS} from '../../engine/extreme.js';

const AFTER=dayFromDate(2027,10,1),BEFORE=dayFromDate(2027,9,30);
let n=0;const ok=name=>{n++;console.log(`OK ${name}`);};
// 最小の状態: 11人（＋控え）と、戦術浸透・連携
// 選手は新しいセーブの部員を写し、能力を一律 ab（×10 の尺度）にする（T の能力の水準。既定は高い＝能力では止まらない）
const BASE=(()=>{const g=newGame(321);return Object.values(g.persons).find(p=>p.school===g.ownSchool);})();
function mini({count=11,traits={},fam=null,link=null,cohesion=true,ab=200}={}){
  const persons={};
  for(let i=0;i<18;i++){const id=`p${i}`,p=structuredClone(BASE);p.id=id;p.play.traits=traits[id]||[];p.play.ab=p.play.ab.map(()=>ab);persons[id]=p;}
  const sel=Array.from({length:18},(_,i)=>i<count||i>=11?`p${i}`:null);
  const c={fam:{},link:{}};
  if(fam!==null)c.fam.balance=Object.fromEntries(Object.keys(persons).map(id=>[id,fam]));
  if(link!==null)for(let i=0;i<18;i++)for(let j=i+1;j<18;j++)c.link[pairKey(`p${i}`,`p${j}`)]=link;
  return {state:{persons,clock:{day:AFTER},club:{cohesion:cohesion?c:undefined}},setup:{formation:'4-4-2',selection:sel}};
}

{ // C: 組の2人がそろうと可。1人が両方持っても不可。控えにいても不可
  const a=mini({traits:{p2:['long_feed'],p9:['run_behind']}});
  const o=lineupOutlook(a.state,a.setup);
  assert.deepEqual(o.combos.map(c=>c.id),[1]);
  assert.deepEqual(o.combos[0].pairs,[[2,9]]);
  const b=mini({traits:{p2:['long_feed','run_behind']}});
  assert.deepEqual(lineupOutlook(b.state,b.setup).combos,[],'1人が両方の特性を持っていても成立しない');
  const c=mini({traits:{p2:['long_feed'],p12:['run_behind']}});
  assert.deepEqual(lineupOutlook(c.state,c.setup).combos,[],'控えの選手は数えない');
  const d=mini({count:10,traits:{p2:['long_feed'],p9:['run_behind']}});
  assert.deepEqual(lineupOutlook(d.state,d.setup).combos.map(c=>c.id),[1],'C は11人そろわなくても2人がいれば可');
  ok('C の可否（そろう・1人が両方・控え・11人未満）');
}
{ // T の段階の境目（基準はエンジンの XT_TIERS から作る。E1: 連携×能力。戦術理解は使わない）
  const tier=(fam,link,opt={})=>{const x=mini({fam,link,...opt});return lineupOutlook(x.state,x.setup,opt.day).tier;};
  XT_TIERS.forEach((t,i)=>{
    assert.equal(tier(1,t.link),i+1,`段階${i+1}の連携ちょうど`);
    assert.equal(tier(1,+(t.link-.01).toFixed(2)),i,`段階${i+1}の連携が1%足りない`);
  });
  assert.equal(tier(.5,1),3,'戦術理解が低くても能力と連携が届けば段階3');
  assert.equal(tier(1,1,{ab:60}),0,'能力が低いと連携が高くても T なし');
  { const x=mini({fam:1,link:1});const o=lineupOutlook(x.state,x.setup);assert.equal(o.tier,tierOf(o.link,o.abil),'見込みは tierOf と同じ'); }
  assert.equal(tier(1,1),3);
  assert.equal(tier(.5,.1),0,'段階1にも届かない＝なし');
  assert.equal(tier(1,1,{count:10}),0,'11人未満は T なし');
  assert.equal(tier(1,1,{day:BEFORE}),'locked','2年目の10月前は まだ');
  assert.equal(tier(1,1,{day:AFTER}),3,'10月1日から');
  assert.equal(tier(null,null,{cohesion:false}),0,'育成未導入のセーブは連携0＝なし');
  const x=mini({fam:.9,link:.7});const o=lineupOutlook(x.state,x.setup);
  assert.ok(Math.abs(o.fam-.9)<1e-9&&Math.abs(o.link-.7)<1e-9&&o.full&&o.abil>10);
  ok('T の段階（境目・11人未満・解禁前・未導入）');
}
{ // 実行と同じ式: prepareFriendly の入力で作った試合のエンジン判定と一致する
  const state=newGame(321),setup=baseSetup(state),ids=setup.selection.slice(0,11);
  const c=state.club.cohesion;
  assert.ok(c,'新しいセーブは育成あり');
  const traitSets=[['long_feed'],['run_behind'],['playmaker','finisher'],['link_up'],['one_touch'],[]];
  ids.forEach((id,i)=>{state.persons[id].play.traits=traitSets[i%traitSets.length];});
  const tiers=new Set();
  const orig=Object.fromEntries(setup.selection.map(id=>[id,state.persons[id].play.ab.slice()]));
  for(const [fam,link,abx] of [[.95,.8,1],[.99,.9,1],[.9,.7,1],[.5,.2,1],[.5,.9,3.5],[.99,.9,3],[.99,.8,3.5],[.99,.7,4],[.99,.9,2.8]]){
    for(const id of setup.selection)state.persons[id].play.ab=orig[id].map(v=>v*abx); // 能力を倍にして段階を動かす
    c.fam=Object.fromEntries(TACTIC_STYLE_IDS.map(s=>[s,Object.fromEntries(setup.selection.map(id=>[id,fam]))]));
    c.link={};for(let i=0;i<18;i++)for(let j=i+1;j<18;j++)c.link[pairKey(setup.selection[i],setup.selection[j])]=link;
    const m=createMatch(prepareFriendly(state,setup).input);
    const o=lineupOutlook(state,setup,AFTER);
    assert.equal(o.tier,teamTier(m,0),`段階が試合と一致 fam=${fam} link=${link}`);tiers.add(o.tier);
    assert.deepEqual(o.combos.map(x=>x.id),combosAmong(m,Array.from({length:11},(_,s)=>s)),'組が試合と一致');
  }
  assert.ok(tiers.size>=2,`段階が複数出る ${[...tiers]}`);
  const before=JSON.stringify(state);lineupOutlook(state,setup,AFTER);
  assert.equal(JSON.stringify(state),before,'読むだけ');
  ok('実行と見込みが同じ（試合のエンジン判定と一致・状態を変えない）');
}
{ // 入れ替え（交代・負傷の差し替え）で追従する: 同じ関数を新しい selection で呼べば変わる
  const a=mini({traits:{p2:['long_feed'],p9:['run_behind']}});
  const sel=a.setup.selection.slice();[sel[9],sel[12]]=[sel[12],sel[9]];
  assert.deepEqual(lineupOutlook(a.state,{...a.setup,selection:sel}).combos,[]);
  ok('入れ替えで見込みが変わる');
}
console.log(`extremeOutlook ${n} OK`);
