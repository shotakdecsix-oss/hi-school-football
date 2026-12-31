// モーション素材の確認（描画だけ）。tools/mocapcmp.html をヘッドレス Chrome で開く。
// 使い方: node tools/mocapcmp.mjs scan [種,種…]                … シュートの場面ごとに素材が使われたか・靴と球の距離、走りの足の滑り・沈みを測る
//         node tools/mocapcmp.mjs shot 出力フォルダ 場面.json   … 場面を左右（従来／素材）で撮る。場面 = [{seed,t,dur(秒),slow,cam,title}]
// 必要: Playwright（PLAYWRIGHT=モジュールの場所）。
import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const [mode, a1, a2] = process.argv.slice(2);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !existsSync(p) || !statSync(p).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const chromium = pw.chromium || pw.default.chromium;
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1300, height: 700 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
page.setDefaultTimeout(1800000);
await page.goto(`http://127.0.0.1:${server.address().port}/tools/mocapcmp.html?${mode === 'scan' ? 'nr=1' : process.env.Q || ''}`);
await page.waitForFunction(() => window.__ready);
if (mode === 'scan') {
  for (const seed of (a1 || '1,2,3').split(',').map(Number)) {
    const r = await page.evaluate((seed) => {
      const c = window.cmp, log = c.load(seed), shots = log.filter((e) => e[1] === c.EV.SHOT), res = [];
      for (const e of shots) {
        const t = e[0], i = e[3];
        c.start({ t: t - 24, cam: 'tv' });
        let used = 0, best = null, prev = null; const slide = [], low = [];
        while (c.disp() < t + 12) {
          c.tick(false);
          const mi = c.info(1, i), old = c.info(0, i), d = mi.mc.mk ? c.disp() / 20 - mi.mc.mk.time : null;
          used = Math.max(used, mi.mc.kick); if (mi.mc.kick > 0) low.push(mi.low);
          const dd = Math.abs(c.disp() - t) / 20;
          if (dd < 0.12) { const o = { gap: mi.mc.toeGap, old: old.mc.toeGap }; best = { gap: Math.min(best?.gap ?? 9, o.gap), old: Math.min(best?.old ?? 9, o.old) }; }
        }
        res.push({ t, i, used: +used.toFixed(2), gap: best && +best.gap.toFixed(3), old: best && +best.old.toFixed(3), low: low.length ? +Math.min(...low).toFixed(3) : null });
      }
      // 走り: 最初の 90秒ぶんを流し、素材の重みが 0.95 超の選手の、着いている足（靴底 3cm 未満）の1コマの水平移動
      const run = { n: 0, frames: 0, all: 0, slide: [[], []], low: [[], []] };
      c.start({ t: 200, cam: 'tv' });
      const last = [];
      while (c.disp() < 200 + 1200) {
        c.tick(false);
        for (let i = 1; i < 22; i++) {
          if (i === 11) continue;
          const on = c.info(1, i); run.all++;
          const active = on.mc.run > 0.95 && !on.pose;
          if (active) run.frames++;
          for (const k of [0, 1]) {
            const mi = k ? on : c.info(0, i);
            if (active) run.low[k].push(mi.low);
            if (active && last[i]) { // 全部の靴底の点のうち、いちばん低い点（接地点）の水平移動（1/30 秒あたり m）
              let best = null; for (const s of [0, 1]) for (const n of [0, 1, 2]) { const p = mi.mc.feet[s][n]; if (!best || p[1] < best.p[1]) best = { p, q: last[i][k][s][n] }; }
              if (best.p[1] < 0.03 && best.q[1] < 0.03) run.slide[k].push(Math.hypot(best.p[0] - best.q[0], best.p[2] - best.q[2]));
            }
          }
          last[i] = [c.info(0, i).mc.feet, on.mc.feet];
        }
      }
      const st = (a) => { a.sort((x, y) => x - y); const n = a.length; return n ? { n, p50: +a[n >> 1].toFixed(3), p90: +a[Math.floor(n * 0.9)].toFixed(3), min: +a[0].toFixed(3), max: +a[n - 1].toFixed(3) } : null; };
      return { shots: res, runShare: +(run.frames / run.all).toFixed(3), slideOld: st(run.slide[0]), slideNew: st(run.slide[1]), lowOld: st(run.low[0]), lowNew: st(run.low[1]) };
    }, seed);
    console.log('seed', seed, JSON.stringify(r));
  }
} else {
  const scenes = JSON.parse(readFileSync(a2, 'utf8'));
  mkdirSync(a1, { recursive: true });
  let n = 0, loaded = null;
  for (const s of scenes) {
    if (loaded !== s.seed) { await page.evaluate((x) => { window.cmp.load(x); }, s.seed); loaded = s.seed; }
    await page.evaluate((o) => window.cmp.start(o), s);
    if (s.skip) await page.evaluate((n) => { for (let i = 0; i < n; i++) window.cmp.tick(false); }, Math.round(s.skip * 30));
    const frames = Math.round(s.dur * 30 / (s.slow || 1));
    for (let k = 0; k < frames; k++) {
      // slow: 同じコマを繰り返して遅回し（描画は 30fps のまま）
      const url = await page.evaluate(({ k, slow, title }) => { if (k % Math.round(1 / slow) === 0) window.cmp.tick(true, title); return window.cmp.png(); }, { k, slow: s.slow || 1, title: s.title });
      writeFileSync(join(a1, `f${String(n++).padStart(5, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log('撮影', s.title, n);
  }
}
console.log('コンソールのエラー:', errors.length ? errors.slice(0, 80) : 'なし');
await browser.close(); server.close();
