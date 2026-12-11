// B118 の確認用: 3D ビューア（tools/viewer3d.html）を画面の大きさ・会場・画質・カメラを変えて撮る。描画の確認だけで、試合の結果に影響しない。
// 使い方: node tools/b118shots.mjs 出力フォルダ [--sizes 844x390,390x844] [--venues turf,pro] [--q 0,1,2] [--cams tv] [--skip 0,1500] [--wait 5] [--drag 60] [--zoom 800]
//   必要: Playwright（PLAYWRIGHT）・Chrome（CHROME）。ファイル名は 会場_q画質_カメラ_幅x高さ_s秒.png
import http from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const sizes = opt('sizes', '844x390,390x844,667x375,375x667').split(','), venues = opt('venues', 'turf').split(','), qs = opt('q', '0').split(','), cams = opt('cams', 'tv').split(','), skips = opt('skip', '0').split(','), wait = +opt('wait', 5), port = +opt('port', 8151), extra = opt('qs', ''), drag = +opt('drag', 0), zoom = +opt('zoom', 0);
const out = args[0] || 'shots'; mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = http.createServer((req, res) => { const f = join(ROOT, decodeURIComponent(req.url.split('?')[0])); if (!f.startsWith(ROOT) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f)); }).listen(port);
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
for (const sz of sizes) for (const v of venues) for (const q of qs) for (const c of cams) for (const s of skips) {
  const [w, h] = sz.split('x').map(Number);
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
  await page.goto(`http://localhost:${port}/tools/viewer3d.html?ui=0&seed=1&venue=${v}&q=${q}&cam=${c}&skip=${s}${extra ? '&' + extra : ''}`);
  await page.waitForFunction(() => window.mm && window.view3d, null, { timeout: 180000 });
  await page.waitForTimeout(wait * 1000);
  if (drag) { await page.mouse.move(w / 2, h / 2); await page.mouse.down(); for (let k = 1; k <= 10; k++) await page.mouse.move(w / 2, h / 2 - drag * k / 10); await page.mouse.up(); await page.waitForTimeout(1500); } // drag=上へ指を動かす量（px。負は下へ）。指を上に払う＝カメラが下がる
  if (zoom) { await page.mouse.move(w / 2, h / 2); await page.mouse.wheel(0, zoom); await page.waitForTimeout(1500); } // zoom=ホイール量（正で引く）
  const f = `${out}/${v}_q${q}_${c}_${sz}_s${s}${drag ? '_d' + drag : ''}${zoom ? '_z' + zoom : ''}.png`;
  await page.screenshot({ path: f });
  const info = await page.evaluate(() => { const v = window.view3d; return { ndc: v.ballNdc?.(), user: v.getUser?.() }; });
  console.log(f, JSON.stringify(info));
  await page.close();
}
await browser.close(); server.close();
