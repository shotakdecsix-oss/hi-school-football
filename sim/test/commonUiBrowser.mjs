import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {existsSync,readFileSync} from 'node:fs';
import {mkdtemp,readFile,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,extname,sep} from 'node:path';

// Windows の Edge で実画面を確認する。UI_BASELINE で比較元を指定できる。
const root=resolve('.'),out=resolve(process.env.UI_CAPTURE_DIR||'docs/log/img_2026-12-18_common-ui');
const baseline=process.env.UI_BASELINE||'origin/main';
const changed=new Set(execFileSync('git',['diff','--name-only','-z',baseline],{encoding:'utf8'}).split('\0').filter(Boolean));
const cache=new Map(),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'};
const server=createServer((req,res)=>{try{
  let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname),before=path.startsWith('/before/');
  if(before)path=path.slice(7);if(path==='/')path='/game.html';
  const rel=path.replace(/^\/+/,''),file=resolve(root,rel);
  if(!file.startsWith(root+sep))throw Error('path');
  let body;if(before&&changed.has(rel)){
    if(!cache.has(rel))cache.set(rel,execFileSync('git',['show',baseline+':'+rel]));body=cache.get(rel);
  }else body=readFileSync(file);
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body);
}catch{res.writeHead(404);res.end('Not found');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port,profile=await mkdtemp(join(tmpdir(),'hsf-common-ui-'));
const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let socket;
try{
  const portFile=join(profile,'DevToolsActivePort');
  for(let i=0;i<150&&!existsSync(portFile);i++)await sleep(100);
  if(!existsSync(portFile))throw Error('Edge 起動失敗');
  const port=(await readFile(portFile,'utf8')).split(/\r?\n/)[0];
  const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
  let serial=0;const pending=new Map(),errors=[];
  socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
  const wait=async expression=>{for(let i=0;i<900;i++){try{if(await evaluate(expression))return;}catch{}await sleep(100);}throw Error('待機失敗 '+expression+' '+JSON.stringify(await evaluate('document.body.innerText.slice(0,1200)'))+' '+errors.slice(-2).join(' '));};
  const click=async selector=>{await wait('!!document.querySelector('+JSON.stringify(selector)+')');await evaluate('document.querySelector('+JSON.stringify(selector)+').click()');};
  const clickText=async text=>{const q='Array.from(document.querySelectorAll("button")).find(b=>!b.disabled&&b.getClientRects().length&&b.textContent.trim()==='+JSON.stringify(text)+')';await wait('!!('+q+')');await evaluate('('+q+').click()');};
  const navigate=async path=>{await send('Page.navigate',{url:base+path});await wait('location.href==='+JSON.stringify(base+path)+'&&document.readyState==="complete"');await sleep(400);};
  const size=async(width,height)=>{await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await sleep(200);};
  const capture=async name=>{await mkdir(out,{recursive:true});const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(join(out,name+'.png'),Buffer.from(shot.data,'base64'));};
  const buttons=async()=>console.log('画面',await evaluate('document.body.innerText.slice(0,900)'), 'ボタン',await evaluate('Array.from(document.querySelectorAll("button")).filter(b=>b.getClientRects().length).map(b=>b.textContent.trim()).slice(0,35)'));
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
  await size(844,390);
  const mode=process.argv[2]||'probe';
  if(mode==='compare'){
    // 同じ生成条件で比較する。ゲームの保存形式や本番コードは変更しない。
    await send('Page.addScriptToEvaluateOnNewDocument',{source:"{const get=crypto.getRandomValues.bind(crypto);let n=123456;crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=n++,a):get(a);}"});
    const contains=async word=>{const q='Array.from(document.querySelectorAll("button")).find(b=>!b.disabled&&b.getClientRects().length&&b.textContent.includes('+JSON.stringify(word)+'))';await wait('!!('+q+')');await evaluate('('+q+').click()');};
    const clean=async()=>{await send('Page.navigate',{url:'about:blank'});await send('Storage.clearDataForOrigin',{origin:base,storageTypes:'all'});};
    function visibleChars(){
      const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),range=document.createRange();let n,total=0;
      while(n=walker.nextNode()){
        const t=n.textContent;if(!t.trim()||!n.parentElement)continue;
        let left=0,top=0,right=innerWidth,bottom=innerHeight,ok=true;
        for(let e=n.parentElement;e;e=e.parentElement){const c=getComputedStyle(e),r=e.getBoundingClientRect();if(c.display==='none'||c.visibility==='hidden'||+c.opacity===0){ok=false;break;}if(/hidden|auto|scroll|clip/.test(c.overflowX)){left=Math.max(left,r.left);right=Math.min(right,r.right);}if(/hidden|auto|scroll|clip/.test(c.overflowY)){top=Math.max(top,r.top);bottom=Math.min(bottom,r.bottom);}}
        if(!ok||left>=right||top>=bottom)continue;
        range.selectNodeContents(n);const r=range.getBoundingClientRect();if(r.right<=left||r.left>=right||r.bottom<=top||r.top>=bottom)continue;
        for(let i=0;i<t.length;i++){if(/\s/.test(t[i]))continue;range.setStart(n,i);range.setEnd(n,i+1);const q=range.getBoundingClientRect();if(q.width&&q.right>left&&q.left<right&&q.bottom>top&&q.top<bottom)total++;}
      }return total;
    }
    const inspect=async label=>{const info=await evaluate('({width:innerWidth,height:innerHeight,dialogs:document.querySelectorAll("dialog[open]").length,overflow:document.documentElement.scrollWidth>innerWidth})');info.chars=await evaluate('('+visibleChars.toString()+')()');console.log(label,JSON.stringify(info));if(info.overflow)throw Error('画面幅の超過 '+label);};
    for(const version of ['before','after']){
      await clean();const prefix=version==='before'?'/before':'';
      await size(844,390);await navigate(prefix+'/game.html');if(version==='after'){await wait('document.body.innerText.includes("モード選択へ")');await capture('title-after');}
      if(version==='after'){await clickText('モード選択へ');await wait('!!document.querySelector(".mode-grid")');await capture('modes-'+version);await inspect('モード選択');await clickText('はじめから');}
      else{await wait('!!document.querySelector(".title-mode")');await capture('modes-'+version);await contains('はじめから');}
      await click('.coach-saves[open] input[name="save-slot"]');await click('.coach-saves[open] button[type="submit"]');
      await wait('!!document.querySelector(".home-screen")');await contains('選手');await wait('!!document.querySelector(".squad-table")');
      await capture('high-school-'+version);await inspect('高校 '+version);
      if(version==='after'){
        await size(390,844);await capture('high-school-portrait');await inspect('高校 縦');
        await size(844,390);
        const rect=await evaluate('(()=>{const e=document.querySelector(".squad-table.mode-状態>button");e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
        await send('Input.dispatchMouseEvent',{type:'mousePressed',...rect,button:'left',clickCount:1});await sleep(700);
        await send('Input.dispatchMouseEvent',{type:'mouseReleased',...rect,button:'left',clickCount:1});
        await wait('!!document.querySelector(".player-preview-dialog[open]")');await clickText('閉じる');
        await clickText('選手層');await wait('!!document.querySelector(".depth-screen")');await clickText('左WB');
        await clickText('背番号');await wait('!!document.querySelector(".shirt-grid")');await clickText('状態');
        await contains('戦術');await wait('!!document.querySelector(".tactics-screen")');
        await contains('スタイル');await contains('ゲーゲンプレス');await contains('枠1に保存');await wait('document.body.innerText.includes("保存しました")');
        await contains('プリセット');await wait('!!document.querySelector(".slot-panel .formation-preview")');
        await navigate('/game.html');await clickText('モード選択へ');await clickText('続きから');
        await wait('!!document.querySelector(".home-screen")');await contains('戦術');await contains('プリセット');
        await wait('!!document.querySelector(".slot-panel .formation-preview")');
      }
      await navigate(prefix+'/success.html?go=new');await click('.sx-form button:not([type])');
      await wait('!!document.querySelector(".sx-offer")');await click('.sx-offer');await clickText('このクラブに入団する');
      await wait('!!document.querySelector(".sx .bar-head")');await sleep(600);await capture('success-'+version);await inspect('サクセス '+version);
      if(version==='after'){await size(390,844);await capture('success-portrait');await inspect('サクセス 縦');await size(844,390);}
      await navigate(prefix+'/pro.html?go=new');await clickText('卒業生なし');await click('.pro-club');await clickText('▶ 始める');
      await wait('!!document.querySelector(".sx.pro .bar-nav")');await contains('名簿');await wait('!!document.querySelector(".pro-roster")');
      await capture('league-'+version);await inspect('Jリーグ '+version);
      if(version==='after'){await size(390,844);await capture('league-portrait');await inspect('Jリーグ 縦');await size(844,390);}
      await navigate(prefix+'/national.html?go=new');await clickText('開始');await wait('!!document.querySelector(".nat-count")');
      await clickText('確定');await wait('document.body.innerText.includes("戦術")');await sleep(500);
      await contains('選手');await wait('!!document.querySelector(".nat-players")');
      await capture('national-'+version);await inspect('日本代表 '+version);
      if(version==='after'){await size(390,844);await capture('national-portrait');await inspect('日本代表 縦');await size(844,390);}
    }
  }else if(mode==='match'){
    await navigate('/national.html?go=new');await clickText('開始');await wait('!!document.querySelector(".nat-count")');await clickText('確定');
    await clickText('試合準備へ');await wait('!!document.querySelector(".match-preparation")');
    await capture('national-prep-after');await clickText('試合開始');await wait('!!document.querySelector(".match-hud")');
    await sleep(1800);await capture('national-match-after');await size(390,844);await capture('national-match-portrait');await size(844,390);
    await click('.hud-stats');await wait('!!document.querySelector(".side-open")');await click('.side-close');
    await click('.live-lineup-open');await wait('!!document.querySelector(".live-lineup-dialog[open]")');await click('.live-pin');
    await click('.live-bench button');await clickText('予約して次の交代');
    await wait('document.body.innerText.includes("予約")&&!!document.querySelector(".live-lineup-dialog[open]")');
    await click('.live-lineup-shell > .match-tabs > button:last-child');await wait('document.querySelector(".live-lineup-dialog").innerText.includes("中断")');
    await clickText('閉じる');await wait('!document.querySelector(".live-lineup-dialog[open]")');
    await click('.bar-more');await clickText('指定分まで飛ばす');await wait('!!document.querySelector("dialog[aria-label=指定分まで飛ばす][open]")');
    await evaluate('(()=>{const f=document.querySelector("dialog[aria-label=指定分まで飛ばす] form"),s=f.querySelector("select");s.value=Array.from(s.options).find(o=>+o.value>45).value;f.requestSubmit();})()');
    await wait('!document.querySelector("dialog[aria-label=指定分まで飛ばす][open]")');await sleep(1500);
    await wait('document.querySelector(".hud-score time").textContent.includes("50:")');
    await wait('!!document.querySelector(".bar-finish:not(:disabled)")');await click('.bar-finish');await wait('!!document.querySelector(".bar-finish.confirm:not(:disabled)")');await click('.bar-finish.confirm');await wait('!!document.querySelector(".sx-fulltime")');
    await clickText('次へ');await sleep(1000);
    if(errors.length)throw Error('画面の実行時例外 '+errors.slice(-5).join(' '));
    console.log('代表 HUD・交代予約・指定分計算・試合結果を確認');
  }else if(mode==='otherMatches'){
    await navigate('/pro.html?go=new');await clickText('卒業生なし');await click('.pro-club');await clickText('▶ 始める');
    await wait('!!document.querySelector(".sx.pro .bar-nav")');await clickText('先発');await wait('document.body.innerText.includes("プリセット")');
    await clickText('🏠 ホーム');await clickText('試合を観戦');await wait('!!document.querySelector(".match-hud")');
    await sleep(3000);await capture('league-match-after');
    const calculate=async()=>{await click('.bar-more');await clickText('指定分まで飛ばす');await wait('!!document.querySelector("dialog[aria-label=指定分まで飛ばす][open]")');
      await evaluate('(()=>{const f=document.querySelector("dialog[aria-label=指定分まで飛ばす] form"),s=f.querySelector("select");s.value=Array.from(s.options).find(o=>+o.value>45).value;f.requestSubmit();})()');
      await wait('document.querySelector(".hud-score time")?.textContent.includes("50:")');};
    await calculate();await click('.bar-finish');await click('.bar-finish.confirm');await wait('!!document.querySelector(".sx-fulltime")');
    await navigate('/success.html?go=new');await click('.sx-form button:not([type])');await click('.sx-offer');await clickText('このクラブに入団する');
    await wait('!!document.querySelector(".sx-focus-cards button")');await click('.sx-focus-cards button');
    for(let week=0;week<3;week++){
      await click('.sx-training-scenes button');await clickText(week===2?'練習して練習試合へ':'今週を練習する');
      if(week<2){await wait('document.body.innerText.includes("次の週へ")');await clickText('次の週へ');}
    }
    await clickText('フル');await clickText('試合開始');await wait('!!document.querySelector(".match-hud")');await sleep(3000);await capture('success-match-after');
    await calculate();await click('.bar-more');await clickText('⏭ スキップして結果へ');await wait('!!document.querySelector(".sx-result,.sx-reveal")');
    if(errors.length)throw Error('画面の実行時例外 '+errors.slice(-5).join(' '));
    console.log('Jリーグ・サクセスの戦術／HUD・指定分計算・結果を確認');
  }else{
    await navigate('/game.html');await wait('document.body.innerText.includes("モード選択へ")');await capture('title-after');await clickText('モード選択へ');await wait('!!document.querySelector(".mode-grid")');await capture('modes-after');
  }
  if(errors.length){console.log('実行時例外',errors.slice(-5));throw Error('画面の実行時例外');}
  await Promise.race([send('Browser.close'),sleep(1200)]);
}finally{socket?.close();browser.kill();browser.unref();server.close();}
