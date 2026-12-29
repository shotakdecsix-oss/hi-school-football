// 案内役の女子マネージャー（ui/guideRules.js）。出る条件・一度だけ・1日1件・設定と既読の保存（使えなくても落ちない）。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as G from '../../ui/guideRules.js';
import {readPreference} from '../../ui/preferences.js';

// 素材とセリフ
for(const name of G.FACES)assert.ok((await readFile(new URL(`../../assets/guide/${name}.webp`,import.meta.url))).length>0,name);
for(const line of [...G.TOUR,...Object.values(G.TIPS)]){
  assert.ok(G.FACES.includes(line.face),line.face);
  assert.ok((line.text.match(/[。！？]/g)||[]).length<=2,line.text);
}

// 初回の3歩: 対象の画面を開くか「閉じる」で次へ。終わった日は一言を重ねない
const todo=[{key:'setup:2026',kind:'setup'},{key:'goal:2026',kind:'goal'}];
let r=G.startTour({said:[],today:null},0);
assert.equal(G.guideView(r,0,'normal',todo).view.page,'選手');
assert.equal(G.visitPage(r,0,'戦術'),r); // 順番の先は数えない
r=G.visitPage(r,0,'選手');assert.equal(G.tourStep(r,0),1);
r=G.visitPage(r,0,'戦術');assert.equal(G.tourStep(r,0),2);
assert.equal(G.visitPage(r,0,'ホーム'),r);
r=G.nextStep(r,0);assert.equal(r.tour,null);
assert.equal(G.guideView(r,0,'normal',todo).view,null);
const skipped=G.skipTour(G.startTour({said:[],today:null},0),0);
assert.equal(G.guideView(skipped,0,'normal',todo).view,null);
assert.equal(G.tourStep(G.startTour({said:[],today:null},0),1),null); // 日を進めたら案内は終わり

// ホームの一言: 大事な順に1件、同じ内容は一度だけ、1日1件
let a=G.guideView({said:[],today:null},1,'normal',todo);
assert.equal(a.view.key,'setup:2026');
assert.equal(G.guideView(a.record,1,'normal',todo).view.key,'setup:2026'); // 閉じるまでは同じもの
assert.equal(G.guideView(a.record,1,'normal',[todo[1]]).view,null); // 用が済んでも同じ日は次を出さない
const closed=G.closeTip(a.record);
assert.equal(G.guideView(closed,1,'normal',todo).view,null);
const b=G.guideView(closed,2,'normal',todo);assert.equal(b.view.key,'goal:2026');
assert.equal(G.guideView(G.closeTip(b.record),3,'normal',todo).view,null);
assert.equal(G.guideView({said:[],today:null},1,'normal',[]).view,null);

// 設定: 控えめは初回だけ、出さないは何も出さない
const first=G.startTour({said:[],today:null},0);
assert.equal(G.guideView(first,0,'low',todo).view.type,'tour');
assert.equal(G.guideView({said:[],today:null},1,'low',todo).view,null);
assert.equal(G.guideView(first,0,'off',todo).view,null);
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
const box=memory(),level=()=>readPreference(G.LEVEL_KEY,'normal',{valid:G.validLevel},box);
assert.equal(level(),'normal');box.setItem('hsf:ui:'+G.LEVEL_KEY,'"low"');assert.equal(level(),'low');
box.setItem('hsf:ui:'+G.LEVEL_KEY,'"loud"');assert.equal(level(),'normal');

// 既読の保存: 読み戻せる・古い順に8件まで・壊れた値や使えない端末でも落ちない
const store=memory();
G.writeRecord('a',a.record,store);assert.deepEqual(G.readRecord('a',store),{tour:null,...a.record});
for(let i=0;i<10;i++)G.writeRecord(`g${i}`,a.record,store);
assert.equal(Object.keys(JSON.parse(store.getItem(G.SEEN_KEY))).length,8);
store.setItem(G.SEEN_KEY,'{');assert.deepEqual(G.readRecord('zz',store),{tour:null,said:[],today:null});
const broken={getItem(){throw new Error('no');},setItem(){throw new Error('no');}};
G.writeRecord('b',closed,broken);assert.deepEqual(G.readRecord('b',broken).today,closed.today);
console.log('OK guide: 案内役の条件（初回3歩・一度だけ・1日1件・設定と既読）');
