// 試合演出の画面確認: 844×390 で各演出を途中で止めて撮る。node tools/matchFxShots.mjs [出力先] （ヘッドレス Chrome・playwright）
import {createServer} from 'node:http';
import {readFile, mkdir, writeFile, rm} from 'node:fs/promises';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const root = new URL('../', import.meta.url), out = process.argv[2] ?? '/tmp/matchfx';
const css = ['ui/game.css', 'ui/coach.css', 'ui/matches.css', 'ui/matchFx.css', 'ui/gameSkin.css'];
const html = `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css.map(c => `<link rel="stylesheet" href="/${c}">`).join('')}
<style>body{margin:0;background:#1f5a33}</style><div id="app"></div><script type="module">
import {html,render} from '/ui/vendor/preact-htm.js';
import {MatchFx} from '/ui/matchFx.js';
import {fxScenes,chanceScene} from '/ui/matchFxScenes.js';
import {newGame} from '/sim/state.js';
import {baseSetup,prepareFriendly} from '/sim/friendly.js';
const state=newGame(842),input=prepareFriendly(state,baseSetup(state)).input,names=['伊勢原北高校','相模湘南学園'],persons=state.persons;
const ev=[[18000,1,0,9,7,0],[30000,1,1,20,-1,0],[31000,14,0,3,1],[32000,14,0,3,3],[33000,10,0,5,0,1,0],[34000,14,1,15,2]];
const all=fxScenes({input,events:ev,persons,names}),pick=k=>all.find(s=>s.kind===k);
const two=fxScenes({input,events:[[500,10,0,5,0,1,0],[500,10,0,6,1,1,1]],persons,names})[0];
const scenes={kickoff:{kind:'kickoff',half:1,t:0},chance:chanceScene({input,events:[],coming:[50,0,9],persons,names}),goal:pick('goal'),concede:pick('concede'),yellow:pick('yellow'),red:pick('red'),redDirect:all.filter(s=>s.kind==='red').at(-1),sub:pick('sub'),sub2:two,
  ht:{kind:'ht',t:1,score:[1,0],shots:[6,4]},ft:{kind:'ft',t:1,score:[2,2],pk:[4,3],shots:[12,9],outcome:'win'}};
window.kinds=Object.keys(scenes);
window.show=(k,colors)=>{render(null,document.querySelector('#app'));render(html\`<\${MatchFx} scene=\${{...scenes[k],id:k}} names=\${names} colors=\${colors} onSkip=\${()=>{window.skipped=k}} load=\${()=>Promise.resolve({poss:[56,44]})}/>\`,document.querySelector('#app'));};
window.ready=true;
</script>`;
const types = {js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png'};
const server = createServer(async (q, r) => {
  const path = decodeURIComponent(q.url.split('?')[0]).slice(1);
  if (!path) { r.writeHead(200, {'content-type': 'text/html'}); return r.end(html); }
  try { const data = await readFile(new URL(path, root)); r.writeHead(200, {'content-type': types[path.split('.').pop()] ?? 'application/octet-stream'}); r.end(data); }
  catch { r.writeHead(404); r.end(); }
});
await new Promise(r => server.listen(0, r));
await mkdir(out, {recursive: true});
const browser = await pw.chromium.launch({channel: 'chrome'}), bad = [];
const COLORS = {blue: [{shirt: '#1f70ff', gk: {shirt: '#32a852'}}, {shirt: '#d93048', gk: {shirt: '#eab308'}}], white: [{shirt: '#f4f4f4', gk: {shirt: '#32a852'}}, {shirt: '#111111', gk: {shirt: '#eab308'}}]};
for (const [label, opts, colors] of [['pop', {}, 'blue'], ['dark-white', {}, 'white'], ['se', {viewport: {width: 667, height: 375}}, 'blue'], ['reduced', {reducedMotion: 'reduce'}, 'blue']]) {
  const page = await browser.newPage({viewport: {width: 844, height: 390}, ...opts});
  page.on('pageerror', e => bad.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) bad.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.ready);
  if (label.startsWith('dark')) await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  for (const k of await page.evaluate(() => window.kinds)) {
    await page.evaluate(([k, c]) => window.show(k, c), [k, COLORS[colors]]); await page.waitForSelector('.mfx', {state: 'attached'});
    await page.evaluate(() => document.getAnimations().forEach(a => { a.pause(); a.currentTime = 1000; })); await page.waitForTimeout(80);
    await page.screenshot({path: `${out}/${label}-${k}.png`});
    if (label === 'pop' && k === 'goal') {
      for (const ms of [50, 2750]) {
        await page.evaluate(t => document.getAnimations().forEach(a => { a.currentTime = t; }), ms);
        await page.screenshot({path: `${out}/${label}-${k}-${ms}.png`});
      }
    }
    const anims = await page.evaluate(() => document.getAnimations().length);
    if (label === 'reduced' && anims) bad.push(`${k}: 動きを減らす設定でも動く`);
    await page.locator('.mfx-k-goal .mfx-stage, .mfx-hit, .mfx-ko-center').first().click({force: true}); if (await page.evaluate(() => window.skipped) !== k) bad.push(`${k}: タップで飛ばせない`);
  }
  await page.close();
}
await browser.close(); server.close();
console.log(bad.length ? 'FAIL\n' + bad.join('\n') : `OK ${out}`);
