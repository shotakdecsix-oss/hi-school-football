// B100 段3: 引退後の継承（次期主将・先輩の特別な番号）と、引退時の背番号の記録（保存 版31）。状態を直接作る（特定のシードの出来事に頼らない）
import assert from 'node:assert/strict';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {pack,unpack} from '../save.js';
import {migrateState} from '../migrate.js';
import {checkState} from '../check.js';
import {ownPlayers,isActivePlayer,numberHistory,toggleAceNumber} from '../players.js';
import {setCaptain} from '../captain.js';
import {retireSeniors} from '../generation.js';
import {successionPending,successionView,captainCandidates,inheritAceNumber,heldAceNumbers} from '../succession.js';
import {yearHonors} from '../honors.js';
import {MOOD_CAPTAIN_ON,MOOD_ACE_ON} from '../playerMood.js';
import {captainOutlook} from '../yearEvents.js';
import {interruptMode} from '../interrupts.js';
import {splitState,joinState} from '../cold.js';

assert.equal(SCHEMA_VERSION,31);
const mor=(s,id)=>s.persons[id].play.cond.morale;
// 3年生が 10番・主将の状態を作る
function setup(seed=7){
  let s=newGame(seed);
  const sen=ownPlayers(s).filter(p=>p.grade===3&&isActivePlayer(p))[0],h10=ownPlayers(s).find(p=>p.play.no===10);
  if(h10.id!==sen.id){const t=sen.play.no;sen.play.no=10;h10.play.no=t;}
  s=setCaptain(s,sen.id);
  for(const p of ownPlayers(s))p.play.cond.morale=50;
  return {s,sen};
}

