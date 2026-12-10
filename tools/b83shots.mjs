// B83 の画面（部の「実績」タブの連携コンビ・選手詳細の「連携」タブのコンビ）の画像と「見える字数」を、844×390・667×375 で取る（2026-12-10）。
//   node tools/b83shots.mjs 出力フォルダ 接頭辞      例: node tools/b83shots.mjs /tmp/shots b83
// 状態は newSeasonState に、自校の部員で作った試合の記録（認定つき）を足したもの（保存形式は同じ。画面の確認用）。ヘッドレス Chrome（playwright）が要る。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const [out = '/tmp/shots', prefix = 'shot'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const link = (names) => names.map((n) => `<link rel="stylesheet" href="/ui/${n}.css">`).join('');
const hsCss = link(['game', 'players', 'matches', 'extremeAura', 'training', 'recruiting', 'dashboard', 'coach', 'talk', 'trainingScene', 'successFeel', 'feel']);
const page = (css, body) => `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><div id="app"></div><script type="module">${body}</script></body></html>`;
const setup = `
import {newSeasonState} from '/sim/session.js';
let state=newSeasonState(20261115);
const ids=Object.values(state.persons).filter(p=>p.school===state.ownSchool&&p.play).map(p=>p.id).slice(0,8);
const T=[['long_feed'],['run_behind'],['playmaker'],['finisher'],['link_up'],['one_touch'],['cut_in','overlap'],['run_behind']];
const lineup={players:ids.map((id,i)=>({id,traits:T[i]})),bench:[]},opp={players:[],bench:[]};
const sc=(combos,who,goal=false)=>({k:0,n:1,start:0,shot:9,kind:'C',tier:0,combos,players:who.map(i=>({seat:i,id:ids[i]})),goal});
const ex=[sc([1],[0,1],true),sc([1],[0,1]),sc([3],[2,3]),sc([4],[4,5],true),sc([14],[6,4]),sc([1],[0,1,7])];
for(const [i,d] of [[0,0],[1,7],[2,14]].entries())state.matches['zz'+i]={id:'zz'+i,day:state.clock.day+d[1],res:{h:2,a:1},own:{input:{lineups:[lineup,opp]},extreme:ex.slice(i*2,i*2+2)}};
window.__ids=ids;
`;
const club = page(hsCss, setup + `
import {html,render,useState} from '/ui/vendor/preact-htm.js';
import {ClubScreen} from '/ui/club.js';
function App(){const [s,setS]=useState(state);
  return html\`<\${ClubScreen} state=\${s} busy=\${false} onExport=\${()=>{}} onRecruit=\${()=>{}} onChange=\${async f=>{try{setS(f(s));return true;}catch(e){window.__err=e.message;return false;}}}/>\`;}
render(html\`<\${App}/>\`,document.getElementById('app'));window.__ready=1;`);
const coh = page(hsCss, setup + `
import {html,render} from '/ui/vendor/preact-htm.js';
import {CohesionDetails} from '/ui/cohesionReadout.js';
const q=new URLSearchParams(location.search),p=state.persons[ids[+(q.get('p')||0)]];
render(html\`<main class="coach-screen squad-screen soft-ui"><div class="screen-body player-focus"><\${CohesionDetails} state=\${state} player=\${p}/></div></main>\`,document.getElementById('app'));window.__ready=1;`);
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__club.html' || u.pathname === '/__coh.html') { res.writeHead(200, { 'content-type': types['.html'] }); return res.end(u.pathname === '/__club.html' ? club : coh); }
  const file = resolve(root, '.' + decodeURIComponent(u.pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
const count = () => { // 最初の表示（スクロールなし）に見える文字数（空白を除く）。aria-label・title・閉じた details の中は数えない
  const W = innerWidth, H = innerHeight; let n = 0;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t; (t = w.nextNode());) {
    const s = t.nodeValue.replace(/\s/g, ''); if (!s) continue;
    const e = t.parentElement; if (!e || e.closest('script,style')) continue;
    const d = e.closest('details:not([open])'); if (d && !e.closest('summary')?.parentElement?.isSameNode(d)) continue; // 閉じた details の中身（summary 以外）は見えない
    const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const r = document.createRange(); r.selectNodeContents(t);
    for (const b of r.getClientRects()) if (b.width > 0 && b.bottom > 0 && b.top < H && b.right > 0 && b.left < W) { n += s.length; break; }
  }
  return n;
};
const check = () => { // はみ出し（横）と、文字の重なり（兄弟の行ボックスが重なる）を拾う
  const bad = [];
  for (const e of document.querySelectorAll('#app *')) { const r = e.getBoundingClientRect(); if (e.closest('details:not([open])') && !e.closest('summary')) continue; if (r.width && (r.right > innerWidth + 1 || r.left < -1)) bad.push('はみ出し:' + e.tagName + ':' + (e.textContent || '').trim().slice(0, 12)); }
  for (const e of document.querySelectorAll('#app button, #app summary, #app strong, #app b')) { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') bad.push('切れ:' + (e.textContent || '').trim().slice(0, 12)); }
  return bad.slice(0, 12);
};
const shots = [['honors', '/__club.html', 'honors'], ['honors_open', '/__club.html', 'open'], ['player_combo', '/__coh.html?p=0'], ['player_none', '/__coh.html?p=7']];
const result = {};
try {
  for (const [name, url, act] of shots) for (const [w, h] of [[844, 390], [667, 375]]) {
    const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 }), errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await p.goto(base + url); await p.waitForFunction(() => window.__ready, null, { timeout: 15000 }).catch(() => errs.push('ready なし')); await p.waitForTimeout(400);
    if (act) { await p.getByRole('button', { name: '実績' }).first().click(); await p.waitForTimeout(200); }
    if (act) await p.evaluate(() => document.querySelector('.honor-combos')?.scrollIntoView({ block: 'start' }));
    if (act === 'open') { await p.locator('.combo-tiles .honor-tile.done').first().click(); await p.waitForTimeout(200); await p.evaluate(() => document.querySelector('.honor-combos')?.scrollIntoView({ block: 'start' })); }
    await p.screenshot({ path: `${out}/${prefix}_${name}_${w}x${h}.png` });
    result[`${name} ${w}x${h}`] = { chars: await p.evaluate(count), all: await p.evaluate(() => document.body.innerText.replace(/\s/g, '').length), tabw: await p.evaluate(() => { const t = document.querySelector('.screen-tabs .match-tabs'); return t ? [t.scrollWidth, t.clientWidth] : null; }), tabs: await p.evaluate(() => { const t = document.querySelector('.screen-tabs'); if (!t) return null; const out = [...t.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(), c = b.closest('.match-tabs')?.getBoundingClientRect(); return r.right > innerWidth + 1 || (c && r.right > c.right + 1); }).map((b) => b.textContent.trim()); return out; }), docOverflowX: await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), bad: await p.evaluate(check), errs };
    await p.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result, null, 1));
