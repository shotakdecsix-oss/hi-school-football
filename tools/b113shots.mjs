// B113 の画面（高校「部 → 運営」・サクセスの試合前）の画像と「見える字数」を、844×390・667×375 で取る（2026-12-10）。
//   node tools/b113shots.mjs 出力フォルダ 接頭辞      例: node tools/b113shots.mjs /tmp/shots before
// 画面は部品を単体で表示する（運営は ClubScreen の「運営」タブ。試合前は PreMatch を sx の枠に入れる。上のバー・ナビは含まない）。
// 運営は積立金が改修に足りない状態。試合前は リーグ戦（先発）・サブ組・カップ戦 の3つ。ヘッドレス Chrome（playwright）が要る。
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
const sxCss = link(['game', 'matches', 'success', 'successFeel']);
const page = (css, body) => `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><div id="app"></div><script type="module">${body}</script></body></html>`;
const ops = page(hsCss, `
import {html,render,useState} from '/ui/vendor/preact-htm.js';
import {ClubScreen,clubTab} from '/ui/club.js';
import {newGame} from '/sim/state.js';
import {calendar} from '/sim/clock.js';
const q=new URLSearchParams(location.search);
let state=newGame(20261115);
if(q.get('rich')){state.club.finance.savings=9999;}
if(q.get('full')){const season=calendar(state.clock.day).season;state.archive.records['income:'+(season-1)]={total:46,standing:18,support:23,alumni:5};state.club.fmgr={n:2,day:state.clock.day};state.club.finance.savings=150;}
clubTab.next='運営';
function App(){const [s,setS]=useState(state);
  return html\`<\${ClubScreen} state=\${s} busy=\${false} onExport=\${()=>{}} onRecruit=\${()=>{}} onChange=\${async f=>{try{setS(f(s));return true;}catch(e){window.__err=e.message;return false;}}}/>\`;}
render(html\`<\${App}/>\`,document.getElementById('app'));window.__ready=1;`);
const pre = page(sxCss, `
import {html,render} from '/ui/vendor/preact-htm.js';
import {PreMatch} from '/ui/successMatch.js';
import {newSuccess,advanceWeek,prepareMatch,prepareSubMatch,cupFixture} from '/sim/success/state.js';
import {joinClub} from '/sim/test/successJoin.js';
import {ENGINE_VERSION} from '/engine/consts.js';
const kind=new URLSearchParams(location.search).get('kind')||'main';
const week=s=>{const p=prepareMatch(s);return advanceWeek(s,{season:p.season,round:p.round,plan:p.plan,score:[p.round%3,1],hero:{status:'start',min:90,stats:null,cues:[]},replay:{engine:ENGINE_VERSION,check:'quick',input:p.input,events:[]}}).state;};
let s=newSuccess(7);s=joinClub(s,s.offers.at(-1).id);
for(let i=0;i<3;i++)s=week(s);
let prepared,main=null,cup=null;
if(kind==='sub'){const m0=prepareMatch(s),m={...m0,status:'bench',lineups:[{...m0.lineups[0],starters:m0.lineups[0].starters.filter(p=>p.id!=='hero')},m0.lineups[1]]},r={score:[2,1],hero:{min:12,status:'bench'},simple:false};main={prepared:m,result:r};prepared=prepareSubMatch(s,m,r)||prepareMatch(s);}
else if(kind==='cup'){let n=0;while(!cupFixture(s)&&n++<40)s=week(s);prepared=cupFixture(s)?prepareMatch(s,{cup:true}):prepareMatch(s);}
else prepared=prepareMatch(s);
window.__kind=prepared.cup?'cup':prepared.sub?'sub':'main';
render(html\`<main class="sx screen-pre"><\${PreMatch} state=\${s} prepared=\${prepared} main=\${main} cup=\${cup} onInstr=\${()=>{}} onPlay=\${()=>{}} onBack=\${()=>{}}/></main>\`,document.getElementById('app'));window.__ready=1;`);
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__ops.html' || u.pathname === '/__pre.html') { res.writeHead(200, { 'content-type': types['.html'] }); return res.end(u.pathname === '/__ops.html' ? ops : pre); }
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
const shots = [['ops', '/__ops.html'], ['ops_rich', '/__ops.html?rich=1'], ['ops_full', '/__ops.html?full=1'], ['ops_q', '/__ops.html?full=1', 'q'], ['pre_q', '/__pre.html?kind=sub', 'q'], ['pre_main', '/__pre.html?kind=main'], ['pre_sub', '/__pre.html?kind=sub'], ['pre_cup', '/__pre.html?kind=cup']];
const result = {};
try {
  for (const [name, url, act] of shots) for (const [w, h] of [[844, 390], [667, 375]]) {
    const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 }), errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await p.goto(base + url); await p.waitForFunction(() => window.__ready, null, { timeout: 15000 }).catch(() => errs.push('ready なし')); await p.waitForTimeout(400);
    if (act === 'q') { await p.locator('details.home-q > summary, details.sx-pre-q > summary').first().click(); await p.waitForTimeout(200); }
    await p.screenshot({ path: `${out}/${prefix}_${name}_${w}x${h}.png` });
    result[`${name} ${w}x${h}`] = { chars: await p.evaluate(count), all: await p.evaluate(() => document.body.innerText.replace(/\s/g, '').length), kind: await p.evaluate(() => window.__kind), docOverflowX: await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), bad: await p.evaluate(check), errs };
    await p.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result, null, 1));
