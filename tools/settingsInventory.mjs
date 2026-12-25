// 設定画面（⚙。タイトルとゲーム中）の現行の文言・操作部品・アイコンの書き出しと前後の突き合わせ。
// node tools/settingsInventory.mjs run <repo> <out.json> [shotDir]   /   node tools/settingsInventory.mjs diff <before.json> <after.json>
// 乱数・時刻を固定。env THEME=pop|dark|custom と THEME_CUSTOM（JSON）で見た目の設定を入れて撮る。
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
const [,, mode, a, b, c] = process.argv;
if (mode === 'diff') {
  const A = JSON.parse(await readFile(a, 'utf8')), B = JSON.parse(await readFile(b, 'utf8')); let drops = 0;
  for (const k of Object.keys(A)) for (const f of ['lines', 'controls', 'icons']) {
    const sb = new Set(B[k]?.[f] || []);
    const lost = A[k][f].filter(x => !sb.has(x)), added = (B[k]?.[f] || []).filter(x => !new Set(A[k][f]).has(x));
    for (const x of lost) { console.log(`落ち ${k} ${f}: ${x}`); drops++; }
    for (const x of added) console.log(`増え ${k} ${f}: ${x}`);
  }
  console.log(drops ? `落ち ${drops} 件` : '落ち 0'); process.exit(drops ? 1 : 0);
}
const pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs');
const root = a, out = b, shots = c; if (shots) await mkdir(shots, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const R = resolve(root);
const server = createServer(async (q, s) => { const f = resolve(R, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); try { const d = await readFile(f); s.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }); s.end(d); } catch { s.writeHead(404); s.end(); } });
await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
const res = {};
for (const [vn, vp] of [['sp', { width: 844, height: 390 }], ['pc', { width: 1280, height: 800 }]]) {
  const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { let s = 12345; Math.random = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; const T = 1798000000000; let c = 777; crypto.getRandomValues = a => { for (let i = 0; i < a.length; i++) a[i] = (c = (c * 1103515245 + 12345) >>> 0) & 255; return a; }; crypto.randomUUID = () => '00000000-0000-4000-8000-' + String(c++).padStart(12, '0'); Date.now = () => T; performance.now = () => 1000; });
  if (process.env.THEME) await ctx.addInitScript(([t, cu]) => { try { localStorage.setItem('hsf:ui:theme', JSON.stringify(t)); if (cu) localStorage.setItem('hsf:ui:themeCustom', cu); } catch {} }, [process.env.THEME, process.env.THEME_CUSTOM || '']);
  const p = await ctx.newPage();
  const dump = async key => {
    await p.addStyleTag({ content: '*{animation:none!important;transition:none!important;caret-color:transparent!important}' }); await p.waitForTimeout(400);
    const d = await p.evaluate(() => {
      const dlg = document.querySelector('dialog.coach-settings[open]'); if (!dlg) return null;
      const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const lines = []; const tw = document.createTreeWalker(dlg, NodeFilter.SHOW_TEXT); for (let n; (n = tw.nextNode());) { const t = n.nodeValue.trim(); if (t && vis(n.parentElement)) lines.push(t); }
      const controls = [...dlg.querySelectorAll('button,input,select,summary,a,textarea')].filter(vis).map(e => { const r = e.getBoundingClientRect(); return [e.tagName.toLowerCase(), e.type || '', (e.innerText || e.value || e.getAttribute('aria-label') || '').trim().slice(0, 40), e.disabled ? 'dis' : '', e.checked === true ? 'on' : '', Math.round(r.width) + 'x' + Math.round(r.height)].join('|'); });
      const icons = [...dlg.querySelectorAll('svg,.line-icon')].filter(vis).map(e => (e.getAttribute('data-name') || e.getAttribute('class') || e.tagName).toString().slice(0, 40));
      return { lines, controls, icons };
    });
    if (d) { // 大きさは前後で変わりうるので突き合わせからは外す（大きさ抜きの形も持つ）
      res[vn + '_' + key] = { lines: d.lines, controls: d.controls.map(x => x.replace(/\|\d+x\d+$/, '')), icons: d.icons, sizes: d.controls };
      if (shots) await p.evaluate(() => document.querySelector('dialog.coach-settings[open] .appearance-settings')?.scrollIntoView({block: 'start'})); if (shots) await p.screenshot({ path: `${shots}/${vn}_${key}.png` });
    }
  };
  try {
    await p.goto(`${base}/game.html`); await p.waitForTimeout(2500);
    await p.locator('button.title-settings:visible').first().click(); await p.waitForTimeout(500); await dump('title');
    await p.locator('dialog.coach-settings[open] button', { hasText: '閉じる' }).first().click(); await p.waitForTimeout(300);
    await p.locator('button:visible', { hasText: /モード選択へ/ }).first().click({ timeout: 3000 }).then(() => p.waitForTimeout(800)).catch(() => {});
    await p.locator('button:visible', { hasText: 'はじめから' }).first().click(); await p.waitForTimeout(900);
    await p.locator('label:visible, .slot:visible', { hasText: 'スロット 1' }).first().click();
    await p.locator('button:visible', { hasText: 'このスロットで始める' }).click(); await p.waitForTimeout(4000); await p.locator('.intro-skip').click({ timeout: 2000 }).catch(() => {}); // B235 就任の演出を閉じる
    for (let i = 0; i < 6; i++) { const x = p.locator('dialog[open] button').filter({ hasText: /閉じる|OK|確認|続ける|あとで|後で|決定|読んだ|了解/ }).first(); if (!(await x.count())) break; await x.click().catch(() => {}); await p.waitForTimeout(300); }
    await p.locator('button.settings-button:visible').first().click(); await p.waitForTimeout(600); await dump('game');
  } catch (e) { console.error(vn, e.message.split('\n')[0]); }
  await ctx.close();
}
await writeFile(out, JSON.stringify(res, null, 1)); await browser.close(); server.close(); console.log('done', Object.keys(res).join(','));
