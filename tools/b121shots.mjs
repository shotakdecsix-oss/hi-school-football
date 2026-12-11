// B121 戦術「局面」（配置の編集の3段目）の右側の列が重ならないかを撮る（2026-12-12）。
//   node tools/b121shots.mjs 出力フォルダ 接頭辞 [リポジトリの場所]      例: node tools/b121shots.mjs /tmp/b121 after
// 横 844×390・667×375 は戦術画面（TacticsScreen）、縦 390×844・375×667 は試合前のスタメン（match-preparation。戦術画面は縦だと「横向きに」の案内になる）。
// 場面: 局面（攻撃・敵陣・仕上げ）で 見るだけ（view）／担当範囲を編集＋選手 9 番を選択（pick9）・列の下まで送る（pick9end）・「？」（help）、比較用に 配置（step1）・役割（step2）の段と、横では戦術のポジショニングのタブ（postab）。
// 右の列（.zone-toolbar・.zone-legend・.zone-footer とその中のボタン）どうしの重なり・列からのはみ出し・40px 未満のボタンを出す。
// リポジトリの場所を変えると、前の版（main の worktree）でも同じ画面を取れる。ヘッドレス Chrome（playwright）が要る。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const [out = '/tmp/b121', prefix = 'b121', rootArg] = process.argv.slice(2);
const root = resolve(rootArg || fileURLToPath(new URL('../', import.meta.url)));
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const css = ['game', 'players', 'matches', 'extremeAura', 'training', 'recruiting', 'dashboard', 'coach', 'talk', 'trainingScene', 'successFeel', 'feel'].map((n) => `<link rel="stylesheet" href="/ui/${n}.css">`).join('');
const page = (prep) => `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><div id="app"></div><div class="portrait"><strong>高校サッカー監督</strong><p>横向きにしてください</p></div><script type="module">
import {html,render,useState} from '/ui/vendor/preact-htm.js';
import {TacticsScreen,LineupEditor} from '/ui/tactics.js';
import {newSeasonState} from '/sim/session.js';
import {baseSetup,shapeNearest} from '/sim/friendly.js';
const state=newSeasonState(20261115);
const shape=[[0.03,0],[0.18,-0.3],[0.18,0.3],[0.34,-0.6],[0.34,0],[0.34,0.6],[0.48,-0.35],[0.48,0.35],[0.62,-0.6],[0.62,0.6],[0.77,0]];
const s0={...baseSetup(state),shape,formation:shapeNearest(shape).name,roles:undefined,zones:undefined};
function Prep(){const [s,setS]=useState(s0);return html\`<main class="coach-screen match-preparation soft-ui"><header class="screen-tabs"><div class="match-tabs soft-tabs"><button>相手</button><button aria-pressed="true">スタメン</button></div></header><div class="screen-body"><\${LineupEditor} state=\${state} setup=\${s} onChange=\${setS} busy=\${false} matchDay=\${true}/></div></main>\`;}
function App(){return html\`<div class="shell"><header class="bar"><div class="bar-date"><strong>4月1日</strong></div></header><nav class="nav"><button>部</button><button class="active">戦術</button></nav>\${${prep}?html\`<\${Prep}/>\`:html\`<\${TacticsScreen} state=\${state} busy=\${false} draft=\${{setup:s0,loaded:null}}/>\`}</div>\`;}
render(html\`<\${App}/>\`,document.getElementById('app'));window.__ready=1;</script></body></html>`;
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__b121.html') { res.writeHead(200, { 'content-type': types['.html'] }); return res.end(page(u.searchParams.get('prep') === '1')); }
  const file = resolve(root, '.' + decodeURIComponent(u.pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
const measure = () => { // 右の列の部品どうしの重なり・列からのはみ出し・小さいボタン
  const ws = document.querySelector('.zone-workspace'); if (!ws) return null;
  const wr = ws.getBoundingClientRect(), bad = [];
  const parts = [...ws.querySelectorAll('.zone-toolbar > *, .zone-legend, .zone-footer > *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height; });
  const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.className).trim().replace(/\s+/g, ' ').slice(0, 14);
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    if (parts[i].contains(parts[j]) || parts[j].contains(parts[i])) continue;
    const a = parts[i].getBoundingClientRect(), b = parts[j].getBoundingClientRect();
    if (a.bottom > b.top + 1 && b.bottom > a.top + 1 && a.right > b.left + 1 && b.right > a.left + 1) bad.push(`重なり:${name(parts[i])}/${name(parts[j])}`);
  }
  const col = ws.querySelector('.zone-side') || ws;
  const cr = col.getBoundingClientRect();
  for (const e of parts) { const r = e.getBoundingClientRect(); if (r.right > cr.right + 1 || r.left < cr.left - 1) bad.push('横はみ出し:' + name(e)); }
  const small = [...ws.querySelectorAll('.zone-toolbar button, .zone-toolbar select, .zone-footer button, .zone-q summary')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 36; }).map(name);
  const rows = parts.map((e) => { const r = e.getBoundingClientRect(); return `${name(e)}@${Math.round(r.top)}+${Math.round(r.height)}`; });
  return { ws: [Math.round(wr.width), Math.round(wr.height)], rows, bad: bad.slice(0, 8), small: small.slice(0, 6), scrolls: col !== ws ? col.scrollHeight > col.clientHeight + 1 : null };
};
const result = {};
try {
  for (const [w, h] of [[844, 390], [667, 375], [390, 844], [375, 667]]) {
    const prep = h > w;
    const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1 }), errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await p.goto(`${base}/__b121.html?prep=${prep ? 1 : 0}`); await p.waitForFunction(() => window.__ready, null, { timeout: 15000 }); await p.waitForTimeout(400);
    const shot = async (scene) => { await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${prefix}_${scene}_${w}x${h}.jpg`, quality: 70 }); result[`${scene}_${w}x${h}`] = await p.evaluate(measure); };
    if (!prep) { // 比較用: 戦術のポジショニングのタブ（同じ ZoneEditor。配置でない表）
      await p.locator('.screen-tabs button', { hasText: 'ポジショニング' }).click(); await shot('postab');
      await p.locator('.screen-tabs button', { hasText: 'スタメン' }).click(); await p.waitForTimeout(250);
    }
    await p.locator('.lineup-toolbar button', { hasText: '配置' }).first().click(); await p.waitForTimeout(250);
    await shot('step1');
    await p.locator('.shape-steps button[aria-label="2 役割"]').click(); await shot('step2');
    await p.locator('.shape-steps button[aria-label="3 局面"]').click();
    await p.locator('select[aria-label="ポジショニングの局面"]').selectOption('2');
    await shot('view');
    await p.locator('.zone-toolbar button', { hasText: '担当範囲を編集' }).click();
    const sel = p.locator('select[aria-label="ポジショニングの選手"]');
    const v = await sel.evaluate((s) => [...s.options].find((o) => /^9 /.test(o.textContent))?.value ?? '7');
    await sel.selectOption(v);
    await shot('pick9');
    // 列の下まで送った状態（凡例・下の欄のボタン）と「？」の説明
    await p.evaluate(() => { const c = document.querySelector('.zone-side') || document.querySelector('.screen-body'); c.scrollTop = 1e4; });
    await shot('pick9end');
    const q = p.locator('.zone-q summary');
    if (await q.count()) { await q.click(); await shot('help'); result[`help_${w}x${h}`].helpBox = await p.locator('.zone-q-body').evaluate((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom), innerWidth, innerHeight]; }); }
    result[`errors_${w}x${h}`] = errs;
    await p.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result, null, 1));
