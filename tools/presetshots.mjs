// 戦術画面（プリセット）の画像と「見える字数」を、844×390・667×375 で取る（2026-12-10）。
//   node tools/presetshots.mjs 出力フォルダ 接頭辞      例: node tools/presetshots.mjs /tmp/shots before
// 画面は ui/tactics.js の TacticsScreen を単体で表示する（外側のナビは含まない）。ヘッドレス Chrome（playwright）が要る。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const [out = '/tmp/shots', prefix = 'shot'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const css = ['game', 'players', 'matches', 'extremeAura', 'training', 'recruiting', 'dashboard', 'coach', 'talk', 'trainingScene', 'successFeel', 'feel'].map(n => `<link rel="stylesheet" href="/ui/${n}.css">`).join('');
const harness = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><div id="app"></div><script type="module">
import {html,render,useState} from '/ui/vendor/preact-htm.js';
import {TacticsScreen} from '/ui/tactics.js';
import {newGame} from '/sim/state.js';
import {baseSetup,saveBaseSetup,deleteTacticPreset} from '/sim/friendly.js';
let state=newGame(20261115);
const setup=baseSetup(state);
state=saveBaseSetup(state,setup);
state=saveBaseSetup(state,{...setup,formation:'4-3-3',tactics:{line:1},preset:{add:true,name:'前から守る'}});
state=saveBaseSetup(state,{...setup,preset:{add:true,name:'低く守る'}});
function App(){const [s,setS]=useState(state);window.__state=()=>s;
  return html\`<\${TacticsScreen} state=\${s} busy=\${false} onSave=\${async x=>{try{setS(saveBaseSetup(s,x));return true;}catch(e){window.__err=e.message;return false;}}} onDelete=\${async id=>{try{setS(deleteTacticPreset(s,id));return true;}catch(e){window.__err=e.message;return false;}}}/>\`;}
render(html\`<\${App}/>\`,document.getElementById('app'));window.__ready=1;
</script></body></html>`;
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__h.html') { res.writeHead(200, { 'content-type': types['.html'] }); return res.end(harness); }
  const file = resolve(root, '.' + decodeURIComponent(u.pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(d => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' });
const count = () => { // 最初の表示（スクロールなし）に見える文字数（空白を除く）。aria-label・title は数えない
  const W = innerWidth, H = innerHeight; let n = 0;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t; (t = w.nextNode());) {
    const s = t.nodeValue.replace(/\s/g, ''); if (!s) continue;
    const e = t.parentElement; if (!e || e.closest('script,style')) continue;
    const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const r = document.createRange(); r.selectNodeContents(t);
    for (const b of r.getClientRects()) if (b.width > 0 && b.bottom > 0 && b.top < H && b.right > 0 && b.left < W) { n += s.length; break; }
  }
  return n;
};
const result = {};
try {
  for (const [w, h] of [[844, 390], [667, 375]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 }), errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
    await page.goto(`${base}/__h.html`); await page.waitForFunction(() => window.__ready, null, { timeout: 8000 }).catch(() => { console.error(errs.join(' | ')); process.exit(1); }); await page.waitForTimeout(300);
    await page.getByRole('button', { name: /プリセット/ }).first().click(); await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/${prefix}_${w}x${h}.png` });
    const overflow = await page.evaluate(() => { const bad = []; for (const e of document.querySelectorAll('.tactic-presets *')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 1 || r.left < -1)) bad.push(e.tagName + ':' + (e.textContent || '').slice(0, 12)); } return bad; });
    result[`${w}x${h}`] = { chars: await page.evaluate(count), docOverflowX: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), overflow, errs };
    if (w === 844) { // 操作の通し: 空き枠5へ保存 → 上書きの確認 → 削除の確認
      const cell = n => page.locator('.slot-cell').nth(n - 1), btn = t => page.locator('.slot-actions button', { hasText: t }), flow = [];
      await cell(5).click(); await btn('保存').click(); await page.waitForTimeout(150);
      flow.push(await page.locator('.tactic-presets [role=status]').innerText(), (await page.locator('.slot-cell[data-empty="0"]').count()) + '枠使用');
      await cell(5).click(); await btn('保存').click(); await page.waitForTimeout(100);
      flow.push(await page.locator('.slot-ask').innerText()); await page.screenshot({ path: `${out}/${prefix}_confirm-overwrite.png` });
      await btn('やめる').click(); await btn('削除').click(); await page.waitForTimeout(100);
      flow.push(await page.locator('.slot-ask').innerText()); await page.screenshot({ path: `${out}/${prefix}_confirm-delete.png` });
      await btn('はい').click(); await page.waitForTimeout(150);
      flow.push(await page.locator('.tactic-presets [role=status]').innerText(), (await page.locator('.slot-cell[data-empty="0"]').count()) + '枠使用');
      result.flow = flow;
    }
    await page.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result));
