import assert from 'node:assert/strict';
import {setMusicScene,primeEffects,holdMusicScene,audioDiagnostics,BGM_KEY} from '../../ui/sound.js?music-test';
import {installAudio} from './audioMock.js';
import {BGM} from '../../ui/bgmScenes.js';
BGM.base=''; // ここは Blob が無いときの動き（同梱の音）を見る
const saved={fetch:globalThis.fetch,now:Date.now,random:Math.random};
// 3回目の読み込みを検査するため、切替後に再生中と同じ曲が偶然選ばれないようにする。
Math.random=()=>0;
const entries=new Map(),doc=new EventTarget(),win=new EventTarget();doc.hidden=false;globalThis.document=doc;
globalThis.addEventListener=(...args)=>win.addEventListener(...args);
globalThis.localStorage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};
let now=1e6;Date.now=()=>now;
const audio=installAudio({callbackOnly:true}),tap=async()=>{for(const type of ['pointerdown','pointerup','click'])doc.dispatchEvent(new Event(type));await audio.tick();};
const tracks=()=>audio.fetched.filter(n=>n.startsWith('bgm'));
primeEffects();setMusicScene('home');assert.equal(audio.contexts.length,0);await tap();
assert.equal(audio.contexts.length,1);assert.equal(tracks().length,1);assert.equal(audio.playing().length,1);
const source=audio.playing()[0],ctx=audio.contexts[0];
assert.equal(source.buffer.numberOfChannels,1,'BGM はモノラルで持つ');assert.equal(source.buffer.sampleRate,22050);
for(const tab of ['players','tactics',null,'home'])setMusicScene(tab);await audio.tick();await tap();
assert.equal(tracks().length,1,'タブ移動で読み直さない');assert.equal(new Set(tracks()).size,1);assert.equal(audio.playing().length,1);
const kept=audio.playing()[0];await tap();assert.equal(audio.playing()[0],kept,'鳴っている間は再生し直さない');
// 画面遷移・ボタン操作では、BGM の音源を一切 stop/start しない（瞬間的な途切れの防止）。
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),used=()=>audio.sources.filter(s=>s.loop),stops=()=>used().filter(s=>s.stopped).length;
const made=used().length,stopped=stops(),a={},b={};
let release=holdMusicScene(a,'home');await sleep(300);
for(const tab of ['players','tactics','home']){release();release=holdMusicScene(a,tab);await tap();}
release();await sleep(60);const other=holdMusicScene(b,'school');await sleep(300);
assert.equal(used().length,made);assert.equal(stops(),stopped);assert.equal(tracks().length,1);
other();await sleep(300);assert.equal(audio.playing().length,0,'指定がなくなれば止まる');setMusicScene('home');assert.equal(audio.playing().length,1);
const kept2=audio.playing()[0];
// 割り込み → 操作なしでは再開できず、状態が変わったら続きから鳴る。
audio.resumeFails=true;ctx.set('interrupted');await audio.tick();assert.equal(audioDiagnostics().bgm.slice(0,3),'停止中');assert.match(audioDiagnostics().error,/resume refused/);
audio.resumeFails=false;ctx.set('suspended');await audio.tick();
assert.equal(ctx.state,'running');assert.equal(audio.playing()[0],kept2);assert.equal(audioDiagnostics().resumes,1);assert.match(audioDiagnostics().interrupted,/interrupted/);
// 操作しても戻らない context は作り直す。曲は読み直さない。
audio.resumeFails=true;ctx.set('interrupted');await tap();now+=1500;audio.resumeFails=false;ctx.resume=()=>new Promise(()=>{});await tap();
assert.equal(audio.contexts.length,2);assert.equal(ctx.state,'closed');assert.equal(tracks().length,1);assert.equal(audio.playing().length,1);assert.equal(audioDiagnostics().recreated,1);assert.equal(audioDiagnostics().resumes,2);
// running のまま時計が止まった場合と、closed。
await tap();now+=1500;await tap();assert.equal(audio.contexts.length,3);assert.equal(audio.playing().length,1);
audio.contexts[2].set('closed');await audio.tick();assert.equal(audio.contexts.length,4);assert.equal(audio.playing().length,1);
const live=audio.contexts[3];live.currentTime=10;
doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));assert.equal(audio.playing().length,0);
doc.hidden=false;live.state='interrupted';win.dispatchEvent(new Event('pageshow'));await audio.tick();assert.equal(live.state,'running');assert.equal(audio.playing().length,1);
assert.ok(audio.playing()[0].offset>0||live.currentTime>0);
// 試合の出入り: 次の曲ができるまで前の曲を流し、約1秒で入れ替える。
const front=audio.playing()[0],realFetch=globalThis.fetch;let open;const gate=new Promise(r=>open=r);
globalThis.fetch=async url=>{await gate;return realFetch(url);};
setMusicScene('match');await audio.tick();assert.equal(audio.playing().length,1);assert.equal(audio.playing()[0],front);assert.equal(front.stopAt,undefined,'読込中は前の曲のまま');
open();await audio.tick();await audio.tick();globalThis.fetch=realFetch;
assert.equal(tracks().length,2);assert.notEqual(tracks()[1],tracks()[0]);assert.equal(audio.playing().length,2);
const incoming=audio.playing().find(s=>s!==front),t=audio.contexts.at(-1).currentTime;
assert.deepEqual(front.to.gain.ramps,[[0,t+1]]);assert.deepEqual(incoming.to.gain.ramps,[[1,t+1]]);assert.equal(front.stopAt,t+1);
// フェード中に何度切り替えても3曲は重ならない。終わってから最後の指定へ移る。
for(const name of ['home','match','home']){setMusicScene(name);await audio.tick();assert.equal(audio.playing().length,2);}
assert.equal(tracks().length,2);front.end();await audio.tick();await audio.tick();
assert.equal(tracks().length,3);assert.equal(audio.playing().length,2);assert.ok(audio.playing().includes(incoming));
audio.finishFades();assert.equal(audio.playing().length,1);
entries.set('hsf:ui:'+BGM_KEY,'false');let changed=new Event('hsf:preference');changed.detail=BGM_KEY;win.dispatchEvent(changed);assert.equal(audio.playing().length,0);assert.equal(audioDiagnostics().bgm.slice(0,2),'オフ');
entries.set('hsf:ui:'+BGM_KEY,'true');win.dispatchEvent(changed);assert.equal(audio.playing().length,1);
// 読込に失敗したら記録して、少し待ってから次の操作で読み直す。
audio.fail=true;setMusicScene('match');await audio.tick();assert.equal(audio.playing().length,1,'次が読めなければ前の曲を続ける');assert.match(audioDiagnostics().bgm,/読込失敗/);assert.match(audioDiagnostics().error,/HTTP 503/);
const count=tracks().length;await tap();assert.equal(tracks().length,count,'直後は再試行しない');
const before=audio.playing()[0];audio.fail=false;now+=6000;await tap();await audio.tick();audio.finishFades();assert.equal(audio.playing().length,1);assert.notEqual(audio.playing()[0],before);
setMusicScene(null);assert.equal(audio.playing().length,0);
Date.now=saved.now;globalThis.fetch=saved.fetch;Math.random=saved.random;
console.log('OK BGM 操作時解禁・タブ移動で同じ曲・試合の出入りはクロスフェード・画面操作で音源を止めない・割り込みから回復・作り直し・読込失敗の再試行・設定オフ');
