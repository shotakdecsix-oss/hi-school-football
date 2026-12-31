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
const all = [];
if (mode === 'scan') { // MC=JSON で条件の値を差し替えて測れる。窓 = 種ごとに 200〜, 40000〜, 90000〜 の WIN tick
  const WIN = +(process.env.WIN ?? 1200) /* 0 = シュートの場面だけ */, over = JSON.parse(process.env.MC || '{}');
  for (const seed of (a1 || '1,2').split(',').map(Number)) {
    const r = await page.evaluate(([seed, WIN, over]) => {
      const c = window.cmp; Object.assign(c.MC, over); const log = c.load(seed);
      const run = { all: 0, half: 0, full: 0, bins: {} }, kicks = {}, total = { n: 0 };
      const add = (k, v) => { (run.bins[k] ||= []).push(v); };
      const pks = log.filter((e) => e[1] === c.EV.SHOT && e[7] === 2).map((e) => [e[0] - 40, e[0] + 12]);
      for (const [from, to] of [...(WIN ? [[200, 200 + WIN], [40000, 40000 + WIN], [90000, 90000 + WIN]] : log.filter((e) => e[1] === c.EV.SHOT && e[7] !== 2).map((e) => [e[0] - 30, e[0] + 12])), ...pks]) {
        c.start({ t: from, cam: 'tv' });
        const last = [], seen = new Map(), strikes = new Set();
        while (c.disp() < to) {
          c.tick(false);
          const now = c.disp() / 20;
          for (let i = 0; i < 22; i++) {
            const on = c.info(1, i), off = c.info(0, i), m = on.mc;
            if (off.strike && !off.pose) strikes.add(i + ':' + off.strike.time.toFixed(2));
            if (m.mk) {
              const key = i + ':' + m.mk.time.toFixed(2), d = now - m.mk.time;
              let o = seen.get(key); if (!o) seen.set(key, o = { kind: m.mk.kind, gap: 9, old: 9, sl: [], slOld: [] });
              if (Math.abs(d) < 0.08) { o.gap = Math.min(o.gap, Math.abs(m.toeGap), Math.abs(m.inGap)); o.old = Math.min(o.old, off.mc.anyGap); o.left = m.mk.left; }
              if (Math.abs(d) < 0.15 && last[i]) for (const [k, mi, arr] of [[0, off, o.slOld], [1, on, o.sl]]) { // 軸足（左）が着いているときの水平移動
                const sf = m.mk.left ? 1 : 0, p = mi.mc.feet[sf][1], q = last[i][k][sf][1]; if (p[1] < 0.04 && q[1] < 0.04) arr.push(Math.hypot(p[0] - q[0], p[2] - q[2])); }
            }
            if (i !== 0 && i !== 11) {
              run.all++; if (m.run > 0.5) run.half++; if (m.run > 0.95) run.full++;
              if (m.run > 0.5 && !on.pose && !m.mk && last[i]) {
                const bin = Math.abs(m.om) > 1.2 ? 'curve' : Math.abs(m.ac) > 2 ? 'accel' : 'steady';
                for (const [k, mi, name] of [[0, off, 'old'], [1, on, 'new']]) {
                  let best = null; for (const s of [0, 1]) for (const n of [0, 1, 2]) { const p = mi.mc.feet[s][n]; if (!best || p[1] < best.p[1]) best = { p, q: last[i][k][s][n] }; }
                  if (best.p[1] < 0.03) add(`${bin}:${name}:slide`, Math.hypot(best.p[0] - best.q[0], best.p[2] - best.q[2]));
                  add(`${bin}:${name}:low`, mi.low);
                }
              }
            }
            last[i] = [off.mc.feet, m.feet];
          }
        }
        total.n += strikes.size;
        for (const o of seen.values()) (kicks[o.kind] ||= []).push(o);
      }
      const why = {}; for (const k of window.kl || []) { const w = k.split('|')[0]; why[w] = (why[w] || 0) + 1; } window.kl = new Set();
      return { run, kicks, strikes: total.n, why };
    }, [seed, WIN, over]);
    all.push(r);
    console.error('seed', seed, 'done');
  }
  const q = (a, p) => (a.length ? +a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(3) : null);
  const mean = (a) => (a.length ? +(a.reduce((s, x) => s + x, 0) / a.length).toFixed(4) : null);
  const cat = (f) => all.flatMap(f);
  const sum = (f) => all.reduce((s, r) => s + f(r), 0);
  console.log('走りの素材の割合: 重み>0.5', (100 * sum((r) => r.run.half) / sum((r) => r.run.all)).toFixed(1), '% / >0.95', (100 * sum((r) => r.run.full) / sum((r) => r.run.all)).toFixed(1), '%');
  for (const k of [...new Set(all.flatMap((r) => Object.keys(r.run.bins)))].sort()) { const a = cat((r) => r.run.bins[k] || []); console.log(k.padEnd(18), 'n', a.length, 'mean', mean(a), 'p50', q(a, 0.5), 'p90', q(a, 0.9), 'min', q(a, 0)); }
  console.log('蹴りの判定', JSON.stringify(all.map((r) => r.why)));
  console.log('蹴り（従来の蹴りの数）', sum((r) => r.strikes));
  for (const kind of ['shot', 'pass', 'pkA', 'pkB']) { const a = cat((r) => r.kicks[kind] || []).filter((o) => o.gap < 9); if (!a.length) continue;
    const g = a.map((o) => o.gap), o0 = a.map((o) => o.old), sl = a.flatMap((o) => o.sl), so = a.flatMap((o) => o.slOld);
    console.log(kind, 'n', a.length, '球とのずれ 新 中央', q(g, 0.5), 'p90', q(g, 0.9), '最大', q(g, 1), '/ 従来 中央', q(o0, 0.5), 'p90', q(o0, 0.9), '最大', q(o0, 1), '| 軸足の移動 新', mean(sl), '従来', mean(so)); }
  console.log('コンソールのエラー:', errors.filter((e) => !/GPU stall/.test(e)).length ? errors.filter((e) => !/GPU stall/.test(e)).slice(0, 5) : 'なし');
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
