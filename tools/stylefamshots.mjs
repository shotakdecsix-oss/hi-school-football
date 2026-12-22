// 習熟度のスタイル別化 段階2: 戦術画面（スタメン・スタイル・指示の変更中）・試合前の当日指示と選手詳細の連携の画像と「見える字数」を 844×390・667×375 で取る（2026-12-10）。
//   node tools/stylefamshots.mjs 出力フォルダ 接頭辞
// 画面は ui/tactics.js の TacticsScreen を単体で表示する（外側のナビは含まない）。ヘッドレス Chrome（playwright）が要る。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const [out = '/tmp/shots', prefix = 'shot'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const css = ['game', 'players', 'matches', 'extremeAura', 'training', 'recruiting', 'dashboard', 'coach', 'talk', 'trainingScene', 'successFeel', 'feel'].map(n => `<link rel="stylesheet" href="/ui/${n}.css">`).join('');
const harness = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><div id="app"></div><script type="module">
import {html,render,useState} from '/ui/vendor/preact-htm.js';
import {TacticsScreen} from '/ui/tactics.js';
import {newGame} from '/sim/state.js';
import {baseSetup,saveBaseSetup,deleteTacticPreset} from '/sim/friendly.js';
import {ownPlayers} from '/sim/players.js';
import {CohesionDetails} from '/ui/cohesionReadout.js';
import {MatchesHub} from '/ui/matches.js';
let state=newGame(20261115);
const setup=baseSetup(state);
state=saveBaseSetup(state,{...setup,tactics:{line:.5,pressZone:1,pressPower:1,compact:1,onLose:1,onWin:.5,tempo:.5}});
// 浸透をスタイルごとに変える（ゲーゲンプレスを育てた想定）
const base={positional:.55,gegen:.84,counter:.5,wide:.62,direct:.71,balance:.66};
state.club.cohesion.fam={};
ownPlayers(state).forEach((p,i)=>{for(const [s,v] of Object.entries(base)){(state.club.cohesion.fam[s]??={})[p.id]=Math.min(1,Math.round((v+((i*7)%11-5)/100)*1e4)/1e4);}});
const detail=new URLSearchParams(location.search).get('detail');
function App(){if(new URLSearchParams(location.search).get('hub'))return html\`<\${MatchesHub} state=\${state} busy=\${false} onStart=\${()=>{}} onSchedule=\${()=>{}}/>\`;if(detail){const p=ownPlayers(state)[0];return html\`<main class="coach-screen soft-ui"><div class="screen-body"><\${CohesionDetails} state=\${state} player=\${p}/></div></main>\`;}const [s,setS]=useState(state);window.__state=()=>s;
  return html\`<\${TacticsScreen} state=\${s} busy=\${false} onSave=\${async x=>{try{setS(saveBaseSetup(s,x));return true;}catch(e){window.__err=e.message;return false;}}} onDelete=\${async id=>{try{setS(deleteTacticPreset(s,id));return true;}catch(e){window.__err=e.message;return false;}}}/>\`;}
render(html\`<\${App}/>\`,document.getElementById('app'));window.__ready=1;
</script></body></html>`;
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__h.html') { res.writeHead(200, { 'content-type': types['.html'] }); return res.end(harness); }
  const file = resolve(root, '.' + decodeURIComponent(u.pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(d => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' });
const count = () => { // 最初の表示（スクロールなし）に見える文字数（空白を除く）。aria-label・title は数えない
  const W = innerWidth, H = innerHeight; let n = 0;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t; (t = w.nextNode());) {
    const s = t.nodeValue.replace(/\s/g, ''); if (!s) continue;
    const e = t.parentElement; if (!e || e.closest('script,style')) continue;
    const d = e.closest('details:not([open])'); if (d && !e.closest('summary')) continue; // 閉じた「？」・開く前の中身は見えない
    const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const r = document.createRange(); r.selectNodeContents(t);
    for (const b of r.getClientRects()) if (b.width > 0 && b.bottom > 0 && b.top < H && b.right > 0 && b.left < W) { n += s.length; break; }
  }
  return n;
};
const result = {};
try {
  for (const [w, h] of [[844, 390], [667, 375]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 }), errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
    const shot = async name => { await page.waitForTimeout(200); await page.screenshot({ path: `${out}/${prefix}_${name}_${w}x${h}.png` });
      const overflow = await page.evaluate(() => { const bad = []; for (const e of document.querySelectorAll('main *')) { if (e.closest('details:not([open])') && !e.closest('summary')) continue; const r = e.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 1 || r.left < -1)) bad.push(e.tagName + '.' + e.className + ':' + (e.textContent || '').slice(0, 12)); } return bad.slice(0, 5); });
      result[`${name}_${w}x${h}`] = { chars: await page.evaluate(count), docOverflowX: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), overflow }; };
    await page.goto(`${base}/__h.html`); await page.waitForFunction(() => window.__ready, null, { timeout: 8000 }).catch(() => { console.error(errs.join(' | ')); process.exit(1); }); await page.waitForTimeout(300);
    await shot('lineup');
    await page.getByRole('button', { name: /スタイル/ }).first().click(); await shot('style');
    await page.locator('.compact-tactics .bar-scroll button', { hasText: '守備' }).click(); await page.waitForTimeout(100);
    await page.locator('.instruction-grid select').first().selectOption('-1'); await page.locator('.instruction-grid select').nth(1).selectOption('-1'); await shot('changing');
    await page.locator('.style-fam-row .mini-help summary').click(); await shot('help');
    await page.goto(`${base}/__h.html?hub=1`); await page.waitForFunction(() => window.__ready); await page.waitForTimeout(300);
    await page.locator('.match-preparation .bar-scroll button', { hasText: '当日指示' }).click(); await shot('matchday');
    await page.locator('.compact-tactics .bar-scroll button', { hasText: '守備' }).click(); await page.waitForTimeout(100);
    await page.locator('.instruction-grid select').first().selectOption('-1'); await page.locator('.instruction-grid select').nth(1).selectOption('-1'); await shot('matchday-changing');
    await page.goto(`${base}/__h.html?detail=1`); await page.waitForFunction(() => window.__ready); await shot('detail');
    result[`errs_${w}`] = errs;
    await page.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result, null, 1));
