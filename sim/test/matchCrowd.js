// 音の部品は状態を持つので、run.js からは別プロセスで動かす。
import assert from 'node:assert/strict';
import {setMusicScene,primeEffects,audioDiagnostics} from '../../ui/sound.js';
import {setCrowd,playGoalSound,CROWD_SOUND_KEY} from '../../ui/crowdSound.js';
import {crowdLevel} from '../../ui/matchCrowd.js';
import {EV} from '../../engine/consts.js';
import {installAudio} from './audioMock.js';
import {BGM} from '../../ui/bgmScenes.js';
BGM.base=''; // ここは Blob が無いときの動き（同梱の音）を見る
const entries=new Map(),doc=new EventTarget(),win=new EventTarget();doc.hidden=false;globalThis.document=doc;
globalThis.addEventListener=(...a)=>win.addEventListener(...a);
globalThis.localStorage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};
const audio=installAudio(),sleep=ms=>new Promise(r=>setTimeout(r,ms));

const view=(x,events=[],extra={})=>({frame:{t:1000,ball:[x,0,0]},events,...extra});
assert.equal(crowdLevel(view(0)),0);assert.ok(crowdLevel(view(36))>0&&crowdLevel(view(36))<crowdLevel(view(-48)));
assert.equal(crowdLevel(view(0,[],{coming:[1040,0,9]})),.75);assert.equal(crowdLevel(view(0,[[990,EV.SHOT,0,9]])),1);
assert.equal(crowdLevel(view(0,[[100,EV.SHOT,0,9]])),0,'飛ばした分は鳴らさない');assert.equal(crowdLevel(view(48,[],{finished:true})),0);

primeEffects();setMusicScene('match');doc.dispatchEvent(new Event('touchend'));await sleep(10);
const music=()=>audio.playing().filter(s=>s.to.gain);
const bed=()=>audio.playing().filter(s=>!s.to.gain);
const song=music()[0];assert.ok(song);
const key={};setCrowd(key,0);await sleep(10);
assert.equal(song.stopAt,audio.contexts[0].currentTime+1,'試合に入ると1秒でフェードアウト');assert.deepEqual(song.to.gain.ramps.at(-1),[0,1]);
assert.equal(bed().length,1,'場内の音');audio.finishFades();assert.equal(music().length,0);assert.match(audioDiagnostics().bgm,/試合中は停止/);
const gain=bed()[0].to,level=()=>bed()[0];assert.ok(gain);
const bedGain=()=>audio.contexts[0].bedGain.gain.value;
audio.contexts[0].bedGain=level().to.next;
const low=bedGain();setCrowd(key,1);const high=bedGain();assert.ok(high>low*1.5,'シュートで高まる');
for(let i=0;i<50;i++)setCrowd(key,i%2);setCrowd(key,0);assert.equal(bed().length,1,'早送りで音源は増えない');assert.equal(bedGain(),low);
setCrowd(key,0,undefined,true);const extreme=bedGain();assert.ok(extreme>high,'エクストリーム中は最高潮より大きい');
for(let i=0;i<50;i++)setCrowd(key,i%2,undefined,true);assert.equal(bedGain(),extreme,'発動中は早送りでも一定');
setCrowd(key,0);assert.equal(bedGain(),low,'終われば戻る');setCrowd(key,0,undefined,true);
const stop=playGoalSound();await sleep(10);assert.ok(bedGain()>extreme,'得点はエクストリームより大きい');setCrowd(key,0);
assert.deepEqual(audio.samples().filter(n=>n==='goal'||n==='cheer').slice(-2),['goal','cheer']);
const roar=audio.sources.filter(s=>s.buffer?.name==='goal').at(-1);stop();assert.ok(!roar.stopped,'演出が消えても余韻は残る');
await sleep(3600);assert.equal(bedGain(),low,'ゆっくり戻る');
setCrowd(key,-1);assert.equal(bedGain(),0,'試合終了で消す');setCrowd(key,0);
entries.set('hsf:ui:'+CROWD_SOUND_KEY,'false');setCrowd(key,1);assert.equal(bed().length,0,'歓声オフ');entries.set('hsf:ui:'+CROWD_SOUND_KEY,'true');setCrowd(key,0);await sleep(10);assert.equal(bed().length,1);
setCrowd(key,null);assert.equal(bed().length,0);assert.ok(roar.stopped);setMusicScene('home');await sleep(450);audio.finishFades();
assert.equal(music().length,1,'試合を出ると BGM が戻る');assert.notEqual(music()[0].buffer,song.buffer);
console.log('OK 試合中は BGM なし・場内の音の高まりと得点・早送り・歓声オフ');
