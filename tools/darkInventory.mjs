// 高校ホーム・選手一覧の部品棚卸しと突き合わせ（第2段 2026-12-20）。DOM から文言・操作部品・アイコンを機械的に取り出す。
//   node tools/darkInventory.mjs run <リポジトリ> <out.json> [撮影先]   … 取り出す（844×390 と 1280×800。乱数・時刻固定）
//   node tools/darkInventory.mjs diff <前.json> <後.json>               … 文言・操作部品・アイコンの落ち/増えを出す。落ちがあれば終了コード1
// 操作部品は 44px 以上・安全領域（L44 R44 T12 B21。844×390）の確認も出す（後.json の sp/ のみ）。
// 実機の安全領域はブラウザの試験では 0 になるので、環境変数 SAFE=1 で CSS の env(safe-area-inset-*) を 44/44/12/21 に置き換えて撮る。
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
    if (b[k].low?.length) console.log(`低コントラスト ${k} (${b[k].low.length}): ${b[k].low.slice(0, 14).join(' ; ')}`);
    if (b[k].small?.length) console.log(`11px 未満 ${k} (${b[k].small.length}): ${b[k].small.slice(0, 8).join(' ; ')}`);
    if (k.startsWith('sp/')) for (const c of b[k].ctl) {
      if (/^input\|/.test(c.k) && /checkbox|radio|^input\|on\|/.test(c.k + '|on|')) continue;
      if (c.h < 44 || c.w < 44) console.log(`小さい ${k} ${c.k} ${c.w}x${c.h}`);
      if (!c.s && c.x + c.w > 0 && c.x < 844 && c.y >= 0 && c.y < 390 && (c.x < 44 || c.x + c.w > 844 - 44 || c.y < 12)) console.log(`安全領域外 ${k} ${c.k} x${c.x} y${c.y} ${c.w}x${c.h}`); // 下端は一覧のスクロール内容を除くため、ここでは見ない（下余白は .shell の padding-bottom で確保）
    }
  }
  console.log(lost ? `落ち ${lost} 件` : '落ち 0'); process.exit(lost ? 1 : 0);
}
let pw; try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); }
const [,, , root, out, shotDir] = process.argv;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const R = resolve(root);
const server = createServer(async (q, s) => { const f = resolve(R, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); try { let b = await readFile(f); if (process.env.SAFE && f.endsWith('.css')) b = Buffer.from(b.toString('utf8').replace(/env\(safe-area-inset-(left|right|top|bottom)(?:\s*,\s*[^)]*)?\)/g, (_, d) => ({ left: '44px', right: '44px', top: '12px', bottom: '21px' })[d])); s.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }); s.end(b); } catch { s.writeHead(404); s.end(); } });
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
        const r = e.getBoundingClientRect(); return { s: e.closest('.bar-tabs') ? 1 : 0, k: `${e.tagName.toLowerCase()}|${(e.getAttribute('aria-label') || e.innerText || e.value || e.placeholder || '').trim().slice(0, 40)}|${e.disabled ? 'dis' : ''}|${e.getAttribute('aria-pressed') ?? ''}`, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) };
      });
      const icons = [...root.querySelectorAll('svg')].filter(vis).map(s => [...s.querySelectorAll('path,circle,rect,line,polyline')].map(x => (x.getAttribute('d') || x.getAttribute('points') || x.outerHTML).slice(0, 30)).join('')).sort();
      // 文字色と背景色のコントラスト比（背景は祖先の半透明を重ねて求める。4.5 未満を列挙。グラデ・画像の上は対象外）
      const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return [0, 0, 0, 0]; const a = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [a[0], a[1], a[2], a.length > 3 ? a[3] : 1]; };
      const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const bgOf = (el) => { const stack = []; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none') return null; const c = parse(cs.backgroundColor); if (c[3] > 0) stack.push(c); if (c[3] >= 1) break; } let base = [11, 15, 14]; for (const c of stack.reverse()) base = [0, 1, 2].map((i) => c[i] * c[3] + base[i] * (1 - c[3])); return base; };
      const low = [];
      for (const e of root.querySelectorAll('*')) {
        if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !vis(e)) continue;
        const cs = getComputedStyle(e), fg = parse(cs.color), bg = bgOf(e); if (!bg || fg[3] === 0) continue;
        const fgc = [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])), l1 = lum(fgc), l2 = lum(bg), cr = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
        if (cr < (big ? 3 : 4.5)) low.push(`${(e.className && e.className.baseVal === undefined ? '.' + String(e.className).trim().split(/\s+/).join('.') : e.tagName.toLowerCase())}|${e.textContent.trim().slice(0, 16)}|${cr.toFixed(1)} 文字${fgc.map(Math.round)} 背景${bg.map(Math.round)}`);
      }
      const small = [...root.querySelectorAll('*')].filter((e) => vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 11).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).trim().split(/\s+/).join('.')}|${e.textContent.trim().slice(0, 12)}|${getComputedStyle(e).fontSize}`);
      return { txt, ctl, icons, imgs: root.querySelectorAll('img,canvas').length, low: [...new Set(low)], small: [...new Set(small)] };
    });
  };
  try {
    await p.goto(`${base}/game.html`); await p.waitForTimeout(2500);
    await p.locator('button:visible', { hasText: /モード選択へ/ }).first().click({ timeout: 3000 }).then(() => p.waitForTimeout(800)).catch(() => {});
    await p.locator('button:visible', { hasText: 'はじめから' }).first().click(); await p.waitForTimeout(900);
    await p.locator('label:visible, .slot:visible', { hasText: 'スロット 1' }).first().click();
    await p.locator('button:visible', { hasText: 'このスロットで始める' }).click(); await p.waitForTimeout(4000); await p.locator('.intro-skip').click({ timeout: 2000 }).catch(() => {}); await close(); // B235: intro-skip は就任の演出を閉じる
    await dump('home');
    await p.locator('.bar-nav button:visible').nth(1).click(); await p.waitForTimeout(800); await close();
    for (const t of ['状態', '能力', 'スタッツ', '気持ち', '選手層', '背番号']) {
      await p.locator('.bar-tabs .bar-scroll button', { hasText: new RegExp('^\\s*' + t + '\\s*$') }).first().click({ timeout: 3000 }).catch(e => errs.push('tab ' + t)); await p.waitForTimeout(500); await close(); await dump('players_' + t);
    }
    await p.locator('.bar-tabs .bar-scroll button', { hasText: /^\s*状態\s*$/ }).first().click().catch(() => {}); await p.waitForTimeout(400);
    const row = p.locator('.squad-table button:not([aria-label$="並べ替え"]), .squad-table tbody tr, .squad-row').first();
    await row.click({ timeout: 3000 }).catch(e => errs.push('row ' + e.message.split('\n')[0])); await p.waitForTimeout(700); await close(); await dump('detail_0');
    const dts = (await p.locator('.detail-tabs .bar-scroll button').allInnerTexts()).map(t => t.trim()).filter(Boolean);
    for (const [i, t] of dts.entries()) { await p.locator('.detail-tabs .bar-scroll button').nth(i).click().catch(() => {}); await p.waitForTimeout(500); await close(); await dump('detail_' + (i + 1) + '_' + t); }
  } catch (e) { errs.push(e.message.split('\n')[0]); }
  result[vn + '/errors'] = errs; await ctx.close();
}
await browser.close(); server.close();
await writeFile(out, JSON.stringify(result, null, 1)); console.log('done', Object.keys(result).length);
