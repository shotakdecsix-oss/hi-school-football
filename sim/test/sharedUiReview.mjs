import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {existsSync,readFileSync} from 'node:fs';
import {mkdtemp,readFile,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,extname,sep} from 'node:path';

// Windows の Edge で実画面を確認する。UI_BASELINE で比較元を指定できる。
const root=resolve('.'),out=resolve(process.env.UI_CAPTURE_DIR||'docs/log/img_2026-12-18_shared-review');
const baseline=process.env.UI_BASELINE||'c3f141013c4b54ad3e7447592f01627a8e8bf9d3';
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
  const trustedClick=async selector=>{
    await wait('!!document.querySelector('+JSON.stringify(selector)+')');
    const p=await evaluate('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
    await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});
  };
  const clickText=async text=>{const q='Array.from(document.querySelectorAll("button")).find(b=>!b.disabled&&b.getClientRects().length&&b.textContent.trim()==='+JSON.stringify(text)+')';await wait('!!('+q+')');await evaluate('('+q+').click()');};
  const navigate=async path=>{await send('Page.navigate',{url:base+path});await wait('location.href==='+JSON.stringify(base+path)+'&&document.readyState==="complete"');await sleep(400);};
  const size=async(width,height)=>{await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await sleep(200);};
  const capture=async name=>{await mkdir(out,{recursive:true});const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(join(out,name+'.png'),Buffer.from(shot.data,'base64'));};
  const buttons=async()=>console.log('画面',await evaluate('document.body.innerText.slice(0,900)'), 'ボタン',await evaluate('Array.from(document.querySelectorAll("button")).filter(b=>b.getClientRects().length).map(b=>b.textContent.trim()).slice(0,35)'));
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
  await size(844,390);

  const contains=async word=>{
    const q='Array.from(document.querySelectorAll("button")).find(b=>!b.disabled&&b.getClientRects().length&&b.textContent.includes('+JSON.stringify(word)+'))';
    await wait('!!('+q+')');await evaluate('('+q+').click()');
  };
  const navigateTo=async path=>{
    await send('Page.navigate',{url:'about:blank'});await wait('location.href==="about:blank"');
    await send('Page.navigate',{url:base+path});
    await wait('location.pathname==='+JSON.stringify(path.split('?')[0])+'&&document.readyState==="complete"');await sleep(450);
  };
  // 単色の面上の文字を調べる。画像やグラデーション上は目視確認に回す。
  function contrastAudit(){
    const rgb=s=>{const m=s.match(/[\d.]+/g);return m?m.map(Number):[0,0,0,0];};
    const blend=(a,b)=>{const f=a[3]??1;return [0,1,2].map(i=>a[i]*f+b[i]*(1-f));};
    const lum=a=>{const c=a.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return .2126*c[0]+.7152*c[1]+.0722*c[2];};
    const modal=document.querySelector('dialog:modal'),root=modal||document.body;
    const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),range=document.createRange(),low=[];let n,checked=0;
    while(n=w.nextNode()){
      const e=n.parentElement,t=n.textContent.trim();
      if(!e||!t||e.closest('svg,script,style,select,option,[aria-hidden="true"],dialog:not([open])'))continue;
      range.selectNodeContents(n);const r=range.getBoundingClientRect();
      let l=0,top=0,right=innerWidth,bottom=innerHeight,ok=true,colors=[];
      for(let p=e;p;p=p.parentElement){
        const s=getComputedStyle(p),b=p.getBoundingClientRect();
        if(s.display==='none'||s.visibility==='hidden'||+s.opacity!==1){ok=false;break;}
        if(/hidden|auto|scroll|clip/.test(s.overflowX)){l=Math.max(l,b.left);right=Math.min(right,b.right);}
        if(/hidden|auto|scroll|clip/.test(s.overflowY)){top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom);}
        colors.push([rgb(s.backgroundColor),s.backgroundImage]);
      }
      if(!ok||!r.width||r.right<=l||r.left>=right||r.bottom<=top||r.top>=bottom)continue;
      let bg=[255,255,255],known=true;
      for(let i=colors.length-1;i>=0;i--){const [c,img]=colors[i];if((c[3]??1)>0)bg=blend(c,bg);if(img!=='none')known=false;if((c[3]??1)===1&&img==='none')known=true;}
      if(!known)continue;
      const s=getComputedStyle(e),fg=blend(rgb(s.color),bg),a=lum(fg),b=lum(bg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      const limit=parseFloat(s.fontSize)>=24||parseFloat(s.fontSize)>=18.66&&+s.fontWeight>=700?3:4.5;
      checked++;if(ratio<limit)low.push({text:t.slice(0,36),ratio:+ratio.toFixed(2),element:e.className?.toString().slice(0,55)});
    }
    return {checked,low:low.slice(0,30)};
  }
  const audits=[];
  const shots=async name=>{
    await sleep(250);await capture(name+'-landscape');
    const dims=await evaluate('({overflow:document.documentElement.scrollWidth>innerWidth})');
    if(dims.overflow)throw Error(name+' 横幅超過');
    audits.push({screen:name,orientation:'landscape',...await evaluate('('+contrastAudit.toString()+')()')});
    if(name.includes('-after-')&&(name.endsWith('-home')||name.endsWith('-match'))){
      await evaluate('document.documentElement.style.setProperty("--safe-left","44px");document.documentElement.style.setProperty("--safe-right","44px");true');
      const safe=await evaluate('(()=>{const e=document.querySelector(".shell,.sx,.match-screen");const s=e&&getComputedStyle(e);return s?[s.paddingLeft,s.paddingRight]:null;})()');
      if(!safe||safe[0]!=='44px'||safe[1]!=='44px')throw Error(name+' 安全領域 '+JSON.stringify(safe));
      await capture(name+'-safe-area');
      await evaluate('document.documentElement.style.removeProperty("--safe-left");document.documentElement.style.removeProperty("--safe-right");true');
    }
    await size(390,844);await capture(name+'-portrait');
    audits.push({screen:name,orientation:'portrait',...await evaluate('('+contrastAudit.toString()+')()')});
    await size(844,390);
  };
  const settings=async name=>{
    if(await evaluate('!!document.querySelector(".pitch-controls button[aria-controls=match-display-panel]")')){
      await trustedClick('.pitch-controls button[aria-controls=match-display-panel]');await shots(name+'-settings');
      await wait('window.__reviewAudio?.state==="running"');
      const labels=await evaluate('Array.from(document.querySelectorAll(".pitch3d-panel label")).map(e=>e.textContent.trim())');
      if(!labels.includes('実況帯')||!labels.includes('ゴール音を出す')||!labels.includes('歓声を出す'))throw Error('音声・実況設定なし '+labels);
      const selector='.pitch3d-panel label:has(input[type=checkbox]) input';
      if(await evaluate('document.querySelector('+JSON.stringify(selector)+').checked'))throw Error('実況帯の初期値がオン');
      await trustedClick(selector);await wait('localStorage.getItem("hsf:ui:match.story")==="true"');
      await trustedClick(selector);await wait('localStorage.getItem("hsf:ui:match.story")==="false"');
      await click('.pitch3d-panel button:last-child');
    }else{
      if(!await evaluate('!!document.querySelector(".pitch3d-tools button")')&&await evaluate('!!document.querySelector(".pitch-mode")'))await click('.pitch-mode');
      await contains('表示設定');await shots(name+'-settings');await click('.pitch3d-panel button:last-child');
    }
  };
  const clean=async()=>{await send('Page.navigate',{url:'about:blank'});await send('Storage.clearDataForOrigin',{origin:base,storageTypes:'all'});};
  const matchShot=async name=>{
    await wait('!!document.querySelector(".match-hud")');await sleep(600);
    await shots(name+'-match');await settings(name);
  };
  await send('Page.addScriptToEvaluateOnNewDocument',{source:"{const get=crypto.getRandomValues.bind(crypto);let n=123456;crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=n++,a):get(a);}"});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:"{const A=window.AudioContext;if(A)window.AudioContext=new Proxy(A,{construct(t,args){const c=Reflect.construct(t,args);window.__reviewAudio=c;return c;}});}"});
  const selected=process.argv[2]||'all';
  const versions=process.argv[3]||process.env.UI_VERSIONS||'before,after';
  for(const version of versions.split(',')){
    const prefix=version==='before'?'/before':'';
    for(const mode of ['school','success','league','national']){
      if(selected!=='all'&&!selected.split(',').includes(mode))continue;
      await clean();await size(844,390);const n=mode+'-'+version;
      if(mode==='school'){
        await navigateTo(prefix+'/game.html');
        await evaluate('(async()=>{const p='+JSON.stringify(prefix)+';const {newSeasonState,openState}=await import(p+"/sim/session.js");const {advanceDay}=await import(p+"/sim/advance.js");const {createStore}=await import(p+"/sim/store.js");let s=openState(newSeasonState(842,{pref:"kanagawa",schoolKind:"public",level:"strong"}));for(let i=0;i<31;i++){const r=advanceDay(s,{force:true});if(!r.advanced)throw Error(r.reason);s=r.state;}await createStore().save(s,"manual1",null);return true;})()');
        await navigateTo(prefix+'/game.html');
        await clickText('モード選択へ');await wait('!!document.querySelector(".mode-grid,.title-mode")');
        await click('.mode-footer .title-actions button:nth-child(2)');
        await sleep(900);
        if(await evaluate('!!document.querySelector(".mode-grid,.title-mode")'))await click('.mode-footer .title-actions button:nth-child(2)');
        const savedReports=new Set();
        for(let i=0;i<150;i++){
          if(await evaluate('!!document.querySelector(".home-screen")'))break;
          if(await evaluate('!!document.querySelector(".period-report")')){
            const label=await evaluate('document.querySelector(".period-report h2")?.textContent||""');
            const kind=label.includes('月次')?'monthly':label.includes('週次')?'weekly':null;
            if(kind&&!savedReports.has(kind)){
              savedReports.add(kind);await shots(n+'-'+kind);
              if(await evaluate('!!document.querySelector(".report-details summary")')){
                await click('.report-details summary');await clickText('成長');await shots(n+'-'+kind+'-growth');
              }
            }
          }
          const q='Array.from(document.querySelectorAll("button")).find(b=>!b.disabled&&b.getClientRects().length&&["結果を見る","まとめて飛ばす","次へ","確認して続ける","ホームへ","続ける"].includes(b.textContent.trim()))';
          if(await evaluate('!!('+q+')'))await evaluate('('+q+').click()');else await sleep(400);
          await sleep(200);
        }
        await wait('!!document.querySelector(".home-screen")');await shots(n+'-home');
        await click('.settings-button');await shots(n+'-home-settings');await click('.coach-settings[open] button');
        await contains('選手');await wait('!!document.querySelector(".squad-table")');await shots(n+'-players');
        await contains('戦術');await wait('!!document.querySelector(".tactics-screen")');await shots(n+'-tactics');
        await contains('試合');await wait('!!document.querySelector(".match-preparation")');
        await click('.match-preparation .bar-tabs button.primary');await matchShot(n);
      }else if(mode==='success'){
        await navigateTo(prefix+'/success.html?go=new');await click('.sx-form button:not([type])');await click('.sx-offer');await clickText('このクラブに入団する');
        await wait('!!document.querySelector(".sx-focus-cards button")');await click('.sx-focus-cards button');
        await wait('!!document.querySelector(".sx .bar-nav")');await shots(n+'-home');
        await clickText('選手');await shots(n+'-players');await clickText('キャンプ');
        await contains('今週を使ってスタイルを変える');await shots(n+'-camp');await clickText('やめる');
        for(let week=0;week<3;week++){
          await click('.sx-training-scenes button');await clickText(week===2?'練習して練習試合へ':'今週を練習する');
          if(week<2){await wait('document.body.innerText.includes("次の週へ")');await clickText('次の週へ');}
        }
        await wait('!!document.querySelector(".sx-pre-teams")');await shots(n+'-tactics');
        await clickText('フル');await clickText('試合開始');await matchShot(n);
      }else if(mode==='league'){
        await navigateTo(prefix+'/pro.html?go=new');await clickText('卒業生なし');await click('.pro-club');await clickText('▶ 始める');
        await wait('!!document.querySelector(".sx.pro .bar-nav")');await shots(n+'-home');
        await contains('名簿');await wait('!!document.querySelector(".pro-roster")');await shots(n+'-players');
        await contains('先発');await wait('document.body.innerText.includes("プリセット")');await shots(n+'-tactics');
        await contains('ホーム');await clickText('試合を観戦');await matchShot(n);
      }else{
        await navigateTo(prefix+'/national.html?go=new');await clickText('開始');await wait('!!document.querySelector(".nat-count")');await clickText('確定');
        await wait('!!document.querySelector(".nat-home")');await shots(n+'-home');await click('.settings-button');await shots(n+'-home-settings');await contains('閉じる');
        await contains('選手');await wait('!!document.querySelector(".nat-players")');await shots(n+'-players');
        await contains('戻る');await contains('戦術');await wait('!!document.querySelector(".nat-tactics")');await shots(n+'-tactics');
        await contains('戻る');await contains('試合準備へ');await wait('!!document.querySelector(".match-preparation")');await clickText('試合開始');
        if(version==='after'){await wait('!!document.querySelector(".national-versus button")');await click('.national-versus button');}
        await matchShot(n);
      }
      console.log(n+' 比較画像を保存');
    }
  }
  if(errors.length)throw Error('実行時例外 '+errors.slice(-5).join(' '));
  const auditFile=join(out,'contrast-'+selected.replaceAll(',','-')+'.json');
  let previous=[];
  if(versions!=='before,after')try{previous=JSON.parse(await readFile(auditFile,'utf8')).filter(a=>!audits.some(n=>n.screen===a.screen&&n.orientation===a.orientation));}catch{}
  await writeFile(auditFile,JSON.stringify([...previous,...audits],null,2));
  await Promise.race([send('Browser.close'),sleep(1200)]);
}finally{socket?.close();browser.kill();browser.unref();server.close();}
