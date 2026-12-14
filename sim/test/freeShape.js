// 自由なフォーメーション 段2（保存・試合の入力）: 自校の配置 shape を戦術プリセットの shape.pos に保存（SCHEMA 24）。
// 状態を直接作る。特定のシードの出来事に頼らない。
import assert from 'node:assert/strict';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {pack,unpack,serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {baseSetup,saveBaseSetup,prepareFriendly,completeFriendly,validateSetup,validMatchInput,slotPositions,slotAptitude,currentRoles,automaticLineup,matchRecord,replayInput} from '../friendly.js';
import {MatchSession} from '../matchSession.js';
import {formationShape,nearestFormation,shapeName} from '../../data/shape.js';

assert.equal(SCHEMA_VERSION,32);
const state=newGame(4242),setup0=baseSetup(state);

// 1. 位置名は近い陣形のスロットの対応で引く。既存の陣形の位置そのままなら従来と同じ。並べ替えても同じ人には同じ位置名
assert.deepEqual(slotPositions('3-5-2',formationShape('3-5-2')),slotPositions('3-5-2'));
const perm=[0,10,9,8,7,6,5,4,3,2,1],f352=formationShape('3-5-2'),shuffled=perm.map(i=>f352[i]);
assert.equal(nearestFormation(shuffled).name,'3-5-2');
assert.deepEqual(slotPositions('3-5-2',shuffled),perm.map(i=>slotPositions('3-5-2')[i]));

// 2. 自由な配置（4-4-2 の右SBを中央の前へ＝3-4-1-2）を保存→読み込みで戻る。陣形の名前は近い陣形、役割・陣形用の表は持たない
const shape=formationShape('4-4-2');shape[4]=[.62,0];
assert.equal(shapeName(shape),'3-4-1-2');
const near=nearestFormation(shape).name;
const setup={...setup0,formation:near,shape,roles:undefined,zones:undefined};
const saved=saveBaseSetup(state,setup);
assert.deepEqual(saved.club.tactics[0].shape,{atk:near,def:near,pos:shape});
assert.deepEqual(saved.club.tactics[0].roles,{});
assert.deepEqual(checkState(saved),[]);
const restored=deserialize(serialize(saved));
assert.deepEqual(restored,saved,'保存→読み込みで同じ');
assert.deepEqual(baseSetup(restored).shape,shape);
assert.equal(baseSetup(restored).formation,near);
assert.equal(baseSetup(restored).roles,undefined);

// 3. 古いセーブ（版23）は shape なし＝従来どおり。移行で書き換えるものは無い
{
  const d=pack(state);d.schemaVersion=d.meta.schemaVersion=23;
  if(d.world.club.training.ratingModel===SCHEMA_VERSION)d.world.club.training.ratingModel=23;
  const m=unpack(JSON.parse(JSON.stringify(d)));
  assert.equal(m.meta.schemaVersion,SCHEMA_VERSION);
  assert.deepEqual(m,state,'版23から移行した状態は、同じ内容の現行版の状態と一致');
  assert.equal(baseSetup(m).shape,undefined);
  assert.equal(m.club.tactics.every(t=>t.shape.pos===undefined),true);
}

// 4. 配置の役割は配置の位置で選べるものだけ（B-4。B2′）。配置と陣形の名前が合わないもの・不正な配置は拒む
assert.throws(()=>validateSetup(state,{...setup,roles:{1:'CF'}}),/役割/);
assert.throws(()=>validateSetup(state,{...setup,formation:near==='4-4-2'?'4-3-3':'4-4-2'}),/合いません/);
const bad=structuredClone(shape);bad[0]=[.1,0];
assert.throws(()=>validateSetup(state,{...setup,shape:bad}),/配置が不正/);
// 保存済みの配置が壊れていたら捨てて陣形の名前で読む（画面が開けなくならない）
{const broken=structuredClone(saved);broken.club.tactics[0].shape.pos=bad;assert.equal(baseSetup(broken).shape,undefined);}

// 5. 試合の入力: teams[0].shape に配置、formation は近い陣形の名前、zones・zones10 は入れない。役割を選んでいなければ roles も無い
const session=prepareFriendly(restored,baseSetup(restored)),home=session.input.teams[0];
assert.deepEqual(home.shape,shape);assert.equal(home.formation,near);
assert.equal(home.roles,undefined);assert.equal(home.zones,undefined);assert.equal(home.zones10,undefined);
assert.equal(session.input.teams[1].shape,undefined,'相手は従来の陣形のまま');
assert.ok(validMatchInput(session.input));
assert.equal(currentRoles(session.input,0)[1],'SB','自由な配置のチームは位置の標準の役割');
assert.ok(!validMatchInput({...session.input,teams:[{...home,roles:{1:'CF'}},session.input.teams[1]]}),'選べない役割は不正');
assert.ok(!validMatchInput({...session.input,changes:[{t:10,k:0,type:'zones',roles:{1:'CF'}}]}),'試合中の選べない役割の変更も不正');
// 適性は枠の位置名で引く（右SBの枠は近い陣形の対応先の位置）
const pos=slotPositions(near,shape),p=restored.persons[setup.selection[4]];
assert.equal(slotAptitude(near,4,undefined,p,shape),p.play.pos[pos[4]]||0);
assert.equal(automaticLineup(restored,near,()=>true,'base',undefined,shape).length,20);

// 6. shape ありの練習試合が最後まで進み、記録から同じ結果を再生できる
const game=new MatchSession(session.input);game.advance(Infinity);
const result=game.result();assert.ok(result.finished);
const record={own:matchRecord({...result,check:result.check})};
assert.ok(validMatchInput(replayInput(record)));
const replay=new MatchSession(replayInput(record));replay.advance(Infinity);
assert.equal(replay.result().check,result.check,'自由な配置の試合を通し再生');
const done=completeFriendly(restored,session,result);
assert.deepEqual(checkState(done),[]);
assert.deepEqual(baseSetup(done).shape,shape,'試合のあとも配置は残る');
// 7. 画面の升（9レーン×12行。段2-b）: 横の中心は左右対称で真ん中のレーンは横0、±0.9 以内。升の中心へ動かす。近すぎ・後ろが空く・置けない升は元のまま（理由を返す）
{
  const {cellPoint,moveSlot,cellOf,SHAPE_LANES,SHAPE_ROWS}=await import('../../ui/shapeEditor.js');
  assert.equal(SHAPE_LANES,9);assert.equal(SHAPE_ROWS,12);
  const lanes=Array.from({length:9},(_,l)=>cellPoint(5,l)[1]);
  assert.deepEqual(lanes,[-.9,-.675,-.45,-.225,0,.225,.45,.675,.9]);
  assert.ok(Object.is(cellPoint(5,4)[1],0),'真ん中は横0（-0 でない）');
  assert.equal(cellPoint(0,0),null);assert.equal(cellPoint(11,4),null);assert.equal(cellPoint(5,9),null);assert.deepEqual(cellPoint(10,8),[.85,.9]);
  for(let r=1;r<11;r++)for(let l=0;l<9;l++){const [d,x]=cellPoint(r,l);assert.ok(d>=.08&&d<=.85&&Math.abs(x)<=.9,`升${r},${l}`);}
  const base=formationShape('4-4-2'),moved=moveSlot(base,4,7,4);
  assert.deepEqual(moved.shape[4],[.625,0]);assert.equal(shapeName(moved.shape),'3-4-1-2');assert.deepEqual(base,formationShape('4-4-2'),'元の配置は書き換えない');
  assert.match(moveSlot(moved.shape,3,7,4).error,/近すぎ/);
  const fwd=structuredClone(base);fwd[1]=[.4,-.9];fwd[2]=[.4,-.5];fwd[3]=[.4,.5];
  assert.match(moveSlot(fwd,4,6,8).error,/後ろ/);
  assert.match(moveSlot(base,0,6,4).error,/置けません/,'GK は動かせない');
  // 10レーンで保存した配置（段2の横 -0.1 など）は、最も近い升に出す（壊れない）
  assert.deepEqual(cellOf([.625,-.1]),[7,4]);assert.deepEqual(cellOf([.4,-.7]),[4,1]);assert.deepEqual(cellOf([.5,.9]),[6,8]);
  // 全11陣形: 行ごとに同じ行の升へ、横は最も近いレーン（重なれば隣）に置くと、名前と近い陣形が元と同じ
  const {FORMATIONS}=await import('../../data/formations.js'),{shapeRows,checkShape}=await import('../../data/shape.js');
  for(const f of Object.keys(FORMATIONS)){
    const o=formationShape(f);let s=o;
    for(const row of shapeRows(o)){
      const r=Math.min(10,Math.max(1,Math.floor(row.reduce((a,q)=>a+o[q][0],0)/row.length*12))),used=new Set();
      for(const q of row.slice().sort((a,b)=>Math.abs(o[a][1])-Math.abs(o[b][1]))){
        const k=Math.round((o[q][1]+.9)/.225),l=[k,k+1,k-1,k+2,k-2].find(n=>n>=0&&n<9&&!used.has(n));used.add(l);
        const next=s.map(p=>p.slice());next[q]=cellPoint(r,l);s=next;
      }
    }
    checkShape(s);assert.equal(shapeName(s),f,f);assert.equal(nearestFormation(s).name,f,f);
  }
}
console.log('OK 自由なフォーメーション 段2（保存 SCHEMA 24・古いセーブ・試合の入力・通し）');