// 1. 引退の前は出ない。引退した直後に出る。引退時の背番号・主将が記録される
{
  const {s,sen}=setup();
  assert.equal(successionPending(s),false);
  retireSeniors(s);
  assert.equal(successionPending(s),true);
  const year=Object.keys(s.archive.retired)[0];
  assert.equal(s.archive.retired[year].nos[10],sen.id);assert.equal(s.archive.retired[year].captain,sen.id);
  assert.deepEqual(checkState(s),[]);
  const v=successionView(s);
  assert.equal(v.captain,true);assert.deepEqual(v.numbers.map(n=>[n.no,n.from]),[[10,sen.id]]);
  assert.ok(v.candidates.length>0&&v.candidates.every(c=>c.grade<=2&&isActivePlayer(s.persons[c.id])));
  assert.ok(v.candidates.every(c=>[c.ldr,c.morale,c.coop].every(Number.isFinite)));
  assert.ok(v.candidates.every((c,i,a)=>i===0||a[i-1].score>=c.score),'主将の効果の式の高い順');
  // 2. 閉じても（何もしなければ）状態から同じ画面が出る
  assert.deepEqual(successionView(structuredClone(s)),v);
  assert.equal(successionPending(unpack(pack(s))),true);
}
// 3. 任命・継承の結果（やる気）。先輩は空き番号へ、引退時の番号は記録に残る。決め終わると出ない
{
  let {s,sen}=setup();retireSeniors(s);
  const to=captainCandidates(s)[0].id,m0=mor(s,to);
  s=setCaptain(s,to);assert.equal(mor(s,to),m0+MOOD_CAPTAIN_ON);
  assert.equal(successionPending(s),true); // 番号がまだ
  const old=s.persons[to].play.no;
  s=inheritAceNumber(s,10,to);
  assert.equal(s.persons[to].play.no,10);assert.equal(mor(s,to),m0+MOOD_CAPTAIN_ON+MOOD_ACE_ON);
  assert.notEqual(s.persons[sen.id].play.no,10);
  assert.equal(successionPending(s),false);assert.deepEqual(checkState(s),[]);
  // 歴代: 引退した先輩の行が残る（学年3・主将）。受け取った後輩は年度末の記録が無いので、まだ出ない
  const h=numberHistory(s,10);assert.equal(h.length,1);assert.deepEqual([h[0].id,h[0].grade,h[0].captain],[sen.id,3,true]);
  assert.throws(()=>inheritAceNumber(s,10,to),/先輩の特別な番号/);
}
// 4. 空ける: 番号は特別なまま空き番号。主将を決めれば出ない。受け取る人は現役だけ
{
  let {s,sen}=setup(11);retireSeniors(s);
  assert.throws(()=>inheritAceNumber(s,10,sen.id),/現役の部員/);
  s=inheritAceNumber(s,10,null);
  assert.ok(!ownPlayers(s).some(p=>p.play.no===10));assert.ok(s.club.aceNos.includes(10));
  assert.equal(heldAceNumbers(s).length,0);assert.equal(successionPending(s),true);
  s=setCaptain(s,captainCandidates(s)[0].id);assert.equal(successionPending(s),false);
}
// 5. 特別な番号を持っていた後輩が受け取ると ±0（外れる −5・受け取る +5）
{
  let {s}=setup();s=toggleAceNumber(s,9);
  const r=ownPlayers(s).find(p=>p.play.no===9&&p.grade<=2)??null;
  if(r){retireSeniors(s);const m=mor(s,r.id);s=inheritAceNumber(s,10,r.id);assert.equal(mor(s,r.id),m);assert.equal(s.persons[r.id].play.no,10);}
}
// 6. 2/15 の検討: 決め終わったあとは今の主将が来年度も残る扱い。この日の通知は大事な話のポップアップではない（引き継ぎの画面が代わりに出る）
{
  let {s}=setup();retireSeniors(s);
  s=setCaptain(s,captainCandidates(s)[0].id);s=inheritAceNumber(s,10,null);
  assert.equal(captainOutlook(s).vacant,false);
  assert.equal(interruptMode({kind:'yearEvent',params:{event:'captain'}}),null);
}
// 7. 実績の「10番」: 引退時の背番号（先輩の最後の年）。特別な番号が10でなければその番号
{
  let {s,sen}=setup();retireSeniors(s);
  const year=+Object.keys(s.archive.retired)[0];
  s=inheritAceNumber(s,10,captainCandidates(s)[0].id);
  s.archive.seasons.push({year,results:[],squad:ownPlayers(s).map(p=>[p.id,p.play.no,'CM',p.grade]),captain:null,awards:[]});
  s.archive.numbers[year]=Object.fromEntries(ownPlayers(s).map(p=>[p.play.no,p.id]));
  const h=yearHonors(s,year);assert.equal(h.no10,sen.id);assert.equal(h.aceNo,10);assert.equal(h.captain,sen.id);
  const hist=numberHistory(s,10);assert.deepEqual(hist.map(r=>r.id),[sen.id,captainCandidates(s).find(c=>s.persons[c.id].play.no===10)?.id??hist[1]?.id].filter(Boolean));
}
// 8. 移行: 版30のセーブ（記録なし）は空の記録で読める。書き換え無し
{
  const s=newGame(7),old=structuredClone(s);delete old.archive.retired;old.meta.schemaVersion=30;
  const m=migrateState(old,31);assert.deepEqual(m.archive.retired,{});assert.equal(m.meta.schemaVersion,31);
  assert.deepEqual(checkState(m),[]);
  const bad=structuredClone(s);bad.archive.retired={2026:{nos:{10:'nobody'},captain:null}};assert.ok(checkState(bad).some(e=>/引退時の背番号/.test(e)));
}
// 9. 記録は熱い側（年度の途中に書くので、冷たい側＝年度更新まで書き直さない側に置かない）。分割→結合で戻る
{
  const {s}=setup();retireSeniors(s);
  const parts=splitState(s);assert.equal(parts.archive.retired,undefined);assert.deepEqual(parts.world.archiveHot.retired,s.archive.retired);
  assert.deepEqual(joinState(parts).archive.retired,s.archive.retired);
}
console.log('B100 段3 継承: ok');
