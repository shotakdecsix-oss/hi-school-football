// 呼び名（B76）。印の無い画面（サクセス）は系統だけ、高校は系統と特別タイプ。エンジンは回さない。
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createClubPlayer,createRookie} from '../success/player.js';
import {AB} from '../../engine/abil.js';
import {playerType,playerTypeReference} from '../playerPresentation.js';
import {FAMILIES,SPECIALS,familyOf,specialOf,newSpecials} from '../playerTypes.js';
import {newGame} from '../state.js';
import {ownPlayers,primaryPosition,POSITIONS} from '../players.js';
import {newSeasonState,openState,stepDay} from '../session.js';
import {playerTypeShort} from '../../ui/playerLabel.js';
import {revealCards} from '../../ui/hsReveal.js';

const p={play:{ab:Array(32).fill(50),pos:{FW:20},mainPosition:'FW'}};
// 高校の判定結果は固定（サクセス対応の前と同じ。能力の作り方に依存しない3000人）
let x=1;const rnd=n=>(x=(x*48271)%2147483647)%n,pinned=[];
for(let i=0;i<3000;i++){const pos=['GK','CB','LB','RB','DM','CM','AM','LW','RW','FW'][i%10],base=20+rnd(120),q={play:{mainPosition:pos,pos:{[pos]:20},traits:[],ab:Array.from({length:32},()=>base+rnd(60))}};pinned.push(familyOf(q),specialOf(q));}
assert.equal(createHash('sha256').update(JSON.stringify(pinned)).digest('hex').slice(0,16),'24a540697ede0d34');

// サクセス（印なし）: 系統だけ。特別タイプは出さない。クラブの選手は専用の基準で偏らない
const clubCounts={},clubTotal={};
for(let i=0;i<3000;i++){
  const role=POSITIONS[i%10],mate=createClubPlayer(100003,{key:'t'+i,id:'m'+i,role,target:80+i%80,age:25,no:2,usedNames:new Set()});
  const keep=JSON.stringify(mate),name=playerType(mate).split(' ')[0];
  assert.equal(JSON.stringify(mate),keep);
  const group=Object.keys(FAMILIES).find(g=>FAMILIES[g].some(f=>f[0]===name));
  assert.ok(group,`系統の名前だけ: ${name}`);
  clubCounts[name]=(clubCounts[name]??0)+1;clubTotal[group]=(clubTotal[group]??0)+1;
}
for(const [group,list] of Object.entries(FAMILIES))for(const [name] of list){
  const share=(clubCounts[name]??0)/clubTotal[group];
  assert.ok(share>0.1&&share<(group==='SB'?0.75:0.6),`${name} ${Math.round(share*100)}%`);
}
const strong={play:{ab:Array(32).fill(180),pos:{FW:20},mainPosition:'FW',traits:[]}};
assert.equal(specialOf(strong),'クラッキ');
assert.ok(FAMILIES.FW.some(f=>playerType(strong)===`${f[0]} FW`),'サクセスは特別タイプを出さない');
const rookie=createRookie(5,{position:'FW'});
assert.equal(playerType(rookie),`${familyOf(rookie)} FW`,'主人公は高校の基準');

// 高校: 系統は全員に1つ。特別タイプは系統より優先。
const hs=playerTypeReference(newGame(1));
assert.ok(hs);assert.equal(playerTypeReference(null),null);
assert.equal(playerType(p,hs),`${familyOf(p)} FW`);
for(const key of ['SPD','ACC','STR','JMP']) p.play.ab[AB[key]]=132;
assert.equal(specialOf(p),'怪物');
assert.equal(playerType(p,hs),'怪物 FW');
assert.equal(playerTypeShort(p,hs),'怪物FW');
p.play.ab[AB.JMP]=131;assert.equal(specialOf(p),null);

const counts={},players=[];
for(let seed=1;seed<=20;seed++){
  const game=newGame(seed),keep=JSON.stringify(game);
  for(const player of ownPlayers(game)){const f=familyOf(player);counts[f]=(counts[f]??0)+1;players.push(player);assert.equal(specialOf(player),null,'弱小の開始時に特別タイプは出ない');}
  assert.equal(JSON.stringify(game),keep);
}
const names=Object.values(FAMILIES).flatMap(list=>list.map(f=>f[0]));
assert.equal(Object.keys(counts).length,names.length,'弱小校のサンプルで全系統が出る');
for(const pos of POSITIONS){
  const group=players.filter(x=>primaryPosition(x)===pos),most=Math.max(...names.map(n=>group.filter(x=>familyOf(x)===n).length));
  assert.ok(most<group.length*(pos==='LB'||pos==='RB'?0.85:0.7),`${pos} が一つの系統に偏らない`);
}
for(const player of players)assert.ok(playerTypeShort(player,hs).length<=6,'ピッチ上の略称は6文字まで');

