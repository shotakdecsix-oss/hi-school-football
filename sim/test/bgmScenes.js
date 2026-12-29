// 場面の曲（Blob）。別プロセスで動かす（音の部品は状態を持つ）。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {BGM,TRACKS,hsScene,screenScene,SCREENS} from '../../ui/bgmScenes.js';
import {installAudio} from './audioMock.js';
assert.equal(BGM.matchMusic,false);
for(const mode of Object.values(SCREENS))for(const group of Object.values(mode))assert.ok(TRACKS[group]);
// 各モードの画面がすべて表にある。
for(const [mode,file] of [['success','successApp'],['pro','proApp'],['national','nationalApp']]){
 const text=await readFile(new URL(`../../ui/${file}.js`,import.meta.url),'utf8');
 for(const [,name] of text.matchAll(/screen ?===? ?'(\w+)'/g))if(name!=='boot')assert.ok(SCREENS[mode][name],`${mode} ${name}`);
}
assert.equal(screenScene('pro','boot'),null);assert.equal(hsScene({page:'ホーム'}),'title');assert.equal(hsScene({page:'ホーム',national:true}),'national');assert.equal(hsScene({page:'戦術',sad:true}),'sad');
const entries=new Map(),doc=new EventTarget(),win=new EventTarget();doc.hidden=false;globalThis.document=doc;
globalThis.addEventListener=(...a)=>win.addEventListener(...a);
globalThis.localStorage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};
const audio=installAudio(),urls=[],mockFetch=globalThis.fetch;let offline=false;
globalThis.fetch=async u=>{urls.push(String(u));if(offline)throw new TypeError('offline');return mockFetch(u);};
const {setMusicScene,primeEffects,holdMusicScene,audioDiagnostics}=await import('../../ui/sound.js');
const {setCrowd}=await import('../../ui/crowdSound.js');
BGM.base='https://blob.test';
const wait=async()=>{for(let i=0;i<4;i++)await audio.tick();},music=()=>audio.playing().filter(s=>s.to.gain),done=()=>audio.finishFades();
primeEffects();setMusicScene('title');doc.dispatchEvent(new Event('touchend'));await wait();
const tracks=()=>urls.filter(u=>u.includes('/bgm/'));
assert.deepEqual(tracks(),['https://blob.test/bgm/reboot.mp3']);assert.equal(music().length,1);
const ctx=audio.contexts[0];ctx.currentTime=0.00005; // mock の曲は 100 サンプル
setMusicScene('title');await wait();assert.equal(tracks().length,1,'同じ組は続ける');
setMusicScene('manage');await wait();done();assert.match(tracks().at(-1),/roulette/);assert.equal(music().length,1);
setMusicScene('title');await wait();done();assert.equal(music().length,1);assert.ok(music()[0].offset>0,'前の組に戻ったら続きから');
// VS紹介は優先。試合画面に入ると下げ、試合の曲は読まない。
const a={},v={};holdMusicScene(a,'match');holdMusicScene(v,'vs',1);await new Promise(r=>setTimeout(r,300));await wait();done();assert.match(tracks().at(-1),/survive/);
const key={};setCrowd(key,0);holdMusicScene(v,null);await new Promise(r=>setTimeout(r,300));await wait();done();assert.equal(music().length,0);assert.ok(!tracks().some(u=>u.includes('speedrush')));
setCrowd(key,null);holdMusicScene(a,null);
// オフライン: 例外を出さず、無音のまま。
await new Promise(r=>setTimeout(r,400));offline=true;setMusicScene('sad');await wait();assert.match(tracks().at(-1),/komorebi/);assert.match(audioDiagnostics().error,/offline/);
assert.equal(music().length,0,'無音のまま続ける');
console.log('OK 場面の曲: 対応表・同じ組は継続・続きから・VS紹介・試合中は無音・オフライン');
process.exit(0);
