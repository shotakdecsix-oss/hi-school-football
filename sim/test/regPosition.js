// B68 登録ポジション: 状態を直接作る。特定のシードの出来事に頼らない。保存の版は23のまま。
import assert from 'node:assert/strict';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {createSeason} from '../competitions.js';
import {KANAGAWA_REAL} from '../seasonProfile.js';
import {syncCoach} from '../coach.js';
import {pack,unpack} from '../save.js';
import {checkState} from '../check.js';
import {ownPlayers,POSITIONS,primaryPosition,isActivePlayer} from '../players.js';
import {automaticLineup,slotPositions,positionFactor,engineAbilities,placeBench,repairLineup} from '../friendly.js';
import {recordTrainingMatch,POSITION_TICKS_PER_LEVEL} from '../training.js';
import {K_REG_GROW,K_REG_DAYS,regPosition,regGrowFactor,regPickFactor,setRegPosition} from '../regPosition.js';

assert.equal(SCHEMA_VERSION,24);
const base=syncCoach(createSeason(newGame(7,{pref:'kanagawa',schoolKind:'public',level:'weak'}),KANAGAWA_REAL));
base.clock.day+=100;
const player=ownPlayers(base).find(p=>primaryPosition(p)!=='GK'&&p.play.pos.CB<10);
assert.ok(player);
const id=player.id,day=base.clock.day;

// 設定・取得・解除。元の状態は変えない。同じ位置の選び直しは開始日を保つ
const set=setRegPosition(base,id,'CB');
assert.equal(regPosition(base.persons[id]),null);assert.deepEqual(set.persons[id].play.regPos,{pos:'CB',day});
assert.equal(setRegPosition(set,id,'CB'),set);
assert.equal('regPos' in setRegPosition(set,id,null).persons[id].play,false);
assert.throws(()=>setRegPosition(base,id,'XX'));assert.throws(()=>setRegPosition(base,'nobody','CB'));
// 切り替えは効きが最初から
const later=structuredClone(set);later.clock.day+=K_REG_DAYS;
assert.deepEqual(setRegPosition(later,id,'DM').persons[id].play.regPos,{pos:'DM',day:later.clock.day});
// エンジンの入力は変えない
assert.deepEqual(engineAbilities(set.persons[id],'CB'),engineAbilities(base.persons[id],'CB'));

// 倍率: 直後は1倍、途中は中間、4週で満額、その後は頭打ち。他の位置は1倍
const p=set.persons[id];
assert.equal(regGrowFactor(p,'CB',day),1);
assert.ok(regGrowFactor(p,'CB',day+7)>1&&regGrowFactor(p,'CB',day+7)<K_REG_GROW);
assert.equal(regGrowFactor(p,'CB',day+K_REG_DAYS),K_REG_GROW);assert.equal(regGrowFactor(p,'CB',day+999),K_REG_GROW);
assert.equal(regGrowFactor(p,'DM',day+999),1);assert.equal(regGrowFactor(base.persons[id],'CB',day+999),1);

// 出場経験: CB の枠で試合に出た結果を直接作る
const formation='4-4-2',slot=slotPositions(formation).indexOf('CB');
function play(state,minutes,after) {
  const s=structuredClone(state);s.clock.day+=after;
  const others=ownPlayers(s).filter(q=>q.id!==id).slice(0,10).map(q=>q.id);
  const lineup=[...others.slice(0,slot),id,...others.slice(slot)].map(pid=>({id:pid}));
  recordTrainingMatch(s,{input:{seed:1,rules:{half:40,et:0},teams:[{formation,players:lineup,bench:[]}]},events:[[minutes*1200,8]]},'m');
  return s.persons[id].play;
}
{
  const off=play(base,80,K_REG_DAYS),now=play(set,80,0),full=play(set,80,K_REG_DAYS),other=play(setRegPosition(base,id,'FW'),80,K_REG_DAYS);
  assert.equal(off.positionExperience.CB,80*1200);
  assert.deepEqual(now.positionExperience,off.positionExperience,'変えた直後は従来と同じ');
  assert.equal(full.positionExperience.CB,Math.round(80*1200*K_REG_GROW));
  assert.deepEqual(other.positionExperience,off.positionExperience);assert.deepEqual(other.pos,off.pos);
  const mid=play(set,80,14).positionExperience.CB;assert.ok(mid>80*1200&&mid<full.positionExperience.CB);
  // 180分で+1。登録ありは120分で届く
  assert.equal(play(set,120,K_REG_DAYS).pos.CB,base.persons[id].play.pos.CB+1);
  assert.equal(play(base,120,K_REG_DAYS).pos.CB,base.persons[id].play.pos.CB);
  // 上限は変えない
  const top=structuredClone(set);top.persons[id].play.pos.CB=19;
  assert.equal(play(top,80*10,K_REG_DAYS).pos.CB,20);
  assert.ok(POSITION_TICKS_PER_LEVEL>0);
}

