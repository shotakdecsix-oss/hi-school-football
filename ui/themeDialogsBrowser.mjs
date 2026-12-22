// 実画面でテーマとダイアログを撮影する。node ui/themeDialogsBrowser.mjs before|after
import {createServer} from 'node:http';
import {execFileSync, spawn} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {mkdtemp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve, join, extname, sep} from 'node:path';
import {createHash} from 'node:crypto';

const phase=process.argv[2], baseRef='ec476d88';
if(!['before','after'].includes(phase))throw Error('before または after を指定してください');
const root=resolve('.'), out=resolve(process.env.UI_CAPTURE_DIR||'docs/log/img/theme3');
const changed=new Set(execFileSync('git',['diff','--name-only','-z',baseRef],{encoding:'utf8'}).split('\0').filter(Boolean));
const baseline=new Map(), mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const server=createServer((req,res)=>{
  try{
    let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(path==='/seed'){res.writeHead(200,{'content-type':'text/html'});res.end('<!doctype html><title>確認</title>');return;}
    const before=phase==='before';
    const rel=path.replace(/^\//,''), file=resolve(root,rel);
    if(!file.startsWith(root+sep))throw Error('path');
    if(before&&changed.has(rel)&&!baseline.has(rel))baseline.set(rel,execFileSync('git',['show',baseRef+':'+rel]));
    const body=before&&baseline.has(rel)?baseline.get(rel):readFileSync(file);
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(body);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(join(tmpdir(),'hsf-theme3-'));
const edge=[process.env.EDGE_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
if(!edge){server.close();throw Error('Edge/Chrome が見つかりません');}
const browser=spawn(edge,['--headless=new','--window-size=1280,800','--disable-gpu','--disable-gpu-compositing','--disable-lcd-text','--font-render-hinting=none','--force-color-profile=srgb','--no-first-run','--no-default-browser-check','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const check=(v,m)=>{if(!v)throw Error(m);};
let socket;
try{
  const portFile=join(profile,'DevToolsActivePort');
  for(let i=0;i<150&&!existsSync(portFile);i++)await sleep(100);
  check(existsSync(portFile),'ブラウザ起動失敗');
  const port=(await readFile(portFile,'utf8')).split(/\r?\n/)[0];
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
  let serial=0;const pending=new Map(),errors=[],differences=[],layoutIssues=[];
  socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);
    if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}
    else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
  };
  const send=(method,params={})=>new Promise((r,j)=>{const id=++serial;pending.set(id,{resolve:r,reject:j});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const wait=async expression=>{
    for(let i=0;i<600;i++){try{if(await evaluate(expression))return;}catch{}await sleep(100);}
    throw Error('待機失敗 '+expression+' '+await evaluate('document.body.innerText.slice(0,450)'));
  };
  const navigate=async path=>{await send('Page.navigate',{url:origin+path});await wait('location.origin+location.pathname==='+JSON.stringify(origin+path.split('?')[0])+'&&document.readyState!=="loading"');};
  const click=async selector=>{const q='document.querySelector('+JSON.stringify(selector)+')';await wait('!!('+q+')');await evaluate('('+q+').click()');await sleep(120);};
  const clickText=async text=>{const q='[...document.querySelectorAll("button")].find(e=>!e.disabled&&e.getClientRects().length&&e.textContent.trim()==='+JSON.stringify(text)+')';
    await wait('!!('+q+')');await evaluate('('+q+').click()');await sleep(120);};
  const inspect=async()=>evaluate(`(()=>{
        const root=document.querySelector('dialog[open], .nat-home .pro-overlay .nat-over') ||
          (location.pathname.includes('national')?document.querySelector('.nat-home'):null);
        const a=[];if(!root)return a;
        if(root.matches('dialog, .nat-over')){const r=root.getBoundingClientRect();
          if(r.left<43||r.right>innerWidth-43||r.top<11||r.bottom>innerHeight-20)a.push('安全領域');}
        for(const el of root.querySelectorAll('button,summary,select,input:not([type=checkbox]):not([type=radio])')){
          const r=el.getBoundingClientRect();if(r.width&&r.height&&(r.width<43.9||r.height<43.9))a.push('操作 '+(el.getAttribute('aria-label')||el.textContent.trim().slice(0,18))+' '+Math.round(r.width)+'×'+Math.round(r.height));}
        for(const el of root.querySelectorAll('*')){if(el.namespaceURI!=='http://www.w3.org/1999/xhtml')continue;
          if(![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;
          const r=el.getBoundingClientRect();if(r.width&&r.height&&parseFloat(getComputedStyle(el).fontSize)<11)a.push('文字 '+el.textContent.trim().slice(0,15)+' '+getComputedStyle(el).fontSize);}
        return [...new Set(a)];})()`);
  const shot=async name=>{
    if(!name.includes('-pop-')){
      const issues=await inspect();
      if(issues.length)layoutIssues.push(name+': '+issues.join(', '));
    }
    await evaluate('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))');await sleep(250);
    const size=await evaluate('({width:innerWidth,height:innerHeight})');
    const capture=async()=>Buffer.from((await send('Page.captureScreenshot',{format:'png',fromSurface:true,clip:{x:0,y:0,...size,scale:1},captureBeyondViewport:true})).data,'base64');
    let png=await capture();
    if(phase==='after'&&name.includes('-pop-')){
      const old=await readFile(join(out,'before',name+'.png'));
      for(let i=0;i<4&&!png.equals(old);i++){await sleep(100);png=await capture();}
      if(!png.equals(old))differences.push(name+' '+createHash('sha256').update(png).digest('hex'));
    }
    const dir=join(out,phase);await mkdir(dir,{recursive:true});await writeFile(join(dir,name+'.png'),png);
    console.log('撮影',phase,name);
  };
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
  await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`{
    const D=Date, t=1797710400000;
    globalThis.Date=class extends D{constructor(...a){super(...(a.length?a:[t]));}static now(){return t;}};
    const get=crypto.getRandomValues.bind(crypto);let n=123456;
    crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=n++,a):get(a);
    Object.defineProperty(performance,'now',{value:()=>0});
    if(globalThis.ServiceWorkerContainer)ServiceWorkerContainer.prototype.register=()=>Promise.reject(Error('確認用'));
    addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';document.head.append(s);});
  }`});
  const reset=async mode=>{
    await navigate('/seed');await send('Storage.clearDataForOrigin',{origin,storageTypes:'all'});
    await evaluate(`localStorage.setItem('hsf:ui:theme',JSON.stringify(${JSON.stringify(mode)}));
      localStorage.setItem('hsf:ui:themeCustom',JSON.stringify({bg:'#FFFFFF',text:'#222222',border:'#777777',accent:'#FFFF00',accentMode:'fixed'}));`);
  };
  const prefix='';
  for(const [width,height] of [[844,390],[1280,800]])for(const mode of phase==='before'?['pop']:['pop','dark','custom']){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await reset(mode);
    const label=width+'-'+mode+'-';
    await navigate(prefix+'/game.html');
    await click('.title-hero-actions .primary');await click('.mode-footer .primary');
    await click('.coach-saves[open] input[name="save-slot"]');await click('.coach-saves[open] button[type=submit]');
    await wait('!!document.querySelector(".home-screen")');
    check(await evaluate(`document.querySelector('.shell').classList.contains('ds-dark')===${mode!=='pop'}`),'高校ホームのテーマ');
    await shot(label+'home');
    await click('.home-chip[aria-haspopup=dialog]');await wait('!!document.querySelector(".home-guide[open]")');await shot(label+'guide');
    await click('.home-guide button');await click('.home-next .home-q summary');await shot(label+'home-help');
    await click('.home-next .home-q summary');await click('.bar-nav button:nth-child(2)');await wait('!!document.querySelector(".squad-screen")');
    await shot(label+'players');
    const box=await evaluate('(()=>{const r=document.querySelector(".squad-table>button").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
    await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...box});await sleep(750);
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...box});
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0});
    await wait('!!document.querySelector(".player-preview-dialog[open]")');await shot(label+'preview');
    await click('.player-preview-dialog button');await click('.label-help-link');await shot(label+'label-help');
    await click('dialog[aria-label="選手の見方"] button');await click('.coach-help-button');await shot(label+'screen-help');
    await click('.coach-help-dialog .dialog-heading button');await click('.settings-button');await wait('!!document.querySelector(".coach-settings[open]")');
    await shot(label+'settings');
    await evaluate(`(()=>{const s=document.querySelector('.appearance-settings'),d=s.closest('dialog');d.scrollTop+=s.getBoundingClientRect().top-d.getBoundingClientRect().top-65;})()`);await shot(label+'appearance');
    if(width===844&&mode==='custom'){
      await clickText('ポップ（標準）');await wait(`!document.querySelector('.shell').classList.contains('ds-dark')&&!document.documentElement.style.getPropertyValue('--bg-app')`);
      await clickText('ダーク');await wait(`document.querySelector('.shell').classList.contains('ds-dark')&&!document.documentElement.style.getPropertyValue('--bg-app')`);
      await clickText('カスタム');await wait(`document.documentElement.style.getPropertyValue('--bg-app')==='#FFFFFF'`);
    }
    await click('.coach-settings .dialog-heading button');
    if(width===844&&mode!=='pop'){
      const names=await evaluate(`(async()=>{const {prepareFixtures}=await import('/ui/themeDialogsFixtures.mjs');
        window.themeFixtures=prepareFixtures();const c=document.querySelector('.shell').classList;c.remove('ds-dark');c.add('ds-dialogs-dark');return themeFixtures.names;})()`);
      for(const name of names){
        await evaluate(`themeFixtures.show(${JSON.stringify(name)})`);await wait('!!document.querySelector("[data-theme-fixture] dialog[open]")');
        const issues=await inspect();if(issues.length)layoutIssues.push(mode+' 通知 '+name+': '+issues.join(', '));
      }
      await evaluate(`themeFixtures.close();delete window.themeFixtures;document.querySelector('.shell').classList.replace('ds-dialogs-dark','ds-dark');`);
      console.log('通知の確認',mode,names.join(','));
    }
    await reset(mode);
    await evaluate(`(async()=>{const {newNational,setSquad}=await import('${prefix}/sim/national/save.js');
      const {autoCall}=await import('${prefix}/sim/national/squad.js');
      const {beginCycle}=await import('${prefix}/sim/national/cycle.js');
      const {createNationalStore}=await import('${prefix}/sim/national/store.js');
      let s=newNational(123456,{mode:'history'});s=beginCycle(setSquad(s,autoCall(s.pool,'friendly',{seed:123456,key:'start'})));
      await createNationalStore().save(s);})()`);
    await navigate(prefix+'/national.html?go=continue');await wait('!!document.querySelector(".nat-home")');
    await shot(label+'national');
    await click('.nat-home .settings-button');await shot(label+'national-settings');await click('.nat-home-dialog button');
    await clickText('簡易で進める');await shot(label+'national-quick');
    await clickText('4年間の終了まで');await wait('!!document.querySelector(".nat-home-dialog [role=status]")');await clickText('戻る');
    await click('.nat-home-dialog header button');
    await clickText('成績');await shot(label+'national-history');await click('.nat-over header button');
    if(width===844&&mode==='dark'){
      await click('.nat-home-nav button:nth-child(2)');await wait(`!!document.querySelector('.screen-players')&&!document.querySelector('.nat').classList.contains('ds-dark')`);
    }
    check(!errors.length,'画面例外 '+errors.join(' / '));
  }
  if(layoutIssues.length)console.error('文字・操作・安全領域',layoutIssues.join(' / '));
  check(!differences.length,'ポップの画像差分 '+differences.join(' / '));
  check(!layoutIssues.length,'文字・操作・安全領域 '+layoutIssues.join(' / '));
  await Promise.race([send('Browser.close'),sleep(1200)]);
}finally{socket?.close();browser.kill();browser.unref();server.closeAllConnections();server.close();}
