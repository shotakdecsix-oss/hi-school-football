// B66 選手層分析（sim/depth.js）: 状態を直接作る。特定のシードに頼らない。保存しない（保存形式は版23のまま）。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {pack,unpack} from '../save.js';
import {checkState} from '../check.js';
import {ownPlayers,POSITIONS} from '../players.js';
import {AB} from '../../engine/abil.js';
import {DEPTH,positionDepth,squadDepth,depthStage,effectiveLevel} from '../depth.js';
import {DepthScreen,SPOTS} from '../../ui/depth.js';

assert.equal(SCHEMA_VERSION,24);
assert.equal(typeof DepthScreen,'function');
// 部員を作る: pos の適性と、そのポジションの重要能力（level 20段階）を指定。他の位置の適性は 0
const IMP={FW:['SHT','OFF','ACC','HED'],CB:['TCK','MRK','POS','HED','STR']};
const mk=(id,pos,apt,level,extra={})=>({id,status:'student',life:{now:{role:'player'}},play:{
  pos:Object.fromEntries(POSITIONS.map(p=>[p,p===pos?apt:0])),ab:Array.from({length:40},(_,k)=>IMP[pos].some(key=>AB[key]===k)?level*10:10),cond:{injury:null},...extra}});
const day=100;

// 全ポジションが出る（ゲームの適性の定義から）
{
  const s=newGame(7),d=squadDepth(s);
  assert.deepEqual(Object.keys(d),POSITIONS);
  for(const pos of POSITIONS){assert.ok(Number.isFinite(d[pos].score)&&d[pos].score>=0);assert.ok(['なし','薄い','ふつう','厚い'].includes(d[pos].stage));assert.equal(d[pos].need,DEPTH.NEED[pos]);}
}
// 人数: 選手が増えると厚くなる（能力が同じなら人数で差がつく）
{
  const one=[mk('a','FW',20,10)],three=[mk('a','FW',20,10),mk('b','FW',20,10),mk('c','FW',20,10)];
  const d1=positionDepth(one,'FW',day),d3=positionDepth(three,'FW',day);
  assert.equal(d1.count,1);assert.equal(d3.count,3);assert.ok(d3.score>d1.score);
  // 枠（先発2＋控え1）が埋まると、それ以上は増えても得点は変わらない
  const d4=positionDepth([...three,mk('d','FW',20,10)],'FW',day);assert.equal(d4.score,d3.score);assert.equal(d4.count,4);
  assert.ok(Math.abs(d3.score-10)<1e-9);
}
// レベル: 能力が高いほど厚い。上位が先発に当たる
{
  const lo=positionDepth([mk('a','FW',20,4),mk('b','FW',20,4),mk('c','FW',20,4)],'FW',day),hi=positionDepth([mk('a','FW',20,12),mk('b','FW',20,12),mk('c','FW',20,12)],'FW',day);
  assert.ok(hi.score>lo.score);assert.equal(lo.stage,'薄い');assert.equal(hi.stage,'厚い');
  const mix=positionDepth([mk('c','FW',20,3),mk('a','FW',20,12),mk('b','FW',20,9)],'FW',day);
  assert.deepEqual(mix.fit.map(r=>r.id),['a','b','c']);
}
// 適性のない選手は数えない（閾値の境界）。コンバート候補には出る
{
  const ok=mk('ok',  'FW',DEPTH.APT_OK,8),near=mk('near','FW',DEPTH.APT_OK-1,16),none=mk('none','FW',0,16);
  const d=positionDepth([ok,near,none],'FW',day);
  assert.deepEqual(d.fit.map(r=>r.id),['ok']);assert.equal(d.count,1);
  assert.ok(d.candidates.some(r=>r.id==='near'));assert.ok(d.candidates.every(r=>r.id!=='ok'));
  // 適性が高くても能力が低ければ候補ではない
  const weak=positionDepth([ok,mk('w','FW',3,1)],'FW',day);assert.equal(weak.candidates.length,0);
  assert.ok(effectiveLevel(near,'FW')<16&&effectiveLevel(ok,'FW')<8);
  assert.equal(positionDepth([none],'FW',day).count,0);assert.equal(positionDepth([none],'FW',day).stage,'なし');
  assert.equal(positionDepth([],'GK',day).score,0);
}
// 怪我・引退（卒業）で変わる。一覧には離脱中として残る
{
  const a=mk('a','FW',20,10),b=mk('b','FW',20,10),c=mk('c','FW',20,10);
  const base=positionDepth([a,b,c],'FW',day);
  const hurt=structuredClone(c);hurt.play.cond.injury={kind:'sprain',until:day+5};
  const dh=positionDepth([a,b,hurt],'FW',day);
  assert.equal(dh.count,2);assert.ok(dh.score<base.score);assert.equal(dh.fit.find(r=>r.id==='c').out,true);
  assert.equal(positionDepth([a,b,hurt],'FW',day+5).count,3); // 復帰日
  const grad=structuredClone(c);grad.status='alumni';
  const dg=positionDepth([a,b,grad],'FW',day);assert.equal(dg.count,2);assert.ok(!dg.fit.some(r=>r.id==='c'));
  const ret=structuredClone(c);ret.life.now.role='retired-player';assert.equal(positionDepth([a,b,ret],'FW',day).count,2);
}
// 段階の境界
assert.equal(depthStage(0,0),'なし');assert.equal(depthStage(DEPTH.THIN_MAX+.4,2),'薄い');assert.equal(depthStage(DEPTH.THIN_MAX+.6,2),'ふつう');
assert.equal(depthStage(DEPTH.THICK_MIN-.6,2),'ふつう');assert.equal(depthStage(DEPTH.THICK_MIN-.4,2),'厚い');
// 実際の状態: 選手を足す・怪我・卒業が反映される。状態を変えない・保存形式に入らない
{
  const s=newGame(11),before=structuredClone(s),pos='CB';
  const d0=squadDepth(s);assert.deepEqual(s,before);
  const own=ownPlayers(s).filter(p=>p.status==='student');
  const top=[...own].sort((a,b)=>b.play.pos[pos]-a.play.pos[pos]||a.id.localeCompare(b.id))[0];
  const hurt=structuredClone(s);hurt.persons[top.id].play.cond.injury={kind:'strain',until:hurt.clock.day+10};
  const dh=squadDepth(hurt);assert.ok(dh[pos].count<d0[pos].count||top.play.pos[pos]<DEPTH.APT_OK);
  const left=structuredClone(s);for(const p of ownPlayers(left))if(p.play.pos[pos]>=DEPTH.APT_OK)left.persons[p.id].status='alumni';
  assert.equal(squadDepth(left)[pos].count,0);assert.equal(squadDepth(left)[pos].stage,'なし');
  const added=structuredClone(s),clone=structuredClone(top);clone.id='pdepthtest';clone.play.pos[pos]=20;
  for(const k of Object.keys(clone.play.ab))clone.play.ab[k]=190;
  added.persons[clone.id]=clone;added.schools[added.ownSchool].roster.push(clone.id);
  assert.ok(squadDepth(added)[pos].score>d0[pos].score);
  assert.ok(!JSON.stringify(s).includes('depth'));
  assert.deepEqual(checkState(unpack(pack(s))),[]);
}
// 旧セーブ（版21の見本）が読めて、層が計算できる
{
  const old=unpack(JSON.parse(await readFile(new URL('../fixtures/v21.json',import.meta.url),'utf8')));assert.deepEqual(checkState(old),[]);
  const d=squadDepth(old);assert.deepEqual(Object.keys(d),POSITIONS);
}
// ピッチ図: 全ポジションがあり、左から GK→DF→DM→CM→AM・WG→FW、上下は LB・LW が上。幅 320〜1000・高さ 330〜400 でカードが重ならず、枠からはみ出さない
{
  assert.deepEqual(Object.keys(SPOTS).sort(),[...POSITIONS].sort());
  const x=p=>SPOTS[p][0],y=p=>SPOTS[p][1];
  assert.ok(x('GK')<x('CB')&&x('CB')===x('LB')&&x('LB')===x('RB')&&x('RB')<x('DM')&&x('DM')<x('CM')&&x('CM')<x('AM')&&x('AM')===x('LW')&&x('LW')===x('RW')&&x('RW')<x('FW'));
  assert.ok(y('LB')<y('CB')&&y('CB')<y('RB')&&y('LW')<y('AM')&&y('AM')<y('RW'));
  for(const W of [320,360,480,700,1000])for(const H of [330,360,400]){
    const w=Math.min(W*.15,92),h=72,box=p=>({l:x(p)/100*W-w/2,r:x(p)/100*W+w/2,t:y(p)/100*H-h/2,b:y(p)/100*H+h/2});
    for(const a of POSITIONS){const A=box(a);assert.ok(A.l>=0&&A.r<=W&&A.t>=0&&A.b<=H,`はみ出し ${a} ${W}x${H}`);
      for(const b of POSITIONS)if(a<b){const B=box(b);assert.ok(A.r<=B.l||B.r<=A.l||A.b<=B.t||B.b<=A.t,`重なり ${a}/${b} ${W}x${H}`);}}
  }
}
console.log('OK depth');
