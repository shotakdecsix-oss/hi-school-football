// 場面の曲（Blob）。別プロセスで動かす（音の部品は状態を持つ）。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {BGM,TRACKS,POOL,POOL_START,hsScene,screenScene,SCREENS} from '../../ui/bgmScenes.js';
import {hsCrowd,successCrowd,proCrowd,nationalCrowd,LEVELS} from '../../ui/matchLevel.js';
import {installAudio} from './audioMock.js';
assert.equal(TRACKS.match,null);
for(const mode of Object.values(SCREENS))for(const group of Object.values(mode))assert.ok(group in TRACKS||group in POOL_START);
// 各モードの画面がすべて表にある。
for(const [mode,file] of [['success','successApp'],['pro','proApp'],['national','nationalApp']]){
 const text=await readFile(new URL(`../../ui/${file}.js`,import.meta.url),'utf8');
 for(const [,name] of text.matchAll(/screen ?===? ?'(\w+)'/g))if(name!=='boot')assert.ok(SCREENS[mode][name],`${mode} ${name}`);
}
assert.equal(screenScene('pro','boot'),null);assert.equal(screenScene('pro','home'),'club');assert.equal(hsScene({}),'daily');assert.equal(hsScene({national:true}),'national');assert.equal(hsScene({sad:true}),'sad');
// 場内の音の段。
const cup=(code,round)=>({matches:{m:{comp:'c',round}},comps:{c:{code,kind:'cup',plan:{days:[0,1,2,3,4]}}}}),lv=(s,x={})=>hsCrowd(s,{id:'m',venue:'turf',...x}).level;
assert.deepEqual([lv(cup('interhigh',1)),lv(cup('interhigh',4)),lv(cup('championship',5)),lv(cup('national',1)),lv(cup('interhighNational',4))],[2,3,3,4,5]);
assert.equal(lv({matches:{m:{comp:'c'}},comps:{c:{code:'league',kind:'league'}}}),2);assert.equal(lv(cup('interhigh',5),{practice:true}),1);assert.equal(lv({matches:{},comps:{}}),1);assert.equal(hsCrowd(null,{venue:'pro'},true).level,4);
assert.deepEqual([{camp:true},{sub:true},{ntCup:{}},{ntGame:0},{cup:{stage:3}},{cup:{stage:0}}].map(p=>successCrowd({},p).level),[1,1,5,4,4,3]);
const league=(n,a)=>({seed:1,club:{name:'A'},league:{clubs:['A','B','C','D'].map(name=>({name})),schedule:Array.from({length:n},()=>[[0,1],[2,3]]),results:Array.from({length:n},(_,i)=>[i<a?[1,0]:[0,0],[0,0]])}});
assert.equal(proCrowd(league(37,37),{opponent:'B'}).level,3,'もう決まっている');assert.equal(proCrowd(league(37,1),{opponent:'B'}).level,4,'最終節で決まる');assert.equal(proCrowd(league(10,3),{opponent:'B'}).level,3);
assert.deepEqual([nationalCrowd({label:'friendly'}).level,nationalCrowd({label:'wc'}).level],[4,5]);assert.ok(LEVELS[1].bed[1]<LEVELS[3].bed[0]);
const entries=new Map(),doc=new EventTarget(),win=new EventTarget();doc.hidden=false;globalThis.document=doc;
globalThis.addEventListener=(...a)=>win.addEventListener(...a);
globalThis.localStorage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};
const audio=installAudio(),urls=[],mockFetch=globalThis.fetch;let offline=false;
globalThis.fetch=async u=>{urls.push(String(u));if(offline)throw new TypeError('offline');return mockFetch(u);};
const {setMusicScene,primeEffects,holdMusicScene,audioDiagnostics,rotationTick,ROTATE}=await import('../../ui/sound.js');
const {setCrowd}=await import('../../ui/crowdSound.js');
BGM.base='https://blob.test';
const wait=async()=>{for(let i=0;i<4;i++)await audio.tick();},music=()=>audio.playing().filter(s=>s.to.gain),done=()=>audio.finishFades();
primeEffects();setMusicScene('title');doc.dispatchEvent(new Event('touchend'));await wait();
const tracks=()=>urls.filter(u=>u.includes('/bgm/'));
assert.deepEqual(tracks(),['https://blob.test/bgm/reboot.mp3']);assert.equal(music().length,1);
const ctx=audio.contexts[0];ctx.currentTime=0.00005; // mock の曲は 100 サンプル
setMusicScene('title');await wait();assert.equal(tracks().length,1,'同じ組は続ける');
setMusicScene('vs');await wait();done();assert.match(tracks().at(-1),/survive/);assert.equal(music().length,1);
setMusicScene('title');await wait();done();assert.equal(music().length,1);assert.ok(music()[0].offset>0,'前の組に戻ったら続きから');
// VS紹介は優先。試合画面に入ると下げ、試合の曲は読まない。
const a={},v={};holdMusicScene(a,'match');holdMusicScene(v,'vs',1);await new Promise(r=>setTimeout(r,300));await wait();done();assert.match(tracks().at(-1),/survive/);
const key={};setCrowd(key,0);holdMusicScene(v,null);await new Promise(r=>setTimeout(r,300));await wait();done();assert.equal(music().length,0);assert.ok(!tracks().some(u=>u.includes('speedrush')));
setCrowd(key,null);holdMusicScene(a,null);
// オフライン: 例外を出さず、無音のまま。
await new Promise(r=>setTimeout(r,400));offline=true;setMusicScene('sad');await wait();assert.match(tracks().at(-1),/komorebi/);assert.match(audioDiagnostics().error,/offline/);
assert.equal(music().length,0,'無音のまま続ける');
// ふだんプール: 3分で曲の切れ目に次へ。他の場面の間は数えず、戻ったら同じ曲の続き。
offline=false;audio.seconds=100;ROTATE.after=180;const c=audio.contexts[0];c.currentTime=1000;
const playingName=()=>music().at(-1).buffer.name,go=async t=>{c.currentTime=t;rotationTick();await wait();rotationTick();await wait();};
setMusicScene(null);setMusicScene('club');await wait();done();assert.equal(playingName(),'roulette','サクセス・Jは roulette から');
setMusicScene(null);setMusicScene('daily');await wait();done();assert.equal(playingName(),'iihi','高校は iihi から');
await go(1100);setMusicScene('daily');await go(1150);assert.equal(playingName(),'iihi','3分までは同じ曲');
setMusicScene('sad');await wait();done();await go(5000);assert.equal(playingName(),'komorebi','特別な場面は切り替えない');
setMusicScene('daily');await wait();done();assert.equal(playingName(),'iihi');assert.ok(music()[0].offset>0,'続きから');
// ここまで151秒。続きは51秒の位置からで、切れ目は49秒後（合計200秒）。
const fetched=()=>tracks().filter(u=>u.includes('roulette')).length,n=fetched();
await go(5010);assert.equal(fetched(),n,'早すぎる読込はしない');
await go(5025);await go(5045);assert.equal(fetched(),n+1);assert.equal(music().length,1,'切れ目までは今の曲');
await go(5048.5);assert.equal(music().length,2,'切れ目でクロスフェード');done();
assert.equal(playingName(),'roulette');assert.equal(music()[0].offset,0);
// 次が読めなければ今の曲を続ける。
offline=true;const start=c.currentTime;await go(start+175);await go(start+199.5);assert.equal(music().length,1);assert.equal(playingName(),'roulette');
offline=false;await go(start+275);await go(start+295);await go(start+299.5);done();assert.equal(playingName(),'reboot');
console.log('OK 場面の曲: 対応表・同じ組は継続・続きから・VS紹介・試合中は無音・オフライン');
process.exit(0);
