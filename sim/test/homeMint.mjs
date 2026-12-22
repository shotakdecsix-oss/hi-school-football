// 高校ホームの横画面と操作を Edge/Chrome で確認する。--images で比較画像を保存する。
import {createServer} from 'node:http';
import {readFile,mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {spawn,execFileSync} from 'node:child_process';
import {resolve,sep,extname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const root=resolve(fileURLToPath(new URL('../../',import.meta.url))),baseline='623d47f2bd7e4a99a069f905d70043330a56b7e3';
const changed=new Set(['ui/dashboard.js','ui/yearCycle.js','ui/trainingScene.js']);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png'};
const server=createServer(async(req,res)=>{
  try{
    let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname),before=path.startsWith('/before/');
    if(before)path=path.slice(7);
    const rel=path.replace(/^\//,''),file=resolve(root,rel);
    if(!file.startsWith(root+sep))throw Error('path');
    const body=before&&changed.has(rel)?execFileSync('git',['show',`${baseline}:${rel}`],{cwd:root,windowsHide:true}):await readFile(file);
    res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(body);
  }catch{res.writeHead(404);res.end();}
});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),images=process.argv.includes('--images');
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`,out=resolve(root,'docs/log/img_2026-12-18_home-mint');
const profile=await mkdtemp(join(tmpdir(),'hsf-home-mint-'));
const exe=[process.env.EDGE_PATH,'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find(p=>p&&existsSync(p));
if(!exe){server.close();throw Error('Edge/Chrome が見つかりません。EDGE_PATH を指定してください。');}
const browser=spawn(exe,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-extensions','--disable-background-networking','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
let stderr='',socket;browser.stderr.on('data',b=>{stderr=(stderr+b).slice(-2000);});
try{
  const portFile=join(profile,'DevToolsActivePort');
  for(let i=0;i<150&&!existsSync(portFile);i++)await sleep(100);
  if(!existsSync(portFile))throw Error('ブラウザ接続失敗 '+stderr);
  const port=(await readFile(portFile,'utf8')).split(/\r?\n/)[0];
  const pages=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
  let serial=0;const pending=new Map();
  socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  await send('Page.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:false});
  if(images)await mkdir(out,{recursive:true});
  async function navigate(query=''){
    const url=`${base}/sim/test/homeMint.html${query}`;await send('Page.navigate',{url});
    for(let i=0;i<300;i++){await sleep(100);try{if(await evaluate(`location.href===${JSON.stringify(url)}&&window.homeReady`))return;}catch{}}
    throw Error('読み込み時間切れ '+query);
  }
  async function shot(name){if(images){const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(out,name+'.png'),Buffer.from(r.data,'base64'));}}
  const check=(v,msg)=>{if(!v)throw Error(msg);};
  const metrics=()=>evaluate(`(()=>{
    const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth;};
    let count=0;const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    for(let t;(t=w.nextNode());){if(!t.textContent.trim()||t.parentElement.closest('script,style,svg,dialog:not([open]),[aria-hidden="true"]'))continue;
      const closed=t.parentElement.closest('details:not([open])');if(closed&&!closed.querySelector(':scope > summary')?.contains(t))continue;
      let l=0,top=0,r=innerWidth,b=innerHeight,hidden=false;
      for(let e=t.parentElement;e;e=e.parentElement){const s=getComputedStyle(e),q=e.getBoundingClientRect();if(s.display==='none'||s.visibility==='hidden'){hidden=true;break;}
        if(/auto|scroll|hidden|clip/.test(s.overflowX)){l=Math.max(l,q.left);r=Math.min(r,q.right);}
        if(/auto|scroll|hidden|clip/.test(s.overflowY)){top=Math.max(top,q.top);b=Math.min(b,q.bottom);}}
      if(hidden)continue;const range=document.createRange();let off=0;
      for(const ch of t.textContent){range.setStart(t,off);off+=ch.length;range.setEnd(t,off);const q=range.getBoundingClientRect();if(!/\\s/.test(ch)&&q.width&&q.right>l&&q.left<r&&q.bottom>top&&q.top<b)count++;}}
    const cards=[...document.querySelectorAll('.home-top .home-card,.home-bottom .home-card')];
    return {count,cards:cards.map(visible),boxes:cards.map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}),
      detail:cards[0]&&[...cards[0].children].map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return [e.className,r.height,s.marginTop,s.marginBottom,s.lineHeight]}),
      scene:visible(document.querySelector('.home-scene')),days:document.querySelectorAll('.home-day').length};})()`);
  for(const [name,query] of [['normal',''],['match','?match=1'],['long','?long=1'],['goal-long','?goal=1&long=1']]){
    await navigate(query);const m=await metrics();await shot(name+'-after');check(m.count<=250,`${name} ${m.count}字`);check(m.cards.length===5&&m.cards.every(Boolean),`${name} カードが画面外 ${JSON.stringify(m)}`);
    check(m.scene&&m.days===7,`${name} 練習窓または日程なし`);console.log(`OK ${name} 844×390 ${m.count}字・5カード・7日・練習窓`);
    if(name==='normal'||name==='match'){await navigate(query?query+'&before=1':'?before=1');await shot(name+'-before');}
  }
  await navigate();
  const click=async s=>{check(await evaluate(`!!document.querySelector(${JSON.stringify(s)})`),'操作対象なし '+s);await evaluate(`document.querySelector(${JSON.stringify(s)}).click()`);await sleep(120);};
  await click('.home-chip[aria-haspopup="dialog"]');check(await evaluate(`!!document.querySelector('.home-guide[open] p')?.textContent`),'案内なし');
  await click('.home-guide-go');check(await evaluate(`homeTest.page()==='戦術'&&!!document.querySelector('.tactics-screen')&&!document.querySelector('.mint-pitch')`),'戦術への遷移または背景分離に失敗');
  await click('.bar-nav button');const day=await evaluate('homeTest.day()');await click('.advance-button');check(await evaluate(`homeTest.day()===${day+1}`),'日送り失敗');
  await click('.home-news-button');check(await evaluate(`!!document.querySelector('.home-news')`),'ニュース遷移失敗');
  await navigate('?match=1');check(await evaluate(`document.querySelector('.advance-button').textContent.includes('公式戦へ')`),'試合当日の操作なし');
  await click('.advance-button');check(await evaluate(`homeTest.page()==='試合'&&!document.querySelector('.mint-pitch')`),'試合への遷移失敗');
  console.log('OK 案内→戦術・日送り・ニュース・公式戦・他画面の背景分離');
  async function waitFor(expression){
    for(let i=0;i<600;i++){await sleep(100);try{if(await evaluate(expression))return;}catch{}}
    throw Error('実画面の待機時間切れ '+expression);
  }
  await send('Page.navigate',{url:base+'/game.html'});
  await waitFor(`!!document.querySelector('.title-mode[aria-label="高校監督"] .title-actions button')`);
  await click('.title-mode[aria-label="高校監督"] .title-actions button');
  await waitFor(`!!document.querySelector('.coach-saves[open] input[name="save-slot"]')`);
  await click('.coach-saves[open] input[name="save-slot"]');
  await click('.coach-saves[open] button[type="submit"]');
  await waitFor(`!!document.querySelector('.shell.mint-pitch .home-screen')`);
  await click('.home-chip[aria-haspopup="dialog"]');await click('.home-guide-go');
  await waitFor(`!!document.querySelector('.tactics-screen')&&!document.querySelector('.mint-pitch')`);
  await click('.bar-nav button');await waitFor(`!!document.querySelector('.shell.mint-pitch .home-screen')`);
  console.log('OK 実ゲームの新規開始・案内・戦術・ホーム復帰');
  await Promise.race([send('Browser.close'),sleep(1500)]);
}finally{
  socket?.close();browser.kill();browser.stderr.destroy();browser.unref();server.closeAllConnections();server.close();server.unref();
  await sleep(500);
  if(resolve(profile).startsWith(resolve(tmpdir(),'hsf-home-mint-')))await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(()=>{});
}
