// Edge/Chrome のヘッドレス表示試験。--images で比較画像を保存する。
// --baseline=<git revision> で変更前の版を指定できる。
import {createServer} from 'node:http';
import {readFile,mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {spawn,execFileSync} from 'node:child_process';
import {resolve,sep,extname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const root=resolve(fileURLToPath(new URL('../../',import.meta.url)));
const baseline=process.argv.find(a=>a.startsWith('--baseline='))?.slice(11)||'ad1269566138b16edaa6e20b4e07daa6fbf6fd00';
const images=process.argv.includes('--images'),out=resolve(root,'docs/log/img_2026-12-18_highschool-screen-review');
const changed=new Set(['ui/players.js','ui/tactics.js','ui/club.js','ui/coach.css','ui/extremeOutlook.js','ui/schedule.js','ui/training.js','ui/actions.js','ui/app.js']);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json'};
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
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`;
const profile=await mkdtemp(join(tmpdir(),'hsf-screen-review-'));
const exe=[process.env.EDGE_PATH,'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find(p=>p&&existsSync(p));
if(!exe){server.close();throw Error('Edge/Chrome が見つかりません。EDGE_PATH を指定してください。');}
const browser=spawn(exe,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-extensions','--disable-background-networking','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
let browserError='';browser.stderr.on('data',b=>{browserError=(browserError+b).slice(-3000);});
let socket;
try{
  const portFile=join(profile,'DevToolsActivePort');
  for(let i=0;i<150&&!existsSync(portFile);i++)await sleep(100);
  if(!existsSync(portFile))throw Error(`ブラウザの接続失敗 (${browser.exitCode}): ${browserError}`);
  const port=(await readFile(portFile,'utf8')).split(/\r?\n/)[0];
  const pages=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
  let serial=0;const pending=new Map();
  socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
  await send('Page.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});await send('Network.setCacheDisabled',{cacheDisabled:true});
  await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:false});
  if(images)await mkdir(out,{recursive:true});
  async function navigate(url,title=false){
    await send('Page.navigate',{url});
    for(let i=0;i<300;i++){
      await sleep(100);
      try{
        const v=await evaluate(title?`location.href===${JSON.stringify(url)}&&!!document.querySelector('[aria-label="高校監督の説明"]')`:`location.href===${JSON.stringify(url)}&&window.reviewResult`);
        if(v){
          if(title){await evaluate(`document.querySelector('[aria-label="高校監督の説明"]').click()`);await sleep(150);return await evaluate(`({ok:document.querySelector('dialog[open]')?.textContent.includes('春から始まる'),text:document.querySelector('dialog[open]')?.textContent})`);}
          return v;
        }
      }catch{}
    }
    throw Error('画面の読み込みが時間切れ '+url);
  }
  async function shot(name){if(!images)return;const s=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(out,name+'.png'),Buffer.from(s.data,'base64'));}
  const cases=[...Array.from({length:11},(_,i)=>[i+1,'']),[2,'injured'],[3,'top'],[6,'zero'],[8,'unknown'],[13,''],[14,''],[15,''],[16,'']];
  const only=process.argv.find(a=>a.startsWith('--case='))?.slice(7);
  for(const [id,variant] of cases){
    if(only&&String(id)!==only)continue;
    const suffix=`${id}${variant?'-'+variant:''}`,url=`${base}/sim/test/highSchoolScreenReview.html?case=${id}&variant=${variant}${process.argv.includes('--details')?'&details=1':''}`;
    const result=await navigate(url);
    if(!result.ok)throw Error(`${suffix}: ${result.error}`);
    console.log(`OK ${suffix} 844×390 表示${result.initialVisible??result.visible}字`);
    if(result.parts?.length)console.log(JSON.stringify(result.parts));
    if(!variant&&[1,3,5,6,8,10,11].includes(id)){
      await shot(suffix+'-after');
      const old=await navigate(`${base}/before/sim/test/highSchoolScreenReview.html?case=${id}&old=1`);
      if(!old.ok)throw Error(`変更前 ${id}: ${old.error}`);
      await shot(suffix+'-before');
    }
  }
  for(const before of only?[]:[false,true]){
    const r=await navigate(`${base}/${before?'before/':''}game.html`,true);
    if(!r.ok||!before&&!r.text.includes('選手を育て'))throw Error('高校モードの説明が不一致');
    await shot('12-'+(before?'before':'after'));
  }
  if(!only)console.log('OK 12 タイトルの説明 844×390');
  await Promise.race([send('Browser.close'),sleep(1500)]);
}finally{
  socket?.close();browser.kill();browser.stderr.destroy();browser.unref();server.closeAllConnections();server.close();server.unref();
  await sleep(500);
  // この試験が作成した一時プロファイルだけを片付ける。
  if(resolve(profile).startsWith(resolve(tmpdir(),'hsf-screen-review-')))await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(()=>{});
}