// 自動選出: 全員同じ能力・適性なら、登録した選手がその枠に入る。登録なしは従来と同じ並び
{
  const even=structuredClone(base);
  for(const q of ownPlayers(even)){q.play.ab=q.play.ab.map(()=>100);const gk=primaryPosition(q)==='GK';q.play.pos=Object.fromEntries(POSITIONS.map(x=>[x,gk?(x==='GK'?20:0):x==='GK'?0:10]));q.play.mainPosition=gk?'GK':'CM';}
  const positions=slotPositions(formation),field=ownPlayers(even).filter(q=>isActivePlayer(q)&&primaryPosition(q)!=='GK');
  const last=field.slice().sort((a,b)=>b.id.localeCompare(a.id))[0];
  for(const mode of ['base','win','experience']){
    const before=automaticLineup(even,formation,undefined,mode),target=positions.indexOf('FW');
    assert.notEqual(before[target],last.id);
    const reg=setRegPosition(even,last.id,'FW'),after=automaticLineup(reg,formation,undefined,mode);
    assert.equal(after[target],last.id,mode);
    assert.deepEqual(automaticLineup(setRegPosition(reg,last.id,null),formation,undefined,mode),before);
  }
  const reg=setRegPosition(even,last.id,'FW');
  assert.equal(placeBench(reg,automaticLineup(even,formation).map(x=>x===last.id?null:x),0,'FW')[11],last.id);
  // 欠員の補充（控えから）: 控えの中で登録した選手を優先する
  const saved=automaticLineup(even,formation),fw=positions.indexOf('FW'),gone=saved[fw];
  const sub=saved.slice(11).filter(x=>primaryPosition(even.persons[x])!=='GK').sort((a,b)=>b.localeCompare(a))[0];
  assert.equal(repairLineup(setRegPosition(even,sub,'FW'),formation,undefined,saved,q=>q.id!==gone)[fw],sub);
  assert.ok(regPickFactor(reg.persons[last.id],'FW')>1&&positionFactor(reg.persons[last.id],'FW')===positionFactor(even.persons[last.id],'FW'));
}

// 保存: 登録なしの旧セーブはそのまま読める。登録ありも往復できる。不正な値は弾く
assert.deepEqual(checkState(base),checkState(unpack(pack(base))));
assert.equal(JSON.stringify(pack(base)).includes('regPos'),false);
const round=unpack(pack(set));
assert.deepEqual(round.persons[id].play.regPos,{pos:'CB',day});assert.deepEqual(checkState(round),checkState(base));
for(const bad of [null,'CB',{pos:'XX',day},{pos:'CB',day:day+1},{pos:'CB'}]){
  const s=structuredClone(base);s.persons[id].play.regPos=bad;
  assert.ok(checkState(s).some(e=>e.includes('登録ポジション')),JSON.stringify(bad));
}
// 引退・卒業: 記録が残っても壊れない。設定はできない
for(const change of [q=>{q.life.now.role='retired-player';},q=>{q.status='graduate';q.grade=null;q.school=null;}]){
  const s=structuredClone(set);change(s.persons[id]);
  assert.ok(!checkState(s).some(e=>e.includes('登録ポジション')));
  assert.throws(()=>setRegPosition(s,id,'DM'));
  assert.doesNotThrow(()=>automaticLineup(s,formation));
}
console.log('OK B68 登録ポジション');
