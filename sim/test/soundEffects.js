import assert from 'node:assert/strict';
import {EV} from '../../engine/consts.js';
import {CUE,PLAYC} from '../../engine/cue.js';
import {EFFECTS_KEY,matchSound,playEffect,playSample,playMatchSound,primeEffects} from '../../ui/sound.js';
import {installAudio} from './audioMock.js';
const values=new Map(),events=new EventTarget();
globalThis.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
globalThis.document=events;events.hidden=false;
const savedFetch=globalThis.fetch,audio=installAudio(),frequencies=[];
const oscillator=AudioContext.prototype.createOscillator;
AudioContext.prototype.createOscillator=function(){const o=oscillator.call(this);o.frequency.setValueAtTime=v=>frequencies.push(v);return o;};
let context;
assert.equal(playEffect('select'),false);primeEffects();events.dispatchEvent(new Event('touchend'));await audio.tick();context=audio.contexts.at(-1);assert.equal(playEffect('select'),true);const first=frequencies[0];context.currentTime=1;frequencies.length=0;assert.equal(playEffect('select'),true);assert.notEqual(frequencies[0],first);
assert.equal(playEffect('select'),false);events.hidden=true;context.currentTime=2;assert.equal(playEffect('shot'),false);events.hidden=false;localStorage.setItem('hsf:ui:'+EFFECTS_KEY,'false');assert.equal(playEffect('shot'),false);localStorage.setItem('hsf:ui:'+EFFECTS_KEY,'true');
context.currentTime=3;assert.equal(playEffect('whistleStart'),true);assert.equal(audio.samples().at(-1),'whistle-short');context.currentTime=4;assert.equal(playEffect('whistleEnd'),true);assert.equal(audio.samples().at(-1),'whistle-long');context.currentTime=5;const count=audio.sources.length;assert.equal(playEffect('net'),true);assert.equal(audio.sources.length,count);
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
globalThis.fetch=savedFetch;
console.log('OK 効果音の操作時解禁・交互切替・間隔・設定・場面・直前の再開・読込失敗の代替');
