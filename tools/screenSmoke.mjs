// 画面の巡回試験（2026-12-18）: 高校モードを新規開始し、全ナビ・各画面のタブを開く。
// 例外（pageerror・console.error）か真っ白な画面が1つでもあれば終了コード1。
//   node tools/screenSmoke.mjs [リポジトリの場所]
// 背景: ui/operations.js の未定義変数で「部→運営」が真っ白になったのを、既存の試験が拾えなかった。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const root = resolve(process.argv[2] || fileURLToPath(new URL('../', import.meta.url)));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, serviceWorkers: 'block' });
const p = await ctx.newPage(), errors = [];
let where = '起動';
p.on('pageerror', (e) => errors.push(`${where}: ${e.message}`));
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${where}: console ${m.text().slice(0, 200)}`); });
const wait = (ms) => p.waitForTimeout(ms);
const closeDialogs = async () => { for (let i = 0; i < 6; i++) { const b = p.locator('dialog[open] button').filter({ hasText: /閉じる|OK|確認|続ける|あとで|後で|決定|読んだ|了解/ }).first(); if (!(await b.count())) break; await b.click().catch(() => {}); await wait(500); } };
const blank = () => p.evaluate(() => { const m = document.querySelector('.shell main, .shell section, main'); return !m || (m.innerText || '').trim().length < 5; });
let visited = 0;
try {
  await p.goto(`${base}/game.html`); await wait(2500);
  await p.locator('button:visible', { hasText: /モード選択へ/ }).first().click({ timeout: 3000 }).then(() => wait(800)).catch(() => {});
  await p.locator('button:visible', { hasText: 'はじめから' }).first().click(); await wait(900);
  await p.locator('label:visible, .slot:visible', { hasText: 'スロット 1' }).first().click();
  await p.locator('button:visible', { hasText: 'このスロットで始める' }).click(); await wait(4000); await p.locator('.intro-skip').click({ timeout: 2000 }).catch(() => {}); // B235 就任の演出を閉じる
  await closeDialogs();
  const navs = await p.locator('.bar-nav button:visible').allInnerTexts();
  for (const n of navs.map((t) => t.trim()).filter(Boolean)) {
    where = `ナビ「${n}」`;
    await p.locator('.bar-nav button:visible', { hasText: new RegExp(`^\\s*${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first().click(); await wait(800); await closeDialogs();
    visited++; if (await blank()) errors.push(`${where}: 画面が真っ白`);
    const tabs = (await p.locator('.bar-tabs button:visible, .match-tabs button:visible').allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    for (const t of [...new Set(tabs)]) {
      where = `ナビ「${n}」→「${t}」`;
      await p.locator('.bar-tabs button:visible, .match-tabs button:visible', { hasText: t }).first().click({ timeout: 3000 }).catch(() => {}); await wait(500); await closeDialogs();
      visited++; if (await blank()) errors.push(`${where}: 画面が真っ白`);
    }
  }
} catch (e) { errors.push(`${where}: 操作に失敗 ${String(e.message).split('\n')[0]}`); }
await browser.close(); server.close();
console.log(`巡回した画面: ${visited}`);
if (errors.length) { console.log('失敗:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('例外なし');
