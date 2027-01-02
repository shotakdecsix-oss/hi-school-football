const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import assert from 'node:assert/strict';
const root=process.cwd(), types={'.js':'text/javascript','.html':'text/html','.css':'text/css'};
const server=createServer(async(req,res)=>{if(req.url === '/seed'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><html><head></head><body></body></html>');return;}const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://x').pathname)); try {if(!path.startsWith(root+sep)) throw 0; const bytes=await readFile(path);res.writeHead(200,{'Content-Type':types[extname(path)]??'text/plain'});res.end(bytes);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r)); const base=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({channel:'chrome'}); const out=resolve('tmp-classic-shots'); await mkdir(out,{recursive:true});
try {for(const [width,height] of [[844,390],[667,375]]) {const page=await browser.newPage({viewport:{width,height},hasTouch:true}); const errors=[]; page.on('pageerror',e=>errors.push(e.message));
await page.goto(base+'/seed');
await page.evaluate(async()=>{for(const href of ['/ui/game.css','/ui/coach.css']) await new Promise((ok,ng)=>{const link=document.createElement('link');link.rel='stylesheet';link.href=href;link.onload=ok;link.onerror=ng;document.head.append(link);});
const {h,render,useState}=await import('/ui/vendor/preact-htm.js');const {TacticsBook}=await import('/ui/tacticsLibrary.js');const {newGame}=await import('/sim/state.js');const {baseSetup}=await import('/sim/friendly.js');const setup=baseSetup(newGame(23));
function App(){const [shelf,setShelf]=useState('classic');return h(TacticsBook,{mode:'school',setup,shelf,onShelf:setShelf,fromFormation:b=>b,onUse:make=>{window.selectedSetup=make(setup).setup;}});}
render(h(App),document.body);});
const result=await page.evaluate(async()=>{const {CLASSIC_TEAM_TACTICS:a,CLASSIC_TEAM_NAMES:n}=await import('/data/classicTeams.js');return a.filter(e=>e.instrBySlot&&n[e.id].group==='世界').map(e=>n[e.id].name.replace(/（[^（）]*）/g,'').trim())});
const button=name=>page.getByRole('button',{name,exact:true}), entry=page.locator('.library-entry').filter({hasText:result[0]});
while(!await entry.count()) await button('次へ').click();
await entry.first().click(); const checkbox=page.getByLabel('個人指示も入れる');assert.equal(await checkbox.isChecked(),true);
await page.screenshot({path:resolve(out,`list-${width}x${height}.png`)});
await button('これで作る').click();assert.ok(await page.evaluate(()=>Object.keys(window.selectedSetup.instr??{}).length));
await checkbox.uncheck();await button('これで作る').click();assert.equal(await page.evaluate(()=>Object.keys(window.selectedSetup.instr??{}).length),0);
await button('くわしく').click();
const dots=page.locator('.library-phase-pitch [data-slot]'); assert.equal(await dots.count(),10);
const gk=page.locator('.library-phase-pitch circle').first();const fixed=await gk.getAttribute('cx');
const spots=()=>dots.evaluateAll(es=>es.map(e=>[e.getAttribute('cx'),e.getAttribute('cy')]));
const initial=await spots();await button('攻撃・中盤').click();const next=await spots();assert.notDeepEqual(initial,next);
await button('再生').click();await page.waitForTimeout(1900);assert.notDeepEqual(next,await spots());assert.equal(await gk.getAttribute('cx'),fixed);await button('停止').click();
await page.screenshot({path:resolve(out,`detail-${width}x${height}.png`)});await button('一覧へ').click();
let checked=0;
for(const group of ['世界','日本','高校']) {await button(group).click();for(;;){checked+=await page.locator('.library-entry').count();const more=button('次へ');if(!await more.count()||await more.isDisabled())break;await more.click();}}
assert.equal(checked,45);assert.deepEqual(errors,[]);
await page.evaluate(async()=>{const {h,render}=await import('/ui/vendor/preact-htm.js'); render(null,document.body); const {ProTactics}=await import('/ui/proTactics.js');const {newPro}=await import('/sim/pro/state.js');const state=newPro(441,{clubName:'検証FC'});render(h(ProTactics,{state,onDraft:d=>window.changedPro=d?.setup,onSetup:()=>true}),document.body);});
await page.getByRole('button',{name:/タブを表示/}).click();await page.getByRole('button',{name:'個人指示',exact:true}).click();await page.locator('.personal-instr').waitFor();assert.ok(await page.locator('.personal-instr select').count()>=4);await page.screenshot({path:resolve(out,`pro-instr-${width}x${height}.png`)});await page.locator('.personal-instr select').first().selectOption('1');assert.ok(await page.evaluate(()=>Object.keys(window.changedPro.instr??{}).length));assert.deepEqual(errors,[]);await page.close(); console.log(`OK 名チーム・J個人指示画面 ${width}x${height}`);}} finally {await browser.close();server.close();}
