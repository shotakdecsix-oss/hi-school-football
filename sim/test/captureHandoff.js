// 専用の開発用Chrome（--headless --remote-debugging-port=9337）とlocalhost:8767が必要。
// 実時間でUIの結果を待つ。ヘッドレスの仮想時計でWorkerの読込を追い越さない。
import {writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const page=['talkView','uiFixLineup','equipmentView','matchBar2View','playerTabsView','matchBarView','lineupUndoView','growthWeekView','personalInstrView','yearGoalsView','personalityView','traits','handoffScreens','trainingVisuals','v39Handoff','v40Handoff','injuryManual','finance','subLayout','traitLines','opponentInfo','labelHelp','practicePicker','goalOverlay','fatigueBubble','matchStatsView','importantMatch','leagueLines','clockDisplay','blankTap'].includes(process.argv[2])?process.argv[2]:'engineHandoff';
const cases=page==='trainingVisuals'?[['screen',667,375,''],['screen-pc',1280,800,''],['overlay',667,375,'?view=overlay'],['overlay-pc',1280,800,'?view=overlay'],['gallery',1280,800,'?view=gallery'],['static',667,375,'?view=static'],['reduced',667,375,'?view=reduced']]:page==='handoffScreens'?['schedule','alumni','prep','players','playerlist-label','familiarity','lineup-label','lineup-swap','candidate-label','scout-label'].flatMap(view=>[[view,667,375,`?view=${view}`],[view+'-pc',1280,800,`?view=${view}`]]):page==='traits'?[['report',667,375,''],['players',667,375,'?view=players'],['report-pc',1280,800,''],['players-pc',1280,800,'?view=players']]:[['fitness',667,375,'?view'],['plans',667,375,''],['prep',1280,800,'?screen=prep'],['live',667,375,'?screen=live'],['3d',667,375,'?screen=3d'],['kit',667,375,'?screen=kit']];
let failures=0;
if(page==='uiFixLineup')cases.splice(0,cases.length,...['alumni','official','practice','advice'].flatMap(mode=>[[667,375],[844,390],...(mode==='advice'?[]:[[375,667],[390,844]])].map(([w,h])=>[`${mode}-${w}`,w,h,`?mode=${mode}`])));
if(page==='v39Handoff')cases.splice(0,cases.length,...['live','red','added','miss','camp','camp-home','camp-out','camp-popup'].flatMap(view=>[[view,667,375,`?view=${view}`],[view+'-pc',1280,800,`?view=${view}`]]));
if(page==='v40Handoff')cases.splice(0,cases.length,...['injury','auto-sub','no-sub','summary','down','up','replay','switch'].flatMap(view=>[[view,667,375,`?view=${view}`],[view+'-pc',1280,800,`?view=${view}`]]));
if(page==='injuryManual')cases.splice(0,cases.length,['mobile',667,375,''],['pc',1280,800,''],['no-sub',667,375,'?no-sub'],['finish',667,375,'?finish']);
if(page==='subLayout')cases.splice(0,cases.length,...[[844,390],[932,430],[667,375]].flatMap(([w,h])=>[[`sub-${w}`,w,h,''],[`sub-cards-${w}`,w,h,'?cards'],[`injury-${w}`,w,h,'?injury']]));
if(page==='traitLines')cases.splice(0,cases.length,['mobile',667,375,''],['wide',844,390,''],['pc',1280,800,'']);
if(page==='matchBar2View')cases.splice(0,cases.length,['h1-on',667,375,'?half=1&text=前半 12:30（45分ハーフ）'],['h1-bare',667,375,'?half=1&bare'],['h2-on',667,375,'?half=2&text=後半 57:00（45分ハーフ）'],['h2-bare',667,375,'?half=2&bare'],['h3-on',667,375,'?half=3'],['h4-bare',667,375,'?half=4&bare'],['added',667,375,'?half=1&added&text=前半 45%2B0:30（45分ハーフ）'],['h1-3d-on',667,375,'?half=1&3d'],['h1-3d-bare',667,375,'?half=1&3d&bare']);
if(page==='equipmentView')cases.splice(0,cases.length,['ops-buy',667,375,'?view=ops'],['ops-due',667,375,'?view=ops&due'],['ops-none',667,375,'?view=ops&none'],['ops-poor',667,375,'?view=ops&none&poor'],['train',667,375,'?view=train'],['train-none',667,375,'?view=train&none'],['review-due',667,375,'?view=review&due'],['review-ok',667,375,'?view=review']);
if(page==='blankTap')cases.splice(0,cases.length,['2d-667',667,375,''],['2d-844',844,390,''],['3d-844',844,390,'?3d'],['3d-932',932,430,'?3d']);
if(page==='labelHelp')cases.splice(0,cases.length,['mobile',667,375,''],['wide',844,390,''],['pc',1280,800,'']);
if(page==='fatigueBubble')cases.splice(0,cases.length,...[[667,375],[844,390],[932,430],[1280,800]].flatMap(([w,h])=>[['show-'+w,w,h,''],['accept-'+w,w,h,'?mode=accept'],['later-'+w,w,h,'?mode=later'],['panel-'+w,w,h,'?mode=panel']]));
if(page==='matchStatsView')cases.splice(0,cases.length,...[[667,375],[844,390],[932,430],[1280,800]].flatMap(([w,h])=>[['dialog-'+w,w,h,''],['flow-'+w,w,h,'?mode=flow'],['live-'+w,w,h,'?mode=live']]));
if(page==='matchStatsView'&&process.argv[3]==='result')cases.splice(0,cases.length,...[[667,375],[844,390],[932,430]].flatMap(([w,h])=>['win','final','draw','lose','flow','off'].map(t=>[`result-${t}-${w}`,w,h,`?mode=result-${t}`])));
if(page==='matchStatsView'&&process.argv[3]?.startsWith('bg'))cases.splice(0,cases.length,['bg-alive-667',667,375,'?mode=bg-alive'],['bg-dead-667',667,375,'?mode=bg-dead'],['bg-frozen-667',667,375,'?mode=bg-frozen'],['bg-frozen-844',844,390,'?mode=bg-frozen'],['bg-alive-844',844,390,'?mode=bg-alive'],['bg-dead-844',844,390,'?mode=bg-dead'],['bg-gl-667',667,375,'?mode=bg-gl'],['bg-touch-667',667,375,'?mode=bg-touch'],['bg-touch-844',844,390,'?mode=bg-touch']);
if(page==='matchStatsView'&&process.argv[3]==='camera')cases.splice(0,cases.length,['camera-667',667,375,'?mode=camera'],['camera-844',844,390,'?mode=camera']);
if(page==='talkView')cases.splice(0,cases.length,...['choose','light','used','error','result'].flatMap(m=>[[`${m}-844`,844,390,`?mode=${m}`],[`${m}-667`,667,375,`?mode=${m}`],[`${m}-932`,932,430,`?mode=${m}`],[`${m}-390`,390,330,`?mode=${m}`]]));
if(page==='practicePicker')cases.splice(0,cases.length,['mobile',667,375,''],['wide',844,390,''],['pc',1280,800,'']);
if(page==='handoffScreens')cases.push(['lineup-label-844',844,390,'?view=lineup-label'],['lineup-label-932',932,430,'?view=lineup-label'],['lineup-swap-844',844,390,'?view=lineup-swap'],['lineup-label-667',667,375,'?view=lineup-label'],['lineup-top-667',667,375,'?view=lineup-label&top'],['lineup-top-844',844,390,'?view=lineup-label&top'],['lineup-top-932',932,430,'?view=lineup-label&top'],['bench-pos-667',667,375,'?view=bench-pos'],['bench-pos-844',844,390,'?view=bench-pos'],['bench-pos-932',932,430,'?view=bench-pos'],['zone-select-667',667,375,'?view=zone-select'],['role-pick-667',667,375,'?view=role-pick'],['role-pick-844',844,390,'?view=role-pick'],['role-pick-932',932,430,'?view=role-pick']);
if(page==='handoffScreens'&&process.argv[3]==='kit')cases.splice(0,cases.length,...[['yellow','f2c200'],['navy','1b2a6b'],['red','d62828'],['white','ffffff'],['green','1b8a3a']].flatMap(([k,c])=>[[`kit-${k}-667`,667,375,`?view=playerlist-label&kit=${c}`],[`kit-${k}-844`,844,390,`?view=lineup-label&kit=${c}`],[`kit-${k}-932`,932,430,`?view=schedule&kit=${c}`]]));
if(page==='playerTabsView')cases.splice(0,cases.length,['t-667',667,375,''],['t-844',844,390,'']);
if(page==='matchBarView')cases.splice(0,cases.length,['bar-667',667,375,''],['bar-844',844,390,''],['bar-menu-667',667,375,'?menu']);
if(page==='lineupUndoView')cases.splice(0,cases.length,['u-667',667,375,''],['u-844',844,390,'']);
if(page==='growthWeekView')cases.splice(0,cases.length,['g-667',667,375,''],['g-844',844,390,'']);
if(page==='personalInstrView')cases.splice(0,cases.length,['p-667',667,375,''],['p-844',844,390,'']);
if(page==='yearGoalsView')cases.splice(0,cases.length,...['choose','progress','achieved','summer','review'].flatMap(v=>[[v+'-667',667,375,`?view=${v}`],[v+'-844',844,390,`?view=${v}`]]));
if(page==='personalityView')cases.splice(0,cases.length,['person-667',667,375,'?tab=人物'],['mood-bench-667',667,375,'?tab=気持ち&mood=bench'],['mood-tired-667',667,375,'?tab=気持ち&type=careful&mood=tired'],['person-close-667',667,375,'?tab=人物&type=jolly'],['person-844',844,390,'?tab=人物'],['mood-844',844,390,'?tab=気持ち&mood=bench']);
if(page==='opponentInfo')cases.splice(0,cases.length,['mobile',667,375,''],['wide',844,390,''],['pc',1280,800,''],['rival-667',667,375,'?rival=1'],['rival-844',844,390,'?rival=1']);
if(page==='finance')cases.splice(0,cases.length,['mobile',667,375,''],['pc',1280,800,'']);
if(page==='goalOverlay')cases.splice(0,cases.length,['mobile',667,375,'']);
if(page==='importantMatch')cases.splice(0,cases.length,['mobile',667,375,'']);
if(page==='leagueLines')cases.splice(0,cases.length,['mobile',667,375,'']);
if(page==='clockDisplay')cases.splice(0,cases.length,['mobile',667,375,'']);
for(let n=0;n<100;n++){
  try{await fetch('http://127.0.0.1:9337/json/version');break;}
  catch(e){if(n===99)throw e;await new Promise(r=>setTimeout(r,100));}
}
for(const [name,width,height,query] of cases.filter(([name])=>!process.argv[3]||name.startsWith(process.argv[3]))){
  const target=await (await fetch('http://127.0.0.1:9337/json/new?about:blank',{method:'PUT'})).json();
  const ws=new WebSocket(target.webSocketDebuggerUrl),pending=new Map(),errors=[];let seq=0;
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);}});
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  function send(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
  await send('Page.enable');await send('Page.bringToFront');await send('Runtime.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  if(name==='reduced')await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await send('Page.navigate',{url:`http://127.0.0.1:8767/sim/test/${page}.html${query}`});
  let result='RUNNING';const until=performance.now()+(page==='fatigueBubble'?280000:60000);
  while(performance.now()<until){const r=await send('Runtime.evaluate',{expression:"document.querySelector('#result')?.textContent",returnByValue:true});result=errors.length?'FAIL '+errors.join('\n'):r.result.value||'RUNNING';if(/^(PASS|FAIL)/.test(result))break;await new Promise(r=>setTimeout(r,100));}
  await send('Runtime.evaluate',{expression:'new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))',awaitPromise:true});
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(tmpdir(),`hsf-${page}-${name}-final.png`),Buffer.from(shot.data,'base64'));
  console.log(result);if(!result.startsWith('PASS'))failures++;
  await fetch(`http://127.0.0.1:9337/json/close/${target.id}`);
  ws.close();
}
if(failures)throw Error(`${failures} UI checks failed`);
