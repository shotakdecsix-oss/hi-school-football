// / と開発ページ、直開き、代表の明示的な再開、オフラインを確認する。
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,extname,sep} from 'node:path';

const root=resolve('.'), mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
  try{
    const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=resolve(root,'.'+(path==='/'?'/index.html':path));
    if(!file.startsWith(root+sep))throw Error('path');
    const data=await readFile(file);
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(data);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(join(tmpdir(),'hsf-entry-'));
const edge=[process.env.EDGE_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
if(!edge){server.close();throw Error('Edge/Chrome が見つかりません');}
const browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)), check=(v,m)=>{if(!v)throw Error(m);};
let socket;
try{
  const portFile=join(profile,'DevToolsActivePort');
  for(let i=0;i<150&&!existsSync(portFile);i++)await sleep(100);
  check(existsSync(portFile),'ブラウザ起動失敗');
  const port=(await readFile(portFile,'utf8')).split(/\r?\n/)[0];
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
  let serial=0;const pending=new Map();
  socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};
  const send=(method,params={})=>new Promise((r,j)=>{const id=++serial;pending.set(id,{resolve:r,reject:j});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const wait=async expression=>{for(let i=0;i<600;i++){try{if(await evaluate(expression))return;}catch{}await sleep(100);}throw Error('待機失敗 '+expression);};
  const go=async path=>{await send('Page.navigate',{url:'about:blank'});await wait('location.href==="about:blank"');await send('Page.navigate',{url:origin+path});};
  const shot=async name=>{if(!process.env.UI_CAPTURE_DIR)return;await mkdir(process.env.UI_CAPTURE_DIR,{recursive:true});const {data}=await send('Page.captureScreenshot',{format:'png'});await writeFile(join(process.env.UI_CAPTURE_DIR,name+'.png'),Buffer.from(data,'base64'));};
  await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
  await go('/');await wait(`location.pathname==='/'&&!!document.querySelector('#app button')`);await shot('title');
  check(await evaluate(`document.title==='高校サッカー監督'`),'タイトル');
  await go('/dev.html');await wait(`location.pathname==='/dev.html'&&!!document.querySelector('a[href="tools/viewer.html"]')`);await shot('dev');
  check(await evaluate(`[...document.querySelectorAll('a')].map(a=>a.getAttribute('href')).join(',')==='game.html,tools/viewer.html,tools/check.html'`),'開発リンク');
  for(const path of ['/national.html','/success.html','/pro.html']){
    await go(path);await wait(`location.pathname==='/game.html'&&!!document.querySelector('#app button')`);
    console.log('OK 直開き '+path+' → /game.html');
  }
  await evaluate(`(async()=>{const {newNational,setSquad}=await import('./sim/national/save.js');const {autoCall}=await import('./sim/national/squad.js');const {beginCycle}=await import('./sim/national/cycle.js');const {createNationalStore}=await import('./sim/national/store.js');let s=newNational(123456,{mode:'history'});s=beginCycle(setSquad(s,autoCall(s.pool,'friendly',{seed:123456,key:'start'})));await createNationalStore().save(s);})()`);
  await go('/national.html');await wait(`location.pathname==='/game.html'&&!!document.querySelector('#app button')`);
  await go('/national.html?go=continue');await wait(`location.pathname==='/national.html'&&!!document.querySelector('.nat-home')`);
  check(!await evaluate(`new URLSearchParams(location.search).has('go')`),'入口パラメータ');
  await go('/');await wait(`location.pathname==='/'&&!!document.querySelector('#app button')`);
  await evaluate(`navigator.serviceWorker.register('./game-sw.js',{scope:'./'}).then(()=>navigator.serviceWorker.ready).then(()=>true)`);
  await send('Network.enable');await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await go('/');await wait(`location.pathname==='/'&&!!document.querySelector('#app button')`);
  check(await evaluate(`!!navigator.serviceWorker.controller`),'オフラインの制御');
  console.log('OK /、/dev.html、代表・サクセス・Jリーグ直開き、保存済み直開き、明示的再開、オフライン /');
  await Promise.race([send('Browser.close'),sleep(1200)]);
}finally{
  socket?.close();browser.kill();browser.unref();server.closeAllConnections();server.close();
  if(profile.startsWith(join(tmpdir(),'hsf-entry-')))await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:250}).catch(()=>{});
}
