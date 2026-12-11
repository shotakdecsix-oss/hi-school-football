// 「終了まで計算」の確認ダイアログ（体力で自動交代の選択欄）と計算後の1行の画像・見える字数を、844×390・667×375 で取る（2026-12-11）。
//   node tools/autosubshots.mjs 出力フォルダ 接頭辞
// 部品 AutoSubSelect（ui/matches.js）を本物のダイアログと同じ形で表示する（試合の Worker は使わない）。ヘッドレス Chrome（playwright）が要る。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const [out = '/tmp/shots', prefix = 'autosub'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const css = ['game', 'matches'].map((n) => `<link rel="stylesheet" href="/ui/${n}.css">`).join('');
const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><div id="app"></div><script type="module">
import {html,render,useState,useEffect,useRef} from '/ui/vendor/preact-htm.js';
import {AutoSubSelect} from '/ui/matches.js';
import {LineIcon} from '/ui/lineIcon.js';
const help=new URLSearchParams(location.search).get('help');
function App(){const [v,setV]=useState(.5),d=useRef(null);useEffect(()=>{d.current.showModal();if(help)d.current.querySelector('details').open=true;},[]);
  return html\`<main class="coach-screen"><footer class="match-bottom"><div role="status" class="muted">試合終了<br/>計算 812 ms（描画・通信を除く）</div><p class="auto-sub-line"><\${LineIcon} name="transfer"/>自動交代: 後半18分 山田→佐藤、後半27分 鈴木→高橋</p></footer>
  <dialog ref=\${d} aria-label="終了まで計算"><form><div class="dialog-heading"><h2>終了まで計算</h2><button type="button">閉じる</button></div><p>観戦を省き、試合終了まで計算します。</p><\${AutoSubSelect} value=\${v} onChange=\${setV}/><button class="primary" type="button">計算する</button></form></dialog></main>\`;}
render(html\`<\${App}/>\`,document.getElementById('app'));window.__ready=1;</script></body></html>`;
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__auto.html') { res.writeHead(200, { 'content-type': types['.html'] }); return res.end(html); }
  const file = resolve(root, '.' + decodeURIComponent(u.pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
const result = {};
try {
  for (const [name, q] of [['dialog', ''], ['help', '?help=1']]) for (const [w, h] of [[844, 390], [667, 375]]) {
    const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 }), errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await p.goto(base + '/__auto.html' + q); await p.waitForFunction(() => window.__ready, null, { timeout: 15000 }).catch(() => errs.push('ready なし')); await p.waitForTimeout(400);
    await p.screenshot({ path: `${out}/${prefix}_${name}_${w}x${h}.png` });
    result[`${name} ${w}x${h}`] = { dialogChars: await p.evaluate(() => document.querySelector('dialog').innerText.replace(/\s/g, '').length), overflowX: await p.evaluate(() => [...document.querySelectorAll('dialog *')].some((e) => e.getBoundingClientRect().right > innerWidth + 1)), options: await p.evaluate(() => [...document.querySelectorAll('select option')].map((o) => o.textContent)), selected: await p.evaluate(() => document.querySelector('select').value), errs };
    await p.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result, null, 1));
