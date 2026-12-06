// E3-c の確認用: 回転のある直接FKを、3D ビューア（tools/viewer3d.html）をヘッドレス Chrome で開いて撮る。描画の確認で、試合の結果に影響しない。
// 使い方: node tools/spinshots.mjs 出力フォルダ [--seed 100000] [--foot R|L] [--tick キックの tick] [--cam high] [--q 2] [--at 4,10,20,32] [--port 8124]
//   --tick のキック（tools/spinfind.js で探す）の少し前まで進めて、--at の tick 後の時点で一時停止して撮る。必要: Playwright（PLAYWRIGHT=モジュールの場所）・Chrome（CHROME=実行ファイル）。ソフトウェア描画で遅い。
import http from 'node:http';
import { readFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const seed = opt('seed', '100000'), foot = opt('foot', 'R'), tick = +opt('tick', 0), cam = opt('cam', 'high'), q = opt('q', '2'), at = opt('at', '4,10,20,32').split(',').map(Number), port = +opt('port', 8124), dist = opt('extra', '');
const outDir = args[0] || '/tmp/spinshots'; mkdirSync(outDir, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => { const f = join(ROOT, decodeURIComponent(req.url.split('?')[0])); if (!f.startsWith(ROOT) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f)); }).listen(port);
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
const skip = Math.max(0, tick / 20 - 2.5);
await page.goto(`http://localhost:${port}/tools/viewer3d.html?seed=${seed}&curve=${foot}&skip=${skip}&q=${q}&cam=${cam}&ui=0${dist ? '&' + dist : ''}`);
await page.waitForFunction(() => window.mm && window.view3d, null, { timeout: 120000 });
for (const d of at) {
  const target = tick + d;
  await page.waitForFunction((t) => window.mm.t >= t, target, { timeout: 600000, polling: 30 });
  await page.evaluate(() => document.getElementById('pz').click()); // 一時停止
  const got = await page.evaluate(() => window.mm.t);
  await page.waitForTimeout(1800); // 描画が追いつくのを待つ（ソフトウェア描画は遅い）
  await page.screenshot({ path: join(outDir, `${foot}_${seed}_${tick}_${String(d).padStart(3, '0')}.png`) });
  await page.evaluate(() => document.getElementById('pz').click()); // 再開
  console.log('撮影 +', d, 'tick（試合 t=', got, '）');
}
await browser.close(); server.close();
