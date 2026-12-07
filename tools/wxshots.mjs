// E3-d の確認用: 3D ビューア（tools/viewer3d.html）を URL パラメータ付きでヘッドレス Chrome に開き、数秒後に1枚撮る。描画の確認で、試合の結果に影響しない。
// 使い方: node tools/wxshots.mjs 出力.png "seed=1&skip=40&q=2&cam=tv&weather=rain&wind=10&winddir=30" [--wait 6] [--port 8150]
//   パラメータ: viewer3d.html のもの（q=画質 0〜2・cam・weather・time・season・wind=m/s・winddir=度・skip=秒）。必要: Playwright（PLAYWRIGHT）・Chrome（CHROME）。
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const wait = +opt('wait', 6), port = +opt('port', 8150), [out, qs = ''] = args;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = http.createServer((req, res) => { const f = join(ROOT, decodeURIComponent(req.url.split('?')[0])); if (!f.startsWith(ROOT) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f)); }).listen(port);
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error') console.log('console.error', m.text().slice(0, 200)); });
await page.goto(`http://localhost:${port}/tools/viewer3d.html?ui=0&${qs}`);
await page.waitForFunction(() => window.mm && window.view3d, null, { timeout: 120000 });
await page.waitForTimeout(wait * 1000);
await page.screenshot({ path: out });
console.log('撮影', out, await page.evaluate(() => window.view3d.stats()));
await browser.close(); server.close();
