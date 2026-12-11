// B96 退場・負傷・交代のカットインの画像と「見える字数」を、844×390・667×375 で取る（2026-12-10）。
//   node tools/b96shots.mjs 出力フォルダ 接頭辞      例: node tools/b96shots.mjs /tmp/shots b96
// カットイン（ui/matchView.js の CutIn）を単体で、試合画面の代わりの緑の背景の上に出す。アニメの途中（0.4秒の時点で止める＝いちばん見えている時）を撮る。
// 3D の「⏪ 退場の場面」ボタンは WebGL が要るので撮らない（実機で確認）。ヘッドレス Chrome（playwright）が要る。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const [out = '/tmp/shots', prefix = 'b96'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const css = ['game', 'matches'].map((n) => `<link rel="stylesheet" href="/ui/${n}.css">`).join('');
const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}<style>body{margin:0;background:#1f5a33}.cut-in{animation-delay:-.4s!important;animation-play-state:paused!important}</style></head><body><div id="app"></div><script type="module">
import {html,render} from '/ui/vendor/preact-htm.js';
import {CutIn} from '/ui/matchView.js';
import {incidentCuts} from '/ui/cutIn.js';
import {EV} from '/engine/consts.js';
const q=new URLSearchParams(location.search),k=q.get('k');
const team=n=>({players:Array.from({length:11},(_,i)=>({id:'p'+n+'-'+i,name:['山田','佐々木','長谷川','渡辺','中村','小林','加藤','吉田','山口','松本','井上'][i]+' '+['太郎','翔','健一郎','大和','陸','蓮'][i%6],no:i+1})),bench:[{id:'b0',name:'控え 一郎',no:12},{id:'b1',name:'長谷部 健太郎',no:17}]});
const input={teams:[team(0),team(1)]};
const evs=[[120,EV.CARD,0,6,2],[160,EV.INJURY,0,2,3,1,-1],[180,EV.SUB,0,2,1,1]];
const cut=incidentCuts(input,evs,0,{}).find(c=>c.kind===k);
render(html\`<\${CutIn} cut=\${cut}/>\`,document.getElementById('app'));window.__ready=1;
</script></body></html>`;
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__cut.html') { res.writeHead(200, { 'content-type': types['.html'] }); return res.end(html); }
  const file = resolve(root, '.' + decodeURIComponent(u.pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
const count = () => { // 最初の表示（スクロールなし）に見える文字数（空白を除く）。aria-label・title・閉じた details の中は数えない
  const W = innerWidth, H = innerHeight; let n = 0;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t; (t = w.nextNode());) {
    const s = t.nodeValue.replace(/\s/g, ''); if (!s) continue;
    const e = t.parentElement; if (!e || e.closest('script,style')) continue;
    const d = e.closest('details:not([open])'); if (d && !e.closest('summary')?.parentElement?.isSameNode(d)) continue; // 閉じた details の中身（summary 以外）は見えない
    const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const r = document.createRange(); r.selectNodeContents(t);
    for (const b of r.getClientRects()) if (b.width > 0 && b.bottom > 0 && b.top < H && b.right > 0 && b.left < W) { n += s.length; break; }
  }
  return n;
};
const check = () => { // はみ出し（横）と、文字の重なり（兄弟の行ボックスが重なる）を拾う
  const bad = [];
  for (const e of document.querySelectorAll('#app *')) { const r = e.getBoundingClientRect(); if (e.closest('details:not([open])') && !e.closest('summary')) continue; if (r.width && (r.right > innerWidth + 1 || r.left < -1)) bad.push('はみ出し:' + e.tagName + ':' + (e.textContent || '').trim().slice(0, 12)); }
  for (const e of document.querySelectorAll('#app button, #app summary, #app strong, #app b')) { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') bad.push('切れ:' + (e.textContent || '').trim().slice(0, 12)); }
  return bad.slice(0, 12);
};
const result = {};
try {
  for (const k of ['red', 'injury']) for (const [w, h] of [[844, 390], [667, 375]]) { // 交代は B120 の tools/b120shots.mjs
    const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 }), errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await p.goto(`${base}/__cut.html?k=${k}`); await p.waitForFunction(() => window.__ready, null, { timeout: 15000 }).catch(() => errs.push('ready なし')); await p.waitForTimeout(1000);
    await p.screenshot({ path: `${out}/${prefix}_${k}_${w}x${h}.png` });
    const box = await p.evaluate(() => { const e = document.querySelector('.cut-in'); if (!e) return null; const r = e.getBoundingClientRect(); const kids = [...e.children].map((c) => c.getBoundingClientRect()); let over = false; for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) { const a = kids[i], b = kids[j]; if (a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1) over = true; } return { h: Math.round(r.height), overlap: over, wrap: [...e.querySelectorAll('strong,span')].map((s) => s.getClientRects().length) }; });
    result[`${k} ${w}x${h}`] = { chars: await p.evaluate(count), box, bad: await p.evaluate(check), errs };
    await p.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result, null, 1));
