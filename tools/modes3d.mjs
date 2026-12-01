// 3D の試合画面（高校モード・サクセス）を本物の画面で開いて流す確認（tools/modes3d.html）。例外が出ない・3D が描かれている・試合が進むこと。
// 使い方: node tools/modes3d.mjs [出力フォルダ] [--sec 20] [--q 0,1,2] [--port 8150]
//   ヘッドレス Chrome（Playwright）。環境変数 PLAYWRIGHT（playwright の場所）・CHROME（Chrome の実行ファイル）。各画面の最後を 出力フォルダ/モード_q画質.png に撮る。
import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const sec = +opt('sec', 20), qs = opt('q', '1').split(',').map(Number), port = +opt('port', 8150), outDir = args[0] || 'modes3d_out';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !existsSync(p) || !statSync(p).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p));
}).listen(port);
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
mkdirSync(outDir, { recursive: true });
let bad = 0;
for (const mode of ['school', 'success']) for (const q of qs) {
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-networking', '--no-first-run'] });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } }), errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); }); // 読み込みの失敗は下（favicon を除く）
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errs.push(`${r.status()} ${r.url().replace(`http://localhost:${port}`, '')}`); });
  await page.goto(`http://localhost:${port}/tools/modes3d.html?mode=${mode}&q=${q}&sec=${sec}`);
  let r = null;
  try { await page.waitForFunction(() => window.__done, null, { timeout: (sec + 120) * 1000 }); r = await page.evaluate(() => window.__done); } catch (e) { r = { ok: false, mode, q, errors: ['時間切れ'] }; }
  const file = join(outDir, `${mode}_q${q}.png`); writeFileSync(file, await page.screenshot());
  const ok = r.ok && !errs.length; if (!ok) bad++;
  console.log(`${ok ? 'ok ' : 'NG '} ${mode} 画質${q}  描画 ${r.calls ?? '-'}回・${r.tris ?? '-'}三角形  試合の tick ${r.t0 ?? '-'}→${r.t1 ?? '-'}  ${[...(r.errors || []), ...errs].join(' / ')}  ${file}`);
  await browser.close();
}
server.close();
process.exit(bad ? 1 : 0);
