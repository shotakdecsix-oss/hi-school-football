import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../../game-sw.js',import.meta.url),'utf8');
const handlers={}, deleted=[],messages=[];let fail=false,skipped=false,clientURL='https://test/game.html',windows=1;
const cache={addAll:async requests=>{assert.ok(requests.length>50);if(fail)throw new Error('offline');},match:async()=>new Response('cached')};
vm.runInNewContext(source,{URL,Request,Response,fetch:async()=>new Response('network'),caches:{open:async()=>cache,keys:async()=>['other-app','hsf-game-old'],delete:async key=>deleted.push(key)},
  self:{location:new URL('https://test/game-sw.js'),addEventListener:(name,fn)=>handlers[name]=fn,
    skipWaiting:async()=>{skipped=true;},clients:{get:async()=>({url:clientURL}),matchAll:async()=>Array.from({length:windows},()=>({url:'https://test/game.html'}))}}});
async function event(name,extra={}){let task;handlers[name]({waitUntil:p=>task=p,...extra});return task;}
await event('install');fail=true;await assert.rejects(event('install'),/offline/);assert.equal(skipped,false);
await event('activate');assert.deepEqual(deleted,['hsf-game-old']);
windows=2;await event('message',{data:'activate',ports:[{postMessage:m=>messages.push(m)}]});assert.equal(skipped,false);assert.equal(messages.at(-1),'busy');
windows=1;await event('message',{data:'activate',ports:[{postMessage:m=>messages.push(m)}]});assert.equal(skipped,true);assert.equal(messages.at(-1),'ready');
async function fetchText(path,owner,mode='cors',destination='script'){
  clientURL=`https://test/${owner}`;let response;
  handlers.fetch({request:{url:`https://test/${path}`,method:'GET',mode,destination},clientId:'id',respondWith:p=>response=p});
  return response?(await(await response).text()):'untouched';
}
assert.equal(await fetchText('ui/app.js','game.html'),'cached');
assert.equal(await fetchText('engine/match.js','sim/matchWorker.js'),'cached');
assert.equal(await fetchText('game.html?debug=1','', 'navigate'),'cached');
assert.equal(await fetchText('engine/match.js','tools/viewer.html'),'network');
assert.equal(await fetchText('docs/README.md','game.html'),'untouched');
console.log('OK SW配信範囲・Worker依存・クエリ・資料/ツール除外・準備失敗・複数画面の更新拒否');
