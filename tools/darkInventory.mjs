// 高校ホーム・選手一覧の部品棚卸しと突き合わせ（第2段 2026-12-20）。DOM から文言・操作部品・アイコンを機械的に取り出す。
//   node tools/darkInventory.mjs run <リポジトリ> <out.json> [撮影先]   … 取り出す（844×390 と 1280×800。乱数・時刻固定）
//   node tools/darkInventory.mjs diff <前.json> <後.json>               … 文言・操作部品・アイコンの落ち/増えを出す。落ちがあれば終了コード1
// 操作部品は 44px 以上・安全領域（L44 R44 T12 B21。844×390）の確認も出す（後.json の sp/ のみ）。
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
const mode = process.argv[2];
if (mode === 'diff') {
  const [a, b] = [JSON.parse(await readFile(process.argv[3], 'utf8')), JSON.parse(await readFile(process.argv[4], 'utf8'))];
  const cnt = (arr) => arr.reduce((m, x) => (m.set(x, (m.get(x) || 0) + 1), m), new Map());
  let lost = 0;
  for (const k of Object.keys(a).filter((k) => !k.endsWith('errors'))) {
    if (!b[k]) { console.log(`落ち 画面ごと ${k}`); lost++; continue; }
    for (const [name, pick] of [['文言', (v) => v.txt], ['操作部品', (v) => v.ctl.map((c) => c.k)], ['アイコン', (v) => v.icons]]) {
      const ca = cnt(pick(a[k])), cb = cnt(pick(b[k]));
      const miss = [...ca].filter(([x, n]) => (cb.get(x) || 0) < n).map(([x]) => x), add = [...cb].filter(([x, n]) => (ca.get(x) || 0) < n).map(([x]) => x);
      if (miss.length) { lost += miss.length; console.log(`落ち ${k} ${name}: ${miss.join(' / ').slice(0, 600)}`); }
      if (add.length) console.log(`増え ${k} ${name}: ${add.join(' / ').slice(0, 300)}`);
    }
    if (k.startsWith('sp/')) for (const c of b[k].ctl) {
      if (c.h < 44 && c.w < 44) console.log(`小さい ${k} ${c.k} ${c.w}x${c.h}`);
      if (c.x < 44 || c.x + c.w > 844 - 44 || c.y < 12 || c.y + c.h > 390 - 21) { if (c.x + c.w > 0 && c.x < 844) console.log(`安全領域外 ${k} ${c.k} x${c.x} y${c.y} ${c.w}x${c.h}`); }
    }
  }
  console.log(lost ? `落ち ${lost} 件` : '落ち 0'); process.exit(lost ? 1 : 0);
}
let pw; try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); }
const [,, , root, out, shotDir] = process.argv;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const R = resolve(root);
const server = createServer(async (q, s) => { const f = resolve(R, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); try { const b = await readFile(f); s.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }); s.end(b); } catch { s.writeHead(404); s.end(); } });
await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
const result = {};
for (const [vn, vp] of [['sp', { width: 844, height: 390 }], ['pc', { width: 1280, height: 800 }]]) {
  const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { let s = 12345; Math.random = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; const T = 1798000000000; let c = 777; crypto.getRandomValues = a => { for (let i = 0; i < a.length; i++) { c = (c * 1103515245 + 12345) % 2147483648; a[i] = c & 255; } return a; }; crypto.randomUUID = () => 'u-' + (c++); Date.now = () => T; performance.now = () => 1000; });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  const close = async () => { for (let i = 0; i < 6; i++) { const b = p.locator('dialog[open] button').filter({ hasText: /閉じる|OK|確認|続ける|あとで|後で|決定|読んだ|了解/ }).first(); if (!(await b.count())) break; await b.click().catch(() => {}); await p.waitForTimeout(300); } };
  const dump = async name => {
    await p.waitForTimeout(600);
    await p.addStyleTag({ content: '*{animation:none!important;transition:none!important;caret-color:transparent!important}' });
    if (shotDir) await p.screenshot({ path: `${shotDir}/${vn}_${name}.png` });
    result[`${vn}/${name}`] = await p.evaluate(() => {
      const root = document.querySelector('.shell'); const vis = e => e.getClientRects().length > 0;
      const txt = [...new Set(root.innerText.split('\n').map(t => t.trim()).filter(Boolean))].sort();
      const ctl = [...root.querySelectorAll('button,summary,select,input,textarea,a[href],[role=button],[role=tab]')].filter(vis).map(e => {
        const r = e.getBoundingClientRect(); return { k: `${e.tagName.toLowerCase()}|${(e.getAttribute('aria-label') || e.innerText || e.value || e.placeholder || '').trim().slice(0, 40)}|${e.disabled ? 'dis' : ''}|${e.getAttribute('aria-pressed') ?? ''}`, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) };
      });
      const icons = [...root.querySelectorAll('svg')].filter(vis).map(s => [...s.querySelectorAll('path,circle,rect,line,polyline')].map(x => (x.getAttribute('d') || x.getAttribute('points') || x.outerHTML).slice(0, 30)).join('')).sort();
      return { txt, ctl, icons, imgs: root.querySelectorAll('img,canvas').length };
    });
  };
  try {
    await p.goto(`${base}/game.html`); await p.waitForTimeout(2500);
    await p.locator('button:visible', { hasText: /はじめる/ }).first().click({ timeout: 3000 }).then(() => p.waitForTimeout(800)).catch(() => {});
    await p.locator('button:visible', { hasText: 'はじめから' }).first().click(); await p.waitForTimeout(900);
    await p.locator('label:visible, .slot:visible', { hasText: 'スロット 1' }).first().click();
    await p.locator('button:visible', { hasText: 'このスロットで始める' }).click(); await p.waitForTimeout(4000); await close();
    await dump('home');
    await p.locator('.nav button:visible').nth(1).click(); await p.waitForTimeout(800); await close();
    for (const t of ['状態', '能力', 'スタッツ', '気持ち', '選手層', '背番号']) {
      await p.locator('.screen-tabs .match-tabs button', { hasText: new RegExp('^\\s*' + t + '\\s*$') }).first().click({ timeout: 3000 }).catch(e => errs.push('tab ' + t)); await p.waitForTimeout(500); await close(); await dump('players_' + t);
    }
    await p.locator('.screen-tabs .match-tabs button', { hasText: /^\s*状態\s*$/ }).first().click().catch(() => {}); await p.waitForTimeout(400);
    const row = p.locator('.squad-table button:not([aria-label$="並べ替え"]), .squad-table tbody tr, .squad-row').first();
    await row.click({ timeout: 3000 }).catch(e => errs.push('row ' + e.message.split('\n')[0])); await p.waitForTimeout(700); await close(); await dump('detail_0');
    const dts = (await p.locator('.detail-tabs button').allInnerTexts()).map(t => t.trim()).filter(Boolean);
    for (const [i, t] of dts.entries()) { await p.locator('.detail-tabs button').nth(i).click().catch(() => {}); await p.waitForTimeout(500); await close(); await dump('detail_' + (i + 1) + '_' + t); }
  } catch (e) { errs.push(e.message.split('\n')[0]); }
  result[vn + '/errors'] = errs; await ctx.close();
}
await browser.close(); server.close();
await writeFile(out, JSON.stringify(result, null, 1)); console.log('done', Object.keys(result).length);
