// 配置と役割 B-4 の画像（自由な配置のスタメンで、サイドの選手の役割の札と「？」）を 844×390・667×375 で取る（2026-12-10）。
//   node tools/b4shots.mjs 出力フォルダ 接頭辞 [リポジトリの場所]      例: node tools/b4shots.mjs /tmp/shots after
// LineupEditor を単体で表示する。配置は 2-3-2-2-1（tools/shapeset.js と同じ）。リポジトリの場所を変えると、前の版（main の worktree）でも同じ画面を取れる。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const [out = '/tmp/shots', prefix = 'b4', rootArg] = process.argv.slice(2);
const root = resolve(rootArg || fileURLToPath(new URL('../', import.meta.url)));
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const css = ['game', 'players', 'matches', 'extremeAura', 'training', 'recruiting', 'dashboard', 'coach', 'talk', 'trainingScene', 'successFeel', 'feel'].map((n) => `<link rel="stylesheet" href="/ui/${n}.css">`).join('');
const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><div id="app"></div><script type="module">
import {html,render,useState} from '/ui/vendor/preact-htm.js';
import {LineupEditor} from '/ui/tactics.js';
import {newSeasonState} from '/sim/session.js';
import {baseSetup,shapeNearest} from '/sim/friendly.js';
const state=newSeasonState(20261115);
const shape=[[0.03,0],[0.18,-0.3],[0.18,0.3],[0.34,-0.6],[0.34,0],[0.34,0.6],[0.48,-0.35],[0.48,0.35],[0.62,-0.6],[0.62,0.6],[0.77,0]];
const s0={...baseSetup(state),shape,formation:shapeNearest(shape).name,roles:undefined,zones:undefined};
function App(){const [s,setS]=useState(s0);return html\`<\${LineupEditor} state=\${state} setup=\${s} onChange=\${setS} busy=\${false}/>\`;}
render(html\`<\${App}/>\`,document.getElementById('app'));window.__ready=1;</script></body></html>`;
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__b4.html') { res.writeHead(200, { 'content-type': types['.html'] }); return res.end(html); }
  const file = resolve(root, '.' + decodeURIComponent(u.pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
const result = {};
try {
  for (const [w, h] of [[844, 390], [667, 375]]) {
    const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 }), errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await p.goto(base + '/__b4.html'); await p.waitForFunction(() => window.__ready, null, { timeout: 15000 }); await p.waitForTimeout(400);
    await p.screenshot({ path: `${out}/${prefix}_pitch_${w}x${h}.png` });
    await p.locator('.player-pin').nth(3).click(); await p.waitForTimeout(300); // 3番＝左の大外（サイド）
    await p.locator('.roster-picker').scrollIntoViewIfNeeded().catch(() => {});
    const sel = p.locator('select[aria-label="役割"]');
    result[`${w}x${h}`] = { roleSelect: await sel.count(), options: await sel.locator('option').allTextContents().catch(() => []) };
    await p.screenshot({ path: `${out}/${prefix}_picker_${w}x${h}.png` });
    if (await sel.count()) {
      await sel.selectOption('WG'); await p.waitForTimeout(200);
      await p.locator('.role-q summary').click(); await p.waitForTimeout(200);
      result[`${w}x${h}`].help = await p.locator('.role-q-body').innerText();
      result[`${w}x${h}`].pinRole = await p.locator('.player-pin').nth(3).locator('.pin-role').innerText().catch(() => null);
      await p.screenshot({ path: `${out}/${prefix}_help_${w}x${h}.png` });
    }
    result[`${w}x${h}`].errors = errs;
    await p.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result, null, 1));
