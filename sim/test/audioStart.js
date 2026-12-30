// 起動直後: 操作（再開）と曲の読込・展開がどの順でも鳴り出す。別プロセスで動かす（音の部品は状態を持つ）。
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {installAudio} from './audioMock.js';
const order=process.argv[2];
if(!order){
 for(const o of ['resume-first','decode-first','resume-refused','scene-late','clock-frozen','load-hang'])execFileSync(process.execPath,[fileURLToPath(import.meta.url),o],{stdio:'inherit'});
 console.log('OK 起動直後の順序・再開の失敗・時計の停止・読込の固まり');
}else{
 const entries=new Map(),doc=new EventTarget(),win=new EventTarget();doc.hidden=false;globalThis.document=doc;
 globalThis.addEventListener=(...a)=>win.addEventListener(...a);
 globalThis.localStorage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};
 let now=1e6;Date.now=()=>now;
 const session={type:'auto'};globalThis.navigator.audioSession=session;
 const audio=installAudio(),{setMusicScene,primeEffects}=await import('../../ui/sound.js');
 const fire=async type=>{doc.dispatchEvent(new Event(type));await audio.tick();await audio.tick();};
 const ctx=()=>audio.contexts.at(-1),sounding=()=>ctx()?.state==='running'&&audio.playing().length===1;
 const realFetch=globalThis.fetch,realResume=AudioContext.prototype.resume;
 let openFetch,openResume;
 if(order==='resume-first'){const gate=new Promise(r=>openFetch=r);globalThis.fetch=async u=>{await gate;return realFetch(u)};}
 if(order==='decode-first')AudioContext.prototype.resume=function(){return new Promise(r=>openResume=()=>{this.set('running');r()})};
 if(order==='resume-refused')audio.resumeFails=true;
 if(order==='load-hang'){let n=0;globalThis.fetch=u=>String(u).includes('bgm')&&!n++?new Promise(()=>{}):realFetch(u);}
 primeEffects();if(order!=='scene-late')setMusicScene('home');
 await fire('pointerdown');assert.equal(audio.contexts.length,0,'タッチの pointerdown では始めない');
 await fire('touchend');
 if(order==='resume-first'){assert.equal(ctx().state,'running');assert.equal(audio.playing().length,0);openFetch();await audio.tick();await audio.tick();}
 if(order==='decode-first'){assert.equal(ctx().state,'suspended');openResume();await audio.tick();}
 if(order==='resume-refused'){assert.equal(ctx().state,'suspended');audio.resumeFails=false;await fire('click');}
 if(order==='scene-late'){setMusicScene('home');await audio.tick();await audio.tick();}
 if(order==='load-hang'){assert.equal(audio.playing().length,0);now+=21000;await fire('click');}
 assert.ok(sounding(),order);
 assert.equal(session.type,'playback','マナーモードでも鳴る指定');
 if(order==='clock-frozen'){const old=ctx();win.dispatchEvent(new Event('pageshow'));await new Promise(r=>setTimeout(r,800));await fire('click');assert.notEqual(ctx(),old,'時計が止まった context は作り直す');assert.ok(sounding());}
}
