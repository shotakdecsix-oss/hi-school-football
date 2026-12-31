// Edge/Chrome の WebGL 無効環境で、実際の試合が 2D に切り替わることを確認する。
// node ui/webglFallbackBrowser.mjs [school|success|league|all]
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,extname,sep} from 'node:path';

const root=resolve('.'),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+(path==='/'?'/game.html':path));
  if(!file.startsWith(root+sep))throw Error('path');
  const data=await readFile(file);res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(data);
}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port,profile=await mkdtemp(join(tmpdir(),'hsf-webgl-'));
const edge=[process.env.EDGE_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
if(!edge){server.close();throw Error('Edge/Chrome が見つかりません');}
const browser=spawn(edge,['--headless=new','--disable-gpu','--disable-webgl','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),check=(v,m)=>{if(!v)throw Error(m);};
let socket;
try{
  const portFile=join(profile,'DevToolsActivePort');
  for(let i=0;i<150&&!existsSync(portFile);i++)await sleep(100);
  check(existsSync(portFile),'ブラウザ起動失敗');
  const port=(await readFile(portFile,'utf8')).split(/\r?\n/)[0],pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
  let serial=0;const pending=new Map(),errors=[];
  socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);};
  const send=(method,params={})=>new Promise((r,j)=>{const id=++serial;pending.set(id,{resolve:r,reject:j});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
  const wait=async expression=>{for(let i=0;i<900;i++){try{if(await evaluate(expression))return;}catch{}await sleep(100);}throw Error('待機失敗 '+expression+' '+await evaluate('document.body.innerText.slice(0,900)'));};
  const click=async selector=>{const q='document.querySelector('+JSON.stringify(selector)+')';await wait('!!('+q+')');await evaluate('('+q+').click()');};
  const button=async (word,partial=false)=>{const q='[...document.querySelectorAll("button")].find(b=>!b.disabled&&b.getClientRects().length&&'+(partial?'b.textContent.includes(':'b.textContent.trim()===')+JSON.stringify(word)+(partial?')':'')+')';await wait('!!('+q+')');await evaluate('('+q+').click()');};
  const go=async path=>{await send('Page.navigate',{url:'about:blank'});await wait('location.href==="about:blank"');await send('Page.navigate',{url:origin+path});await wait('location.pathname==='+JSON.stringify(path.split('?')[0])+'&&document.readyState==="complete"');};
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:false});
  await go('/game.html');check(await evaluate(`document.createElement('canvas').getContext('webgl2')===null`),'WebGL が無効であること');
  const selected=process.argv[2]||'all';
  for(const mode of ['school','success','league']){
    if(selected!=='all'&&selected!==mode)continue;
    if(mode==='school'){
      await evaluate(`(async()=>{const {newSeasonState,openState}=await import('./sim/session.js');const {advanceDay}=await import('./sim/advance.js');const {createStore}=await import('./sim/store.js');let s=openState(newSeasonState(842,{pref:'kanagawa',schoolKind:'public',level:'strong'}));for(let i=0;i<31;i++){const r=advanceDay(s,{force:true});if(!r.advanced)throw Error(r.reason);s=r.state;}await createStore().save(s,'manual1',null);})()`);
      await go('/game.html');await button('モード選択へ');await click('.mode-footer .title-actions button:nth-child(2)');
      for(let i=0;i<150&&!await evaluate('!!document.querySelector(".home-screen")');i++){
        const q='[...document.querySelectorAll("button")].find(b=>!b.disabled&&b.getClientRects().length&&["結果を見る","まとめて飛ばす","次へ","確認して続ける","ホームへ","続ける"].includes(b.textContent.trim()))';
        if(await evaluate('!!('+q+')'))await evaluate('('+q+').click()');await sleep(400);
      }
      await button('試合',true);await click('.match-preparation .screen-tabs button.primary');
    }else if(mode==='success'){
      await go('/success.html?go=new');await click('.sx-form button:not([type])');await click('.sx-offer');await button('このクラブに入団する');await click('.sx-focus-cards button');
      await button('キャンプ');
      for(let week=0;week<3;week++){await click('.sx-training-scenes button');await button(week===2?'練習して練習試合へ':'今週を練習する');if(week<2)await button('次の週へ');}
      await button('フル');
      await button('試合開始');
    }else{
      await go('/pro.html?go=new');await button('卒業生なし');await click('.pro-club');await button('▶ 始める');await button('試合を観戦');
    }
    await wait(`!!document.querySelector('.pitch-fallback-notice')&&!!document.querySelector('[aria-label="試合の2Dピッチ"]')`);
    check(await evaluate(`!document.querySelector('.pitch3d-canvas')&&document.querySelector('.pitch-fallback-notice').textContent.includes('2D')`),mode+' 2D表示');
    if(process.env.UI_CAPTURE_DIR){await mkdir(process.env.UI_CAPTURE_DIR,{recursive:true});const {data}=await send('Page.captureScreenshot',{format:'png'});await writeFile(join(process.env.UI_CAPTURE_DIR,mode+'.png'),Buffer.from(data,'base64'));}
    console.log('OK WebGL 無効 '+mode+' → 2D・案内表示');
  }
  check(!errors.length,'画面例外 '+errors.join('/'));
  await Promise.race([send('Browser.close'),sleep(1200)]);
}finally{socket?.close();browser.kill();browser.unref();server.closeAllConnections();server.close();if(profile.startsWith(join(tmpdir(),'hsf-webgl-')))await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:250}).catch(()=>{});}
