// B120 選手交代のカットインを、3D の試合画面（tools/viewer3d.html）の上に重ねて撮る（2026-12-11）。
//   node tools/b120shots.mjs 出力フォルダ      例: node tools/b120shots.mjs /tmp/b120
// 場面: own1（自校1人）・own3（自校3人同時）・opp（相手）・inj（自校の負傷交代）。横 844×390・667×375、縦 390×844・375×667。画質 0〜2 は 844×390 の own1 で。
// アニメの途中（帯がいちばん見えている時）で止めて撮る。見える字数・はみ出し・重なりも出す。ヘッドレス Chrome（playwright）が要る。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const [out = '/tmp/b120'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }).catch(() => pw.chromium.launch());
const overlay = async (kind) => { // 試合画面の CSS と CutIn を読み込み、交代の記録から帯を作って出す
  const { html, render } = await import('/ui/vendor/preact-htm.js'), { CutIn } = await import('/ui/matchView.js'), { subCuts } = await import('/ui/cutIn.js'), { EV } = await import('/engine/consts.js');
  for (const n of ['game', 'matches']) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `/ui/${n}.css`; document.head.append(l); await new Promise((d) => { l.onload = d; l.onerror = d; }); }
  const NM = ['山田 太郎', '佐々木 翔', '長谷川 健一郎', '渡辺 大和', '中村 陸', '小林 蓮', '加藤 悠真', '吉田 颯', '山口 湊', '松本 大翔', '井上 樹'];
  const team = (k) => ({ players: NM.map((name, i) => ({ id: `p${k}-${i}`, name, no: i + 1 })), bench: ['控え 一郎', '長谷部 健太郎', '石田 蒼', '森 陽向'].map((name, i) => ({ id: `b${k}-${i}`, name, no: 12 + i })) });
  const input = { teams: [team(0), team(1)] };
  const evs = { own1: [[100, EV.SUB, 0, 9, 1, 1]], own3: [[100, EV.SUB, 0, 9, 1, 1], [100, EV.SUB, 0, 2, 0, 1], [100, EV.SUB, 0, 7, 2, 1]], opp: [[100, EV.SUB, 1, 4, 3, 1]], inj: [[100, EV.SUB, 0, 2, 1, 1, 1]] }[kind];
  const cut = subCuts(input, evs, 0, {})[0], el = document.createElement('div'); document.body.append(el);
  render(html`<${CutIn} cut=${cut} onSkip=${() => {}}/>`, el);
  await new Promise((d) => setTimeout(d, 50));
  for (const a of document.getAnimations()) { a.pause(); a.currentTime = cut.ms * 0.5; }
};
const measure = () => { // 帯の高さ・見える字数（帯の中だけ）・横のはみ出し・子どうしの重なり
  const e = document.querySelector('.cut-in'); if (!e) return null;
  const r = e.getBoundingClientRect(); let chars = 0; const bad = [];
  const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let t; (t = w.nextNode());) chars += t.nodeValue.replace(/\s/g, '').length;
  for (const x of e.querySelectorAll('*')) { const b = x.getBoundingClientRect(); if (b.width && (b.right > innerWidth + 1 || b.left < -1)) bad.push('はみ出し:' + (x.textContent || '').trim().slice(0, 10)); }
  for (const x of e.querySelectorAll(".sub-side div > span")) if (x.scrollWidth > x.clientWidth + 1) bad.push('省略:' + x.textContent.trim());
  const rows = [...e.querySelectorAll('.sub-pair,.sub-title')].map((c) => c.getBoundingClientRect()); let over = false;
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) if (rows[i].bottom > rows[j].top + 1 && rows[j].bottom > rows[i].top + 1) over = true;
  return { top: Math.round(r.top), h: Math.round(r.height), chars, over, bad: bad.slice(0, 6) };
};
const jobs = [];
for (const kind of ['own1', 'own3', 'opp', 'inj']) for (const [w, h] of [[844, 390], [667, 375], [390, 844], [375, 667]]) jobs.push({ kind, w, h, q: 1 });
for (const q of [0, 2]) jobs.push({ kind: 'own1', w: 844, h: 390, q });
const result = {};
try {
  for (const { kind, w, h, q } of jobs) {
    const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1 }), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${base}/tools/viewer3d.html?q=${q}&ui=0&names=1&seed=3`); await p.waitForTimeout(4000);
    await p.evaluate(`(${overlay})(${JSON.stringify(kind)})`).catch((e) => errs.push(String(e)));
    await p.waitForTimeout(300);
    const name = `${kind}_${w}x${h}_q${q}`;
    await p.screenshot({ path: `${out}/${name}.jpg`, quality: 70 });
    result[name] = { ...(await p.evaluate(measure)), errs: errs.slice(0, 3) };
    await p.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result, null, 1));
