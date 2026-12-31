// 比較画像を out/ に撮る: node tools/proto3d/shot.mjs（Playwright・ソフトウェア描画。PLAYWRIGHT・CHROME で場所を指定できる）
import http from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url))), OUT = join(ROOT, 'out');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => { const f = join(ROOT, decodeURIComponent(req.url.split('?')[0])); if (!f.startsWith(ROOT) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f)); }).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await (pw.chromium || pw.default.chromium).launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
mkdirSync(OUT, { recursive: true });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300)));
const shots = {};
for (const view of ['goal', 'wide']) for (const mode of ['now', 'asset']) {
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/proto3d/index.html?mode=${mode}&view=${view}`);
  await page.waitForFunction(() => window.__done, null, { timeout: 180000 });
  const png = await page.screenshot({ path: join(OUT, `${view}_${mode}.png`) });
  shots[`${view}_${mode}`] = png.toString('base64');
  console.log(JSON.stringify(await page.evaluate(() => window.__done)));
}
await page.setViewportSize({ width: 1688, height: 828 });
await page.setContent('<body style="margin:0;display:grid;grid-template-columns:844px 844px;background:#111;color:#fff;font:16px sans-serif">' + ['goal', 'wide'].map((v) => ['now', 'asset'].map((m) => `<figure style="margin:0"><figcaption style="height:24px;padding-left:8px">${m === 'now' ? '現状' : '素材版'}（${v === 'goal' ? 'ゴール付近' : '引き'}）</figcaption><img src="data:image/png;base64,${shots[v + '_' + m]}" width="844" height="390"></figure>`).join('')).join('') + '</body>');
await page.screenshot({ path: join(OUT, 'compare.png') });
await browser.close(); server.close();
