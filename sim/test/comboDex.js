// B83 連携コンビの図鑑: 保存済みの認定（own.extreme）から、組ごとの回数と選手ごとのコンビを数え直す。
// 2人が決まらない場面（同じ特性の人が2人以上触れた）は、組の回数には数え、選手のコンビには載せない。保存形式は変えない（この作業では版を上げない）。
import assert from 'node:assert/strict';
import {SCHEMA_VERSION,newGame} from '../state.js';
import {comboDex,comboPair,playerCombos} from '../comboDex.js';
import {COMBOS} from '../../data/combos.js';
import {sampleInput} from '../../engine/sample.js';
import {RULES} from '../../data/rules.js';
import {dayFromDate} from '../clock.js';
import {matchRecord} from '../friendly.js';
import {MatchSession} from '../matchSession.js';
import {seedWhere} from './seedSearch.js';

assert.equal(SCHEMA_VERSION,31); // 段2 #470 で 24、習熟度のスタイル別化で 25、B101 で 26、B-4 で 27、L3-2 で 28、B100 段2 で 29、B79-A2 で 30、B100 段3 で 31
const C=id=>COMBOS.find(c=>c.id===id);
// 組1 = long_feed × run_behind、組3 = playmaker × finisher
assert.deepEqual([C(1).a,C(1).b,C(3).a,C(3).b],['long_feed','run_behind','playmaker','finisher']);
const pl=(id,traits)=>({id,traits});
const lineup=(players)=>({players,bench:[]});
const scene=(k,combos,ids,goal=false)=>({k,n:1,start:0,shot:10,kind:'C',tier:0,combos,players:ids.map((id,i)=>({seat:i,id})),goal});
const rec=(id,day,lineups,extreme,res={h:1,a:0})=>({id,day,res,own:{input:{lineups},extreme}});
const own=lineup([pl('A',['long_feed']),pl('B',['run_behind']),pl('C',['run_behind']),pl('D',['playmaker']),pl('E',['finisher']),pl('F',['long_feed','run_behind'])]);
const opp=lineup([pl('X',['long_feed']),pl('Y',['run_behind'])]);
const state={matches:{
  m2:rec('m2',20,[own,opp],[
    scene(0,[1],['A','B']),                 // 組1: A→B（決まる）
    scene(0,[1,3],['A','B','D','E'],true),  // 組1: A→B、組3: D→E（得点）
    scene(0,[1],['A','B','C']),             // 組1: B と C の2人が run_behind → 決まらない
    scene(1,[1],['X','Y']),                 // 相手の場面は数えない
  ]),
  m1:rec('m1',10,[own,opp],[scene(0,[3],['D','E'])]), // 先の日付（初出）
  m3:rec('m3',30,[own,opp],[scene(0,[1],['F','A'])]), // F は両方持つ: A(long_feed)×F(run_behind) と F(long_feed)×?  → 組の候補は A|F だけ
  old:{id:'old',day:5,res:{h:0,a:0},own:{input:{lineups:[own,opp]}}}, // 認定の記録が無い古い試合
  other:{id:'other',day:6,res:{h:1,a:1}},                               // 他校どうし（own なし）
  future:rec('future',40,[own,opp],[scene(0,[1],['A','B'])],null),     // 結果の無い試合は数えない
}};
const before=JSON.stringify(state);
const dex=comboDex(state);
assert.equal(JSON.stringify(state),before,'読むだけ');
assert.equal(dex.length,15);
const r1=dex.find(r=>r.id===1),r3=dex.find(r=>r.id===3);
assert.equal(r1.n,4);assert.equal(r1.unknown,1);assert.equal(r1.goals,1);assert.deepEqual(r1.first,{match:'m2',day:20});
assert.deepEqual(r1.pairs,[{a:'A',b:'B',n:2},{a:'A',b:'F',n:1}]);
assert.equal(r3.n,2);assert.equal(r3.unknown,0);assert.deepEqual(r3.first,{match:'m1',day:10});assert.deepEqual(r3.pairs,[{a:'D',b:'E',n:2}]);
assert.equal(dex.filter(r=>r.done).length,2);
assert.ok(dex.filter(r=>![1,3].includes(r.id)).every(r=>r.n===0&&!r.done&&!r.first));
// 選手ごと: 決まった場面だけ。C（決まらない場面にだけ出た）は空
assert.deepEqual(playerCombos(state,'A',dex),[{combo:1,mate:'B',n:2},{combo:1,mate:'F',n:1}]);
assert.deepEqual(playerCombos(state,'E',dex),[{combo:3,mate:'D',n:2}]);
assert.deepEqual(playerCombos(state,'C',dex),[]);
assert.deepEqual(playerCombos(state,'X',dex),[]);
// comboPair 単体: 同じ人は組にならない／候補が2組なら null
const tm=new Map([['P',new Set(['playmaker','finisher'])],['Q',new Set(['finisher'])],['R',new Set(['finisher'])]]);
assert.equal(comboPair(scene(0,[3],['P']),C(3),tm),null);
assert.deepEqual(comboPair(scene(0,[3],['P','Q']),C(3),tm),['P','Q']);
assert.equal(comboPair(scene(0,[3],['P','Q','R']),C(3),tm),null);
// 新規ゲーム（記録なし）は全部まだ
assert.ok(comboDex(newGame(41)).every(r=>!r.done));

// 本物の試合の記録（MatchSession → matchRecord）から数えても、保存された場面の組の数と合う
const tr=[...new Set(COMBOS.flatMap(c=>[c.a,c.b]))];
function input(seed){
  const x=sampleInput(seed,{rules:RULES.league});
  for(const t of x.teams){t.bench=t.bench.slice(0,7);const ps=[...t.players,...t.bench];
    ps.forEach((p,i)=>Object.assign(p,{name:p.id,no:i+1,fam:.9,...(i>0?{traits:[tr[(2*i)%tr.length],tr[(2*i+1)%tr.length]]}:{})}));
    t.link=ps.flatMap((p,i)=>ps.slice(i+1).map(q=>[p.id,q.id,.7]));}
  return x;
}
let real;
seedWhere(100301,n=>{const s=new MatchSession(input(n),{day:dayFromDate(2027,10,1)});s.advance(Infinity);real=s.result();return real.extreme.some(e=>e.k===0&&e.combos.length);},{label:'自校の場面に特性の組がある試合'});
const own0=matchRecord(real),st={matches:{r:{id:'r',day:1,res:{h:real.score[0],a:real.score[1]},own:own0}}};
const want=own0.extreme.filter(e=>e.k===0).reduce((s,e)=>s+e.combos.length,0),got=comboDex(st);
assert.equal(got.reduce((s,r)=>s+r.n,0),want);
assert.ok(got.every(r=>r.pairs.reduce((s,p)=>s+p.n,0)+r.unknown===r.n));
console.log('comboDex: ok');
