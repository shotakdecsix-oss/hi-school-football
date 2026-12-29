import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../../game-sw.js',import.meta.url),'utf8'),handlers={},store=new Map();let downloads=0;
const cache={match:async key=>store.get(key)?.clone(),put:async(key,value)=>store.set(key,value.clone())};
vm.runInNewContext(source,{URL,Request,Response,Headers,fetch:async()=>{downloads++;return new Response('0123456789',{headers:{'Content-Type':'audio/mpeg'}})},caches:{open:async()=>cache},self:{location:new URL('https://test/game-sw.js'),addEventListener:(n,f)=>handlers[n]=f}});
async function get(range){let response;handlers.fetch({request:new Request('https://test/assets/audio/bgm01.mp3',{headers:range?{Range:range}:{}}),respondWith:p=>response=p});return await response;}
let r=await get('bytes=2-5');assert.equal(r.status,206);assert.equal(r.headers.get('content-range'),'bytes 2-5/10');assert.equal(await r.text(),'2345');r=await get('bytes=-3');assert.equal(await r.text(),'789');assert.equal(downloads,1);r=await get('bytes=99-');assert.equal(r.status,416);r=await get();assert.equal(await r.text(),'0123456789');
console.log('OK PWA 音声の範囲応答と再利用');
