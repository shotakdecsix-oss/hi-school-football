import assert from 'node:assert/strict';
import {lateGameTick,lateGameDue,lateHint,lateChoicesFor,applyLateChoice,LATE_CHOICES,lateScoreLabel} from '../../ui/lateGame.js';
const M=1200,rules=h=>({half:h,et:15}),fr=(h,half,pendMin,tMin)=>({half,pend:Math.round(pendMin*M),t:Math.round(tMin*M)});
// 発動時刻: 後半の終わりの 前半の長さ/3 手前（90分試合は 75'・別の長さでも比で決まる）
assert.equal(lateGameTick(rules(45),fr(45,2,90,0)),75*M);assert.equal(lateGameTick(rules(30),fr(30,2,60,0)),50*M);assert.equal(lateGameTick(rules(40),fr(40,2,80,0)),Math.round((80-40/3)*M));
// 前半・延長・PK戦・情報なしは出さない
for(const h of [1,3,4,5])assert.equal(lateGameTick(rules(45),fr(45,h,90,0)),null);assert.equal(lateGameTick(rules(45),null),null);
// 一度だけ・設定オフ・再生/終了後は出さない
const base={rules:rules(45),frame:fr(45,2,90,75),enabled:true,live:true,shown:false,finished:false};
assert.ok(lateGameDue(base));assert.ok(!lateGameDue({...base,frame:fr(45,2,90,74.9)}));
assert.ok(!lateGameDue({...base,shown:true}));assert.ok(!lateGameDue({...base,enabled:false}));assert.ok(!lateGameDue({...base,live:false}));assert.ok(!lateGameDue({...base,finished:true}));assert.ok(!lateGameDue({...base,frame:fr(45,3,105,75)}));
// 3択は常に出る・目安は点差だけで決まる
assert.deepEqual(LATE_CHOICES.map(c=>c.id).sort(),['closing','power','stay']);assert.ok(LATE_CHOICES.every(c=>c.name&&c.desc&&c.risk));
assert.equal(lateHint(1),'closing');assert.equal(lateHint(-2),'power');assert.equal(lateHint(0),'stay');assert.equal(lateScoreLabel(1),'1点リード');assert.equal(lateScoreLabel(0),'同点');assert.equal(lateScoreLabel(-1),'1点ビハインド');
for(const diff of [-1,0,1]){const choices=lateChoicesFor(diff);assert.equal(choices[0].id,lateHint(diff));assert.deepEqual(choices.map(c=>c.id).sort(),['closing','power','stay']);}
// 選択: late が付く・ステイで元の指示へ戻る・選び直しても元の指示を保つ
const orig={line:0.3,press:1,risk:0.2};
const a=applyLateChoice({current:orig,pre:null,id:'closing'});assert.equal(a.tactics.late,1);assert.deepEqual(a.pre,orig);assert.ok(a.changed);
const b=applyLateChoice({current:a.tactics,pre:a.pre,id:'power'});assert.equal(b.tactics.late,2);assert.deepEqual(b.pre,orig);
const c=applyLateChoice({current:b.tactics,pre:b.pre,id:'stay'});assert.deepEqual(c.tactics,orig);assert.ok(!('late' in c.tactics));assert.equal(c.pre,null);
const d=applyLateChoice({current:orig,pre:null,id:'stay'});assert.deepEqual(d.tactics,orig);assert.ok(!d.changed);
console.log('lateGame: ok');
