// 3Dモーションの連続コマを撮る（tools/motionlab.html をヘッドレス Chrome で開き、並べた画像を保存する）。描画の確認用で、試合の結果に影響しない。
// 使い方: node tools/motionshots.mjs 場面.json 出力フォルダ [--only 名前,…] [--n 1] [--q 1] [--port 8123]
//   場面.json: tools/motionscan.js --out の出力（{ 名前: [{ seed, t, who, … }] }）か、[{ name, seed, t, who, cam, dist, ch, pre, post, step }] の配列。
//   名前の頭で撮り方（カメラの向き・前後の長さ）を決める（下の PRESET）。場面ごとに cam などを書けばそちらが優先。
// 必要なもの: Playwright（PLAYWRIGHT=モジュールの場所。既定 'playwright'）と Chrome（CHROME=実行ファイル。既定は Playwright の Chromium）。
//   perf: true の場面は撮らずに、中継カメラで dur 秒を描いた1コマの計算時間（中央値・95%）と描画回数を出す（前後の比較用。実機の速さではない）。
//   ソフトウェア描画なので遅い（1場面 数秒〜十数秒）。姿勢を見るためのもので、滑らかさ・速さは分からない。
import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const only = opt('only', ''), per = +opt('n', 1), q = +opt('q', 1), port = +opt('port', 8123), extra = opt('extra', '');
const [src, outDir = '/tmp/motionshots'] = args;
if (!src) { console.log('使い方: node tools/motionshots.mjs 場面.json 出力フォルダ [--only 名前,…] [--n 1] [--q 1]'); process.exit(1); }
// 名前の頭 → 撮り方。cam: front=体の正面から・side=横から・back=後ろから。pre/post=場面の前後の tick・step=撮る間隔
const PRESET = [
  ['gk_hands', { cam: 'front', dist: 6, ch: 1.5, pre: 4, post: 76, step: 6 }],
  ['gk_goalkick', { cam: 'side', dist: 7, ch: 1.5, pre: 10, post: 36, step: 4 }],
  ['gk_1v1', { cam: 'front', dist: 9, ch: 2.2, pre: 0, post: 44, step: 4 }],
  ['gk_', { cam: 'front', dist: 7, ch: 1.5, pre: 6, post: 34, step: 2 }],
  ['recv_', { cam: 'side', dist: 5.5, ch: 1.4, pre: 14, post: 16, step: 2 }],
  ['kick_', { cam: 'side', dist: 5.5, ch: 1.4, pre: 14, post: 12, step: 2 }],
  ['header_', { cam: 'side', dist: 6.5, ch: 1.6, pre: 14, post: 14, step: 2 }],
  ['aerial_', { cam: 'side', dist: 6.5, ch: 1.6, pre: 14, post: 14, step: 2 }],
  ['carry_', { cam: 'side', dist: 5, ch: 1.4, pre: 16, post: 16, step: 2 }],
  ['slide', { cam: 'side', dist: 6, ch: 1.5, pre: 14, post: 14, step: 2 }],
  ['down', { cam: 'side', dist: 6, ch: 1.6, pre: 4, post: 100, step: 8 }],
  ['tk_', { cam: 'side', dist: 5, ch: 1.4, pre: 16, post: 14, step: 2 }],
  ['celeb_', { cam: 'front', dist: 13, ch: 2.4, pre: 2, post: 110, step: 10 }],
  ['idle_', { cam: 'front', dist: 7, ch: 1.5, pre: 0, post: 120, step: 12 }],
  ['restart_', { cam: 'side', dist: 6, ch: 1.6, pre: 20, post: 28, step: 4 }],
  ['', { cam: 'side', dist: 6, ch: 1.6, pre: 20, post: 20, step: 2 }],
];
const raw = JSON.parse(readFileSync(src, 'utf8'));
let scenes = Array.isArray(raw) ? raw : Object.entries(raw).flatMap(([name, list]) => list.slice(0, per).map((o, k) => ({ name: list.length > 1 && per > 1 ? `${name}_${k + 1}` : name, ...o })));
if (only) { const pick = only.split(','); scenes = scenes.filter((s) => pick.some((p) => s.name.startsWith(p))); }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !existsSync(p) || !statSync(p).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p));
}).listen(port);

const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const launch = () => pw.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-networking', '--no-first-run'] });
mkdirSync(outDir, { recursive: true });
for (const s of scenes) {
  const browser = await launch(); // 場面ごとに立ち上げ直す（ソフトウェア描画の WebGL は、続けて作ると文脈を作れなくなることがある）
  const page = await browser.newPage({ viewport: { width: 1980, height: 1300 } });
  page.on('pageerror', (e) => console.log('ページのエラー:', e.message));
  const p = { ...(PRESET.find(([k]) => s.name.startsWith(k))[1]), ...s };
  const qp = new URLSearchParams({ seed: p.seed, t: p.t, who: p.who, cam: p.cam, dist: p.dist, ch: p.ch, pre: p.pre, post: p.post, step: p.step, q: p.q ?? q, label: p.name, cols: p.cols ?? 6 });
  if (p.az !== undefined) qp.set('az', p.az);
  if (p.perf) { qp.set('perf', '1'); qp.set('dur', p.dur ?? 20); }
  if (p.airchk) { qp.set('airchk', '1'); qp.set('dur', p.dur ?? 300); qp.set('fps', p.fps ?? 60); } // 空中の球の動きの数字（tools/motionlab.html）
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/tools/motionlab.html?${qp}${extra ? '&' + extra : ''}`);
  await page.waitForFunction(() => window.__done, null, { timeout: 900000 });
  const done = await page.evaluate(() => window.__done);
  console.log('amount', JSON.stringify(await page.evaluate(() => (globalThis.__gk||[]).filter((r) => r[2] > 0.05).map((r) => r[1]+'/'+r[2]))));
  await browser.close();
  if (!done.png) { console.log(`${p.name}\t${JSON.stringify(done.info)}`); continue; } // perf: 1コマの計算時間・描画回数
  const file = join(outDir, `${p.name}.png`);
  writeFileSync(file, Buffer.from(done.png.split(',')[1], 'base64'));
  console.log(`${p.name}\t種${p.seed} t=${p.t} 選手${p.who}\t${((Date.now() - t0) / 1000).toFixed(1)}秒\t${file}`);
}
server.close();