// 本職は適性が上がっても変わらない（コンバート・出場経験の上限は20で、本職の20を超えない）
for(const player of ownPlayers(newGame(3))){
  const main=primaryPosition(player),moved=structuredClone(player);
  moved.play.mainPosition=main;for(const pos of POSITIONS)moved.play.pos[pos]=20;
  assert.equal(primaryPosition(moved),main);
}

// 発表: 特別タイプの少し手前の選手を育て、1人につき1回だけ出ること。後から開いても同じになること。
let s=openState(newSeasonState(5,{pref:'kanagawa',schoolKind:'public',level:'strong'}));
for(const player of ownPlayers(s).filter(x=>x.grade<3&&primaryPosition(x)!=='GK').slice(0,10)){
  for(const key of ['SPD','ACC','STR','JMP']) player.play.ab[AB[key]]=129;
  player.play.development.ceiling.fill(200);
}
const start=new Set(ownPlayers(s).filter(specialOf).map(x=>x.id)),live=new Map(),seen=new Set();

for(let i=0;i<200;i++){
  const out=stepDay(s,{force:true});
  assert.ok(out.advanced);s=out.state;
  for(const report of s.inbox.filter(e=>(e.kind==='growth'||e.kind==='camp')&&!seen.has(e.id))){
    seen.add(report.id);
    live.set(report.id,newSpecials(s,report));
  }
}
const keep=JSON.stringify(s),announced=[];
for(const report of s.inbox.filter(e=>live.has(e.id))){
  const now=newSpecials(s,report);
  assert.deepEqual(now,live.get(report.id),'後から開いても同じ');
  announced.push(...now.map(x=>x.id));
  const cards=revealCards(s,report).filter(c=>c.key.startsWith('special:'));
  assert.deepEqual(cards.map(c=>c.key),now.map(x=>`special:${x.id}`));
}
assert.equal(JSON.stringify(s),keep);
assert.equal(new Set(announced).size,announced.length,'同じ選手の発表は1回だけ');
const gained=ownPlayers(s).filter(x=>specialOf(x)&&!start.has(x.id)).map(x=>x.id).sort();
assert.deepEqual([...announced].sort(),gained,'特別タイプになった選手は全員1回ずつ');
assert.ok(announced.length>=3,`発表 ${announced.length}人`); // 合宿をまたぐ場合は下で別に確かめる

// 合宿で超えた場合は合宿の報告で出て、そのあとの週報では出ない
const c=openState(newSeasonState(5)),who=ownPlayers(c).find(x=>primaryPosition(x)==='FW');
for(const key of ['SPD','ACC','STR','JMP']) who.play.ab[AB[key]]=133;
const camp={id:'t1',day:0,kind:'camp',params:{players:[who.id],gains:{[who.id]:[[AB.SPD,10]]}}};
const week={id:'t2',day:0,kind:'growth',params:{changes:[[who.id,AB.PAS,who.play.ab[AB.PAS]-1,who.play.ab[AB.PAS]]]}};
c.inbox.push(camp,week);
assert.deepEqual(newSpecials(c,camp),[{id:who.id,special:'怪物'}]);
assert.deepEqual(newSpecials(c,week),[]);
// 新入生は入った時点で特別タイプなら入部の日に出る。卒業後・畳んだ年度の報告は出さない
const join={id:'t3',day:0,kind:'generation',params:{entrants:[who.id]}};
assert.deepEqual(newSpecials(c,join),[{id:who.id,special:'怪物'}]);
c.archive.records['reports:2026']={};assert.deepEqual(newSpecials(c,camp),[]);delete c.archive.records['reports:2026'];
who.status='graduate';assert.deepEqual(newSpecials(c,camp),[]);
assert.equal(SPECIALS.length,5);
console.log(`選手の呼び名: 系統・特別タイプ・発表（${announced.length}人が1回ずつ） OK`);
