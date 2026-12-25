// B100 段1: 背番号の一括変更（assignShirtNumbers）と「先発の順に 1〜11」（starterShirtNumbers）。保存形式は変えない。
import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {checkState} from '../check.js';
import {ownPlayers,isActivePlayer,primaryPosition,assignShirtNumbers,starterShirtNumbers,changeShirtNumber} from '../players.js';
import {baseSetup} from '../friendly.js';
import {ShirtNumbersBoard,shirtBoard} from '../../ui/shirtNumbers.js';

assert.equal(typeof ShirtNumbersBoard,'function');
const s=newGame(7),ps=ownPlayers(s).filter(isActivePlayer),[a,b,c]=ps;
// 入れ替え・空き番号への移動。元の状態は変えない
{
  const na=a.play.no,nb=b.play.no,t=assignShirtNumbers(s,{[a.id]:nb,[b.id]:na});
  assert.equal(t.persons[a.id].play.no,nb);assert.equal(t.persons[b.id].play.no,na);assert.equal(s.persons[a.id].play.no,na);
  assert.deepEqual(checkState(t),[]);
  const used=new Set(ownPlayers(s).map(p=>p.play.no)),freeNo=[...Array(99)].map((_,i)=>i+1).find(n=>!used.has(n));
  const u=assignShirtNumbers(s,{[c.id]:freeNo});assert.equal(u.persons[c.id].play.no,freeNo);assert.deepEqual(checkState(u),[]);
  assert.equal(assignShirtNumbers(s,{[a.id]:na}),s);
  // 既存の1人ずつの変更と同じ結果
  assert.deepEqual(changeShirtNumber(s,a.id,nb,b.id).persons,t.persons);
}
// 不正は例外: 重複・範囲外・整数でない・卒業生（現役でない）・他校
{
  assert.throws(()=>assignShirtNumbers(s,{[a.id]:b.play.no}),/重複/);
  for(const n of [0,100,1.5,'5'])assert.throws(()=>assignShirtNumbers(s,{[a.id]:n}),/1〜99/);
  const g=structuredClone(s);g.persons[a.id].status='graduate';
  assert.throws(()=>assignShirtNumbers(g,{[a.id]:77}),/現役/);
  const r=structuredClone(s);r.persons[a.id].life.now.role='retired-player';
  assert.throws(()=>assignShirtNumbers(r,{[a.id]:77}),/現役/);
  assert.throws(()=>assignShirtNumbers(s,{nobody:77}),/現役/);
}
// 先発の順に 1〜11: 先発が 1〜11 を持ち、重複なし。位置が合う先発は SHIRT_ROLES の番号
{
  // 番号をばらしておく（先発外の部員が 1〜11 を持つ状態）
  let t=s;const starters=baseSetup(t).selection.slice(0,11),bench=ps.filter(p=>!starters.includes(p.id));
  const shuffle={};bench.slice(0,5).forEach((p,i)=>{shuffle[p.id]=i+1;});
  const holders=ps.filter(p=>Object.values(shuffle).includes(p.play.no)&&!shuffle[p.id]);
  holders.forEach((p,i)=>{shuffle[p.id]=60+i;});
  t=assignShirtNumbers(t,shuffle);
  const plan=starterShirtNumbers(t,starters),u=assignShirtNumbers(t,plan);
  assert.deepEqual(checkState(u),[]);
  const nos=starters.map(id=>u.persons[id].play.no).sort((x,y)=>x-y);
  assert.deepEqual(nos,[1,2,3,4,5,6,7,8,9,10,11]);
  const gk=starters.find(id=>primaryPosition(u.persons[id])==='GK');if(gk)assert.equal(u.persons[gk].play.no,1);
  for(const p of ownPlayers(u))if(!starters.includes(p.id))assert.ok(p.play.no>=12,`${p.id} ${p.play.no}`);
  assert.deepEqual(starterShirtNumbers(u,starters),{}); // もう一度押しても変わらない
}
// 一覧: 現役＋空き番号、番号順で重複なし
{
  const cards=shirtBoard(s),nos=cards.map(c=>c.no);
  assert.deepEqual(nos,[...nos].sort((x,y)=>x-y));assert.equal(new Set(nos).size,nos.length);
  assert.equal(cards.filter(c=>c.p).length,ps.length);
}
// 引退した3年生の番号は空き枠（SHO 2026-12-23）。現役に渡せて、引退者は別の番号へ移る（名簿の重複なし）
{
  const r=structuredClone(s),old=ps.find(p=>p.grade===3),young=ps.find(p=>p.grade<3),no=old.play.no;
  r.persons[old.id].life.now.role='retired-player';
  const card=shirtBoard(r).find(c=>c.no===no);assert.ok(card&&!card.p,'引退者の番号は空き');
  for(const u of [assignShirtNumbers(r,{[young.id]:no}),changeShirtNumber(r,young.id,no,null)]){
    assert.equal(u.persons[young.id].play.no,no);assert.notEqual(u.persons[old.id].play.no,no);
    assert.deepEqual(checkState(u),[]);
  }
}
console.log('OK B100 背番号の一括変更');
