// B123 戦術の6局面ポジショニングの再生を撮る・測る（2026-12-12）。b121shots.mjs の画面づくりを流用。
//   node tools/b123shots.mjs 出力フォルダ 接頭辞 [リポジトリの場所]      例: node tools/b123shots.mjs /tmp/b123 after
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const [out = '/tmp/b123', prefix = 'b123', rootArg] = process.argv.slice(2);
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
  if (u.pathname === '/__b123.html') { res.writeHead(200, { 'content-type': types['.html'] }); return res.end(page(u.searchParams.get('prep') === '1')); }
  const file = resolve(root, '.' + decodeURIComponent(u.pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
// 再生中の1フレームごとの姿勢を測る（全選手の svg 上の位置 = 基準位置 + transform）。カクつき = 1フレームの移動量の最大
const sample = () => new Promise((resolve) => {
  const pins = [...document.querySelectorAll('.coverage-pitch [data-pin]')], svg = document.querySelector('.coverage-pitch');
  const pos = () => pins.map((g) => { const c = g.querySelector('circle'), m = (g.getAttribute('transform') || '').match(/translate\(([-\d.]+) ([-\d.]+)\)/); return [+c.getAttribute('cx') + (m ? +m[1] : 0), +c.getAttribute('cy') + (m ? +m[2] : 0)]; });
  const names = [], t0 = performance.now(); let prev = pos(), pt = t0, maxStep = 0, maxDt = 0, n = 0, jump = 0, firstPos = prev, lastName = '';
  const step = (now) => {
    const cur = pos(); let d = 0; cur.forEach((c, i) => { d = Math.max(d, Math.hypot(c[0] - prev[i][0], c[1] - prev[i][1])); });
    maxStep = Math.max(maxStep, d); maxDt = Math.max(maxDt, now - pt); n++; prev = cur; pt = now;
    const nm = document.querySelector('.zone-anim b')?.textContent; if (nm !== lastName) { names.push(nm); lastName = nm; }
    if (now - t0 < 16000) requestAnimationFrame(step); else resolve({ frames: n, maxStepPerFrame: +maxStep.toFixed(2), maxFrameMs: Math.round(maxDt), names, loopBack: names.length > 6 && names[0] === names[6], endAnimT: svg.dataset.animT });
  };
  requestAnimationFrame(step);
});
const result = {};
try {
  for (const [w, h] of [[844, 390], [667, 375], [390, 844]]) {
    const prep = false;
    const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1 }), errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await p.goto(`${base}/__b123.html?prep=0`); await p.waitForFunction(() => window.__ready, null, { timeout: 15000 }); await p.waitForTimeout(400);
    const shot = async (scene) => { await p.screenshot({ path: `${out}/${prefix}_${scene}_${w}x${h}.jpg`, quality: 70 }); };
    if (h > w) { await shot('portrait'); result[`errors_${w}x${h}`] = errs; await p.close(); continue; }
    await p.locator('.lineup-toolbar button', { hasText: '配置' }).first().click(); await p.waitForTimeout(250);
    await p.locator('.shape-steps button[aria-label="3 局面"]').click(); await p.waitForTimeout(250);
    await shot('idle');
    const before = await p.evaluate(() => document.querySelector('.coverage-pitch').outerHTML.length);
    await p.locator('.zone-anim button[aria-label="再生"]').click();
    const sampling = p.evaluate(sample);
    // 撮影（再生中の数フレーム）。時刻は data-anim-t（秒）
    for (const [k, ms] of [['a', 600], ['b', 1700], ['c', 800], ['d', 2600], ['e', 2200]]) { await p.waitForTimeout(ms); await shot(`play_${k}`); }
    result[`sample_${w}x${h}`] = await sampling;
    // 再生中に編集（担当範囲を編集 → 升をタップ → 別の選手を選ぶ）。壊れず動き続けるか
    await p.locator('.zone-toolbar button', { hasText: '担当範囲を編集' }).click();
    const cellsBefore = await p.evaluate(() => [...document.querySelectorAll('.selected-zone-cell')].length);
    await p.locator('.coverage-pitch rect[role=button]').nth(12).click({ force: true, timeout: 3000 }); await p.waitForTimeout(300);
    await shot('play_edit');
    result[`edit_${w}x${h}`] = { cellsBefore, cellsAfter: await p.evaluate(() => [...document.querySelectorAll('.selected-zone-cell')].length), animT: await p.evaluate(() => document.querySelector('.coverage-pitch').dataset.animT) };
    // 一時停止 → 位置が止まる → 再開 → 停止で元の局面に戻る
    await p.locator('.zone-anim button[aria-label="一時停止"]').click(); await p.waitForTimeout(150);
    const t1 = await p.evaluate(() => document.querySelector('.coverage-pitch').dataset.animT); await p.waitForTimeout(700);
    const t2 = await p.evaluate(() => document.querySelector('.coverage-pitch').dataset.animT); await shot('paused');
    result[`pause_${w}x${h}`] = { stopsClock: t1 === t2 };
    await p.locator('.zone-anim button[aria-label="再生"]').click(); await p.waitForTimeout(600);
    await p.locator('.zone-anim button[aria-label="停止"]').click(); await p.waitForTimeout(200);
    result[`stopped_${w}x${h}`] = await p.evaluate(() => ({ transforms: document.querySelectorAll('.coverage-pitch [data-pin][transform]').length, mode: document.querySelector('select[aria-label="ポジショニングの攻守"]').value, phase: document.querySelector('select[aria-label="ポジショニングの局面"]').value, disabled: document.querySelector('select[aria-label="ポジショニングの局面"]').disabled }));
    await shot('stopped');
    // はみ出し: 再生バーが画面内か・ボタンの大きさ
    result[`layout_${w}x${h}`] = await p.evaluate(() => { const r = document.querySelector('.zone-anim')?.getBoundingClientRect(); const bs = [...document.querySelectorAll('.zone-anim button')].map((b) => { const q = b.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; }); const pr = document.querySelector('.coverage-pitch').getBoundingClientRect(); return { bar: r && [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], buttons: bs, pitch: [Math.round(pr.width), Math.round(pr.height)], vp: [innerWidth, innerHeight] }; });
    result[`errors_${w}x${h}`] = errs;
    await p.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result, null, 1));
