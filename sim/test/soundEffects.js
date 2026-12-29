import assert from 'node:assert/strict';
import {EV} from '../../engine/consts.js';
import {CUE,PLAYC} from '../../engine/cue.js';
import {EFFECTS_KEY,matchSound,playEffect,playPost,loadSample,playSample,playMatchSound,playMatchEnd,buttonSound,primeEffects} from '../../ui/sound.js';
import {BGM} from '../../ui/bgmScenes.js';
import {installAudio} from './audioMock.js';
BGM.base=''; // ここは Blob が無いときの動き（同梱の音）を見る
const values=new Map(),events=new EventTarget();
globalThis.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
globalThis.document=events;events.hidden=false;
const savedFetch=globalThis.fetch,audio=installAudio(),frequencies=[];
const oscillator=AudioContext.prototype.createOscillator;
AudioContext.prototype.createOscillator=function(){const o=oscillator.call(this);o.frequency.setValueAtTime=v=>frequencies.push(v);return o;};
let context;
assert.equal(playEffect('select'),false);primeEffects();events.dispatchEvent(new Event('touchend'));await audio.tick();context=audio.contexts.at(-1);
// 合成音は交互に切り替える（素材の無い save）。ボタンは素材。
assert.equal(playEffect('save'),true);const first=frequencies[0];context.currentTime=1;frequencies.length=0;assert.equal(playEffect('save'),true);assert.notEqual(frequencies[0],first);
context.currentTime=1.5;for(const [kind,file] of [['select','ui-select'],['ok','ui-ok'],['cancel','ui-cancel']]){assert.equal(playEffect(kind),true);assert.equal(audio.samples().at(-1),file);context.currentTime+=.2;}
assert.equal(playEffect('select'),true);
assert.equal(playEffect('select'),false);events.hidden=true;context.currentTime=2;assert.equal(playEffect('shot'),false);events.hidden=false;localStorage.setItem('hsf:ui:'+EFFECTS_KEY,'false');assert.equal(playEffect('shot'),false);localStorage.setItem('hsf:ui:'+EFFECTS_KEY,'true');
context.currentTime=3;assert.equal(playEffect('whistleStart'),true);assert.equal(audio.samples().at(-1),'whistle-short');context.currentTime=4;assert.equal(playEffect('whistleEnd'),true);assert.equal(audio.samples().at(-1),'whistle-long');context.currentTime=5;assert.equal(playEffect('net'),true);assert.equal(audio.samples().at(-1),'goal-net');context.currentTime=5.5;assert.equal(playEffect('net'),false);
// 止まっていたら鳴らす直前に再開する。
context.currentTime=6;context.state='interrupted';assert.equal(playEffect('kick'),true);assert.equal(context.state,'running');
// 素材を読めないときは合成音。
audio.fail=true;frequencies.length=0;playSample('missing',()=>frequencies.push('fallback'));await audio.tick();await audio.tick();assert.deepEqual(frequencies,['fallback']);audio.fail=false;
assert.equal(matchSound([[0,EV.SHOT],[0,EV.GOAL]]),'net');assert.equal(matchSound([[0,EV.FOUL]]),'whistleFoul');assert.equal(matchSound([[0,EV.FULL]]),'whistleEnd');assert.equal(matchSound([[0,EV.SAVE]]),'save');assert.equal(matchSound([],[[0,CUE.PLAY,0,0,PLAYC.CROSS]]),'kick');assert.equal(matchSound([],[]),null);
// キック: 短いパスは控えめ。早送りは強い蹴りだけ、間隔をあける。
context.currentTime=20;const before=audio.sources.length;playMatchSound([],[],[[1,8]],1);assert.ok(audio.sources.length>before);
context.currentTime=21;const n=audio.sources.length;playMatchSound([],[],[[2,8]],60);assert.equal(audio.sources.length,n);
playMatchSound([],[],[[3,25]],60);const m=audio.sources.length;assert.ok(m>n);context.currentTime=21.2;playMatchSound([],[],[[4,25]],60);assert.equal(audio.sources.length,m);
context.currentTime=22;playMatchSound([],[[0,CUE.PLAY,0,0,PLAYC.CROSS]],[],1);assert.equal(audio.sources.length,m,'蹴りが無ければ鳴らさない');
assert.equal(matchSound([[0,EV.MISS]]),'near');assert.equal(matchSound([[0,EV.SHOT],[0,EV.MISS]]),'shot');
// ボタン: 決定・選択・取消
assert.equal(buttonSound({textContent:'戻る'}),'cancel');assert.equal(buttonSound({textContent:'開始',classList:{contains:c=>c==='primary'}}),'ok');assert.equal(buttonSound({textContent:'練習'}),'select');
// Blob が空の間: 'sfx/' は取りに行かず、拍手・ジングルは鳴らさない。
audio.fetched.length=0;context.currentTime=30;assert.equal(playEffect('near'),false);assert.equal(playMatchEnd({win:true,official:true}),false);assert.equal(playEffect('level'),true);assert.deepEqual(audio.fetched,[]);
// Blob があるとき: 歓声は間をあけ、ゴール・歓声は Blob に置き換わる。
BGM.base='https://blob.test';context.currentTime=40;assert.equal(playEffect('save'),true);context.currentTime=42;assert.equal(playEffect('save'),false);context.currentTime=50;assert.equal(playEffect('save'),true);
await audio.tick();
// ポスト・バー: シュート音に消されず、ポスト → ネット／惜しい歓声の順。連打しない。効果音オフは鳴らさない。
const wait=()=>new Promise(r=>setTimeout(r,600)),since=n=>audio.samples().slice(n);
playEffect('shot');await audio.tick();await audio.tick(); // 素材の読み込み
loadSample('goal-post');loadSample('goal-net');loadSample('sfx/save');await audio.tick();await audio.tick();
context.currentTime=100;let from=audio.samples().length;playMatchSound([[0,EV.SHOT],[0,EV.GOAL]],[],[],1,[5]);assert.deepEqual(since(from),['goal-post'],'ネットは後');await wait();assert.deepEqual(since(from),['goal-post','goal-net']);
context.currentTime=120;from=audio.samples().length;playEffect('shot');playMatchSound([[0,EV.MISS]],[],[],1,[9]);assert.deepEqual(since(from),['shot','goal-post']);context.currentTime=120.6;await wait();assert.deepEqual(since(from),['shot','goal-post','save']);
context.currentTime=140;from=audio.samples().length;playMatchSound([],[],[],1,[11]);playMatchSound([[0,EV.GOAL]],[],[],1,[]);await wait();assert.deepEqual(since(from),['goal-post','goal-net'],'跳ね返りのすぐあとの得点は、惜しい歓声を出さない');
context.currentTime=160;from=audio.samples().length;assert.equal(playPost(60),true);context.currentTime=162;assert.equal(playPost(60),false,'早送りは連打しない');assert.equal(playPost(1),true);assert.equal(playPost(1),false);
localStorage.setItem('hsf:ui:'+EFFECTS_KEY,'false');context.currentTime=180;from=audio.samples().length;playMatchSound([],[],[],1,[13]);await wait();assert.deepEqual(since(from),[]);localStorage.setItem('hsf:ui:'+EFFECTS_KEY,'true');
BGM.base='';
globalThis.fetch=savedFetch;
console.log('OK 効果音の操作時解禁・交互切替・間隔・設定・場面・直前の再開・読込失敗の代替');
