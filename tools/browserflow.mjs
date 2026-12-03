// ヘッドレス Chrome の通し試験。手動の workflow（.github/workflows/browser.yml）から起動する。
// playwright-core が要る（npm install --no-save playwright-core@1）。①game.html が開いて例外が出ない ②sim/test/flow.html の開始→再読込→再開
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import('playwright-core');
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`, started = Date.now();
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/game.html`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  if (errors.length || !(await page.innerText('body')).trim()) throw new Error('game.html が開けない: ' + errors.join(' / '));
  console.log('OK game.html の表示');
  // 試合ワーカーは作った直後に送った要求にも返事すること（読み込み経路のトップレベル await で最初の 'start' が失われた不具合 2026-12-03）
  const pong = await page.evaluate(() => new Promise((done) => { const w = new Worker('/sim/matchWorker.js', { type: 'module' }); w.onmessage = (e) => { w.terminate(); done(e.data); }; w.onerror = () => done('error'); w.postMessage({ id: 1, type: 'ping' }); setTimeout(() => done('timeout'), 15000); }));
  if (pong?.value !== 1) throw new Error('試合ワーカーが最初の要求に返事しない: ' + JSON.stringify(pong));
  console.log('OK 試合ワーカーの最初の要求');
  const phase = async (name) => {
    await page.waitForFunction(() => /PASS |FAIL /.test(document.getElementById('result')?.textContent || ''), null, { timeout: 600000 });
    const text = await page.innerText('#result'); console.log(text);
    if (!text.includes(`PASS ${name}`) || errors.length) throw new Error(`${name} に失敗 ${errors.join(' / ')}`);
  };
  await page.goto(`${base}/sim/test/flow.html`); await phase('start');
  await page.goto('about:blank'); await page.goto(`${base}/sim/test/flow.html#resume`); await phase('resume');
  console.log(`全部通った（${((Date.now() - started) / 1000).toFixed(1)}秒）`);
} finally { await browser.close(); server.close(); }
