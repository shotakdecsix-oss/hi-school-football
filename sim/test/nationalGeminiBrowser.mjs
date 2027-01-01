// 日本代表の画面を実際に操作し、844×390 の比較画像を保存する。
// node sim/test/nationalGeminiBrowser.mjs before|after
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join, extname, sep } from 'node:path';
import { NATIONS } from '../../data/nations.js';
import { hasNationFlag, NationFlag } from '../../ui/nationFlag.js';
import { worldTitleEarned } from '../../ui/nationalArt.js';

// すべての対戦国で国旗を描けることと、優勝演出の発火条件を確認する。
for (const n of NATIONS) {
  if (!hasNationFlag(n.id) || !NationFlag({id:n.id,name:n.name})) throw Error('国旗: '+n.id);
}
const finalState={phase:'cycleEnd',cycle:{no:2},history:[{cycle:2,wc:6}]};
if (!worldTitleEarned({phase:'cup'},finalState) || worldTitleEarned(finalState,finalState) ||
    worldTitleEarned({phase:'cup'},{...finalState,history:[{cycle:2,wc:5}]}) ||
    worldTitleEarned({phase:'cup'},{...finalState,history:[{cycle:1,wc:6}]})) throw Error('優勝演出の条件');

const version = process.argv[2] ?? 'after';
if (!['before', 'after', 'reference'].includes(version)) throw Error('before、after、reference を指定してください');
const root = resolve('.'), out = resolve(process.env.UI_CAPTURE_DIR || 'docs/log/img_2026-12-18_national_gemini');
const baselineRef = process.env.UI_BASELINE_REF || 'c3f141013c4b54ad3e7447592f01627a8e8bf9d3';
const changed = new Set(execFileSync('git', ['diff', '--name-only', '-z', baselineRef], { encoding: 'utf8' }).split('\0').filter(Boolean));
const baseline = new Map();
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.webmanifest':'application/manifest+json' };
const server = createServer((req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path==='/reference.html' && version==='reference' && process.env.GEMINI_REFERENCE_HTML) {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end(readFileSync(process.env.GEMINI_REFERENCE_HTML)); return;
    }
    const before = path.startsWith('/before/');
    if (before) path = path.slice(7);
    const rel = path.split('/').filter(Boolean).join('/'), file = resolve(root, rel);
    if (!file.startsWith(root + sep)) throw Error('path');
    if (before && changed.has(rel) && !baseline.has(rel)) baseline.set(rel, execFileSync('git', ['show', baselineRef + ':' + rel]));
    const body = before && baseline.has(rel) ? baseline.get(rel) : readFileSync(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store' });
    res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;
const profile = await mkdtemp(join(tmpdir(), 'hsf-national-ui-'));
const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = spawn(edge, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { windowsHide:true, stdio:'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let socket;
try {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i=0; i<150 && !existsSync(portFile); i++) await sleep(100);
  if (!existsSync(portFile)) throw Error('Edge 起動失敗');
  const port = (await readFile(portFile, 'utf8')).split(/\r?\n/)[0];
  const pages = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  socket = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
  await new Promise((r,j) => { socket.onopen=r; socket.onerror=j; });
  let serial=0;
  const pending=new Map(), errors=[];
  socket.onmessage = e => {
    const m=JSON.parse(e.data), p=pending.get(m.id);
    if (p) { pending.delete(m.id); m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  };
  const send=(method, params={}) => new Promise((resolve,reject) => {
    const id=++serial; pending.set(id,{resolve,reject}); socket.send(JSON.stringify({id,method,params}));
  });
  const evaluate=async expression => {
    const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const wait=async expression => {
    for (let i=0;i<600;i++) { try { if (await evaluate(expression)) return; } catch {} await sleep(100); }
    throw Error('待機失敗 ' + expression + ' ' + await evaluate('document.body.innerText.slice(0,700)'));
  };
  const click=async selector => {
    const q='document.querySelector('+JSON.stringify(selector)+')';
    await wait('!!('+q+')'); await evaluate('('+q+').click()');
  };
  const clickText=async (label,scope='button') => {
    const q='Array.from(document.querySelectorAll('+JSON.stringify(scope)+')).find(b=>!b.disabled&&b.getClientRects().length&&(b.textContent.trim().replace(/^◀\\s*/,"")==='+JSON.stringify(label)+'||b.getAttribute("aria-label")==='+JSON.stringify(label)+'))';
    await wait('!!('+q+')'); await evaluate('('+q+').click()');
  };
  const size=async (width,height) => { await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false}); await sleep(150); };
  const navigate=async path => {
    await send('Page.navigate',{url:'about:blank'});
    await wait('location.href==="about:blank"');
    await send('Page.navigate',{url:base+path});
    const url=new URL(base+path), page=url.origin+url.pathname;
    await wait('location.origin+location.pathname==='+JSON.stringify(page)+'&&document.readyState==="complete"');
  };
  const visibleChars=() => {
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT), range=document.createRange();
    let n,total=0;
    while ((n=walker.nextNode())) {
      const t=n.textContent; if (!t.trim()||!n.parentElement) continue;
      let left=0,top=0,right=innerWidth,bottom=innerHeight,ok=true;
      for (let e=n.parentElement;e;e=e.parentElement) {
        const c=getComputedStyle(e),r=e.getBoundingClientRect();
        if (c.display==='none'||c.visibility==='hidden'||+c.opacity===0) { ok=false; break; }
        if (/hidden|auto|scroll|clip/.test(c.overflowX)) {left=Math.max(left,r.left);right=Math.min(right,r.right);}
        if (/hidden|auto|scroll|clip/.test(c.overflowY)) {top=Math.max(top,r.top);bottom=Math.min(bottom,r.bottom);}
      }
      if (!ok||left>=right||top>=bottom) continue;
      for (let i=0;i<t.length;i++) if (!/\s/.test(t[i])) {
        range.setStart(n,i); range.setEnd(n,i+1); const r=range.getBoundingClientRect();
        if (r.width&&r.right>left&&r.left<right&&r.bottom>top&&r.top<bottom) total++;
      }
    }
    return total;
  };
  const capture=async name => {
    await sleep(250); await mkdir(out,{recursive:true});
    const chars=await evaluate('('+visibleChars.toString()+')()');
    const overflow=await evaluate('document.documentElement.scrollWidth>innerWidth');
    if (overflow) throw Error(name + ' 横幅超過');
    console.log(name, chars + '字');
    const shot=await send('Page.captureScreenshot',{format:'png'});
    await writeFile(join(out,name+'-'+version+'.png'),Buffer.from(shot.data,'base64'));
    if (version==='after' && chars>250 && name!=='portrait') {
      console.log('表示文字',await evaluate('document.body.innerText.slice(0,2500)'));
      throw Error(name + ' 初期表示が250字を超過');
    }
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Page.addScriptToEvaluateOnNewDocument',{source:
    '{const get=crypto.getRandomValues.bind(crypto);let n=123456;crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=n++,a):get(a);}'});
  await send('Network.setBypassServiceWorker',{bypass:true}); await size(844,390);
  if (version==='reference') {
    if (!process.env.GEMINI_REFERENCE_HTML) throw Error('GEMINI_REFERENCE_HTML が必要です');
    await send('Network.setBlockedURLs',{urls:['https://cdn.tailwindcss.com/*','https://cdnjs.cloudflare.com/*','https://fonts.googleapis.com/*','https://fonts.gstatic.com/*']});
    await navigate('/reference.html'); await wait('!!document.querySelector("#stageCanvas") && document.querySelector("#stageCanvas").getContext("2d").getImageData(400,200,1,1).data[3]>0');
    await sleep(300);
    for (const screen of ['home','players','tactics','tournament','match','celebration']) {
      await click('[data-screen="'+screen+'"]'); await sleep(250);
      const box=await evaluate('(()=>{const c=document.querySelector("#stageCanvas");c.scrollIntoView();const r=c.getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1};})()');
      await mkdir(out,{recursive:true});
      const shot=await send('Page.captureScreenshot',{format:'png',clip:box,captureBeyondViewport:true});
      await writeFile(join(out,'reference-'+screen+'.png'),Buffer.from(shot.data,'base64'));
      console.log('参考HTML',screen,box.width,box.height);
    }
    await Promise.race([send('Browser.close'),sleep(1200)]);
  } else {
  const prefix=version==='before' ? '/before' : '';
  await navigate(prefix+'/national.html?go=new'); await wait('!!document.querySelector(".nat-pools")');
  await capture('start'); await clickText('殿堂','.nat-start button'); await wait('!!document.querySelector(".nat-hall")');
  await capture('hall'); await clickText('戻る'); await wait('!!document.querySelector(".nat-pools")');
  await clickText('開始'); await wait('!!document.querySelector(".nat-count")'); await capture('call');
  await click('.nat-peek-btn'); await wait('!!document.querySelector(".nat-peek")'); await clickText('閉じる');
  await clickText('ランダム選出'); await clickText('候補を作る');
  await click('[aria-label="おまかせ（上位から）"]'); await clickText('候補を作る');
  await clickText('確定'); await wait('!!document.querySelector(".nat-home")'); await capture('home');
  await clickText('選手'); await wait('!!document.querySelector(".nat-players")'); await clickText('全員'); await clickText('DF'); await capture('players');
  await clickText('個別'); await clickText('適性'); await clickText('スキル');
  if (version === 'before') await clickText('戻る');
  else if (await evaluate('document.querySelectorAll(".bar-nav [aria-current=page]").length') !== 1) throw Error('選手のナビ選択');
  await clickText('戦術'); await wait('!!document.querySelector(".nat-tactics")'); await capture('tactics');
  if (version === 'before') await clickText('戻る');
  else if (await evaluate('document.querySelectorAll(".bar-nav [aria-current=page]").length') !== 1) throw Error('戦術のナビ選択');
  await clickText('大会'); await wait('!!document.querySelector(".nat-schedule")'); await capture('schedule');
  await clickText('大会表'); await clickText('結果'); await clickText('予定'); await clickText('ホーム');
  // 自動セーブを開き直し、招集と周期が残ることを確認する。
  await navigate(prefix+'/national.html?go=continue'); await wait('!!document.querySelector(".nat-home")');
  await clickText('試合準備へ'); await wait('!!document.querySelector(".match-preparation")'); await capture('prep');
  await clickText('当日指示'); await clickText('セットプレー'); await clickText('個人指示'); await clickText('スタメン');
  await clickText('試合開始');
  if (version==='after') { await wait('!!document.querySelector(".national-versus")'); await capture('versus'); await clickText('試合へ'); }
  await wait('!!document.querySelector(".match-hud")'); await capture('match');
  await click('.hud-stats'); await wait('!!document.querySelector(".side-open")'); await click('.side-close');
  await click('.live-lineup-open'); await wait('!!document.querySelector(".live-lineup-dialog[open]")'); await clickText('閉じる');
  await click('.bar-finish'); await click('.bar-finish.confirm'); await wait('!!document.querySelector(".sx-fulltime")');
  await capture('fulltime'); await clickText('試合後データ'); await wait('!!document.querySelector(".stats-dialog[open]")');
  await capture('stats'); await clickText('閉じる');
  await clickText('次へ'); await wait('!!document.querySelector(".nat-home-result")');
  await clickText('結果を見る'); await wait('!!document.querySelector(".nat-home-dialog[open]")');
  await capture('recent'); await clickText('閉じる');
  {
    // 実際の保存形式で世界大会の決勝直前を作り、簡易進行から優勝演出まで確認する。
    const makeFinal=async()=>{
      const {newNational,setSquad}=await import('/sim/national/save.js');
      const {autoCall}=await import('/sim/national/squad.js');
      const {beginCycle,applyGame,currentStep,nextGame,simGame}=await import('/sim/national/cycle.js');
      const {createNationalStore}=await import('/sim/national/store.js');
      for(let seed=1;seed<=100;seed++){
        let s=newNational(seed,{mode:'history'});
        s=beginCycle(setSquad(s,autoCall(s.pool,'friendly',{seed,key:'start'})));
        for(let n=0;n<100 && s.phase!=='cycleEnd';n++){
          const g=nextGame(s);
          if(currentStep(s).kind==='wc' && g?.stage==='決勝'){
            const r=simGame(s), win=r.score[0]>r.score[1] || (r.score[0]===r.score[1]&&r.pk?.[0]>r.pk?.[1]);
            if(win){await createNationalStore().save(s);return true;}
            break;
          }
          s=applyGame(s,{score:[4,0],pk:null});
        }
      }
      return false;
    };
    if (!await evaluate('('+makeFinal.toString()+')()')) throw Error('決勝の保存を準備できません');
    await navigate(prefix+'/national.html?go=continue'); await wait('!!document.querySelector(".nat-home")');
    await clickText('簡易で進める'); await clickText('次の1試合');
    if (version==='after') {
      await wait('!!document.querySelector(".result-overlay.result-world")'); await capture('world-title');
      await clickText('スキップ'); await wait('!document.querySelector(".result-world")');
    }
    await clickText('成績'); await wait('!!document.querySelector(".nat-over .nat-table")'); await capture('history'); await clickText('閉じる');
    await navigate(prefix+'/national.html?go=continue'); await wait('!!document.querySelector(".nat-home")');
    if (await evaluate('!!document.querySelector(".result-world")')) throw Error('再開時に演出が重複');
  }
  if (version==='after') {
    // 変更前の画面で次の周期を保存し、変更後の画面で同じ保存を再開する。
    await navigate('/before/national.html?go=continue'); await wait('!!document.querySelector(".nat-home")');
    await clickText('次の4年間へ');
    const savedState='import("/sim/national/store.js").then(m=>m.createNationalStore().latest()).then(r=>r.state)';
    await wait(savedState+'.then(s=>s.cycle.no===2).catch(()=>false)');
    const expected=await evaluate(savedState+'.then(s=>JSON.stringify(s))');
    await navigate('/national.html?go=continue'); await wait('!!document.querySelector(".nat-home")');
    await wait('document.body.innerText.includes("監督5年目")');
    if (await evaluate(savedState+'.then(s=>JSON.stringify(s))')!==expected) throw Error('旧画面の保存が変化');
    console.log('旧画面のセーブから再開を確認');
  }
  await size(390,844); await capture('portrait');
  if (errors.length) throw Error('画面の実行時例外 ' + errors.slice(-5).join(' '));
  await Promise.race([send('Browser.close'),sleep(1200)]);
  }
} finally {
  socket?.close(); browser.kill(); browser.unref(); server.close();
}
