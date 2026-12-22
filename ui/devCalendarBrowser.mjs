// 開発メニューの表示と、通常の日送りとの一致を Edge/Chrome で確認する。
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,extname,sep} from 'node:path';

const root=resolve('.'),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+(path==='/'?'/game.html':path));
  if(!file.startsWith(root+sep))throw Error('path');
  const data=await readFile(file);res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(data);
}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port,profile=await mkdtemp(join(tmpdir(),'hsf-devdate-'));
const edge=[process.env.EDGE_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
if(!edge){server.close();throw Error('Edge/Chrome が見つかりません');}
const browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),check=(v,m)=>{if(!v)throw Error(m);};
let socket;
try{
  const portFile=join(profile,'DevToolsActivePort');
  for(let i=0;i<150&&!existsSync(portFile);i++)await sleep(100);
  check(existsSync(portFile),'ブラウザ起動失敗');
  const port=(await readFile(portFile,'utf8')).split(/\r?\n/)[0],pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
  let serial=0;const pending=new Map();
  socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};
  const send=(method,params={})=>new Promise((r,j)=>{const id=++serial;pending.set(id,{resolve:r,reject:j});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
  const wait=async expression=>{for(let i=0;i<900;i++){try{if(await evaluate(expression))return;}catch{}await sleep(100);}throw Error('待機失敗 '+expression+' '+await evaluate('document.body.innerText.slice(0,700)'));};
  const click=async selector=>{const q='document.querySelector('+JSON.stringify(selector)+')';await wait('!!('+q+')');await evaluate('('+q+').click()');};
  const button=async word=>{const q='[...document.querySelectorAll("button")].find(b=>!b.disabled&&b.getClientRects().length&&b.textContent.trim()==='+JSON.stringify(word)+')';await wait('!!('+q+')');await evaluate('('+q+').click()');};
  const go=async path=>{await send('Page.navigate',{url:'about:blank'});await wait('location.href==="about:blank"');await send('Page.navigate',{url:origin+path});await wait('location.href==='+JSON.stringify(origin+path)+'&&document.readyState==="complete"');};
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:false});
  await go('/game.html');await wait('!!document.querySelector("#app button")');
  await evaluate(`(async()=>{const {newSeasonState,openState}=await import('./sim/session.js');const {createStore}=await import('./sim/store.js');const s=openState(newSeasonState(842,{pref:'kanagawa',schoolKind:'public',level:'strong'}));await createStore().save(s,'manual1',null);})()`);
  const resume=async()=>{await button('▶ はじめる');await wait(`!!document.querySelector('.mode-footer .title-actions button:nth-child(2):not(:disabled)')`);await click('.mode-footer .title-actions button:nth-child(2)');
    await sleep(500);if(await evaluate('!!document.querySelector(".mode-grid,.title-mode")'))await click('.mode-footer .title-actions button:nth-child(2)');
    for(let i=0;i<150&&!await evaluate('!!document.querySelector(".home-screen")');i++){
      const q='[...document.querySelectorAll("button")].find(b=>!b.disabled&&b.getClientRects().length&&["結果を見る","まとめて飛ばす","次へ","確認して続ける","ホームへ","続ける"].includes(b.textContent.trim()))';
      if(await evaluate('!!('+q+')'))await evaluate('('+q+').click()');await sleep(400);
    }await wait('!!document.querySelector(".home-screen")');};
  await go('/game.html');await resume();check(!await evaluate(`!!document.querySelector('[aria-label="開発メニュー"]')`),'通常画面に開発メニュー');
  await go('/game.html?dev=1');await resume();await click('[aria-label="開発メニュー"]');
  await wait(`!!document.querySelector('dialog[aria-label="開発メニュー"][open]')`);
  check(await evaluate(`document.querySelector('dialog[aria-label="開発メニュー"] [role="alert"]').textContent.includes('警告')`),'警告');
  const date=await evaluate(`(async()=>{const {createStore}=await import('./sim/store.js');const {stepDay}=await import('./sim/session.js');const {dueMatch}=await import('./sim/competitions.js');const {calendar}=await import('./sim/clock.js');let {state}=await createStore().load('manual1');const target=state.clock.day+2;while(state.clock.day<target){const r=stepDay(state);if(!r.advanced)break;state=r.state;if(r.stop||dueMatch(state))break;}window.__expected=state;const d=calendar(target);return d.year+'-'+String(d.month).padStart(2,'0')+'-'+String(d.date).padStart(2,'0');})()`);
  await evaluate(`(()=>{const e=document.querySelector('dialog[aria-label="開発メニュー"] input[type=date]');e.value=${JSON.stringify(date)};e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await evaluate(`document.querySelectorAll('dialog[aria-label="開発メニュー"] input[type=checkbox]').forEach(e=>{if(e.checked)e.click();})`);await sleep(200);
  await button('警告を確認して進める');await wait(`document.querySelector('dialog[aria-label="開発メニュー"] [role="status"]').textContent.includes('進めました')||document.querySelector('dialog[aria-label="開発メニュー"] [role="status"]').textContent.includes('停止')`);
  const differences=await evaluate(`(async()=>{const {createStore}=await import('./sim/store.js');const {state}=await createStore().load('manual1');state.meta.playSec=0;window.__expected.meta.playSec=0;const out=[];function compare(a,b,path){if(out.length>=12||a===b)return;if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const k of new Set([...Object.keys(a),...Object.keys(b)]))compare(a[k],b[k],path+'.'+k);}else out.push([path,String(a).slice(0,80),String(b).slice(0,80)]);}compare(state,window.__expected,'state');return out;})()`);
  check(!differences.length,'通常の日送りとの差 '+JSON.stringify(differences));
  console.log('OK 通常時は非表示、?dev=1 の表示・警告・日送り（切替オフ）・通常処理との一致');
  // 弱小校を 4/1 から年度末まで、切替を両方オンにして通す（YEAR=1。B205）。
  if(process.env.YEAR){
    await evaluate(`(async()=>{const {newSeasonState,openState}=await import('./sim/session.js');const {createStore}=await import('./sim/store.js');const store=createStore();await store.save(openState(newSeasonState(${Number(process.env.SEED||205)},{pref:'kanagawa',schoolKind:'public',level:'weak'})),'manual1',null).catch(async()=>{await store.remove('manual1');await store.save(openState(newSeasonState(${Number(process.env.SEED||205)},{pref:'kanagawa',schoolKind:'public',level:'weak'})),'manual1',null);});})()`);
    await go('/game.html?dev=1');await resume();
    const began=Date.now(),stops=[],status='document.querySelector(\'dialog[aria-label="開発メニュー"] [role="status"]\').textContent';
    let notices=0,games=0;
    for(;;){
      await click('[aria-label="開発メニュー"]');
      await evaluate(`(()=>{const e=document.querySelector('dialog[aria-label="開発メニュー"] input[type=date]');e.value='2027-03-31';e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
      await sleep(200);await button('警告を確認して進める');
      for(let i=0;;i++){const t=await evaluate(status);if(t&&!t.includes('進行中'))break;if(i>12000)throw Error('通しが終わらない '+t);await sleep(100);}
      const text=await evaluate(status),counts=await evaluate(`document.querySelector('dialog[aria-label="開発メニュー"]').textContent.match(/通知 (\\d+)件・試合 (\\d+)試合/)?.slice(1)`);
      stops.push(text);if(counts){notices+=+counts[0];games+=+counts[1];}
      console.log('停止',text,counts);
      if(text.includes('年度末')||text.includes('指定日まで')||stops.length>5)break;
      await evaluate(`document.querySelector('dialog[aria-label="開発メニュー"]').close()`);
    }
    console.log(JSON.stringify({stops:stops.length,notices,games,seconds:Math.round((Date.now()-began)/1000)}));
    check(await evaluate(`!!document.querySelector('.season-review,[class*="review"]')||document.body.innerText.includes('翌年度')`),'年度末の画面がない');
    const summary=await evaluate(`(async()=>{const {createStore}=await import('./sim/store.js');const {checkState}=await import('./sim/check.js');const {state}=await createStore().load('manual1');return {day:state.clock.day,problems:checkState(state),official:Object.values(state.matches).filter(m=>m.own&&state.comps[m.comp].profile).length,open:Object.values(state.matches).filter(m=>m.res===null&&m.day<=state.clock.day&&(m.home===state.ownSchool||m.away===state.ownSchool)).length};})()`);
    console.log(JSON.stringify(summary));check(!summary.problems.length&&!summary.open,'整合性');
  }
  await Promise.race([send('Browser.close'),sleep(1200)]);
}finally{socket?.close();browser.kill();browser.unref();server.closeAllConnections();server.close();if(profile.startsWith(join(tmpdir(),'hsf-devdate-')))await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:250}).catch(()=>{});}
