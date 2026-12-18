// スタメン画面の選手札タップ検証（2026-12-18）。押下中の位置ずれ・タップ後のレイアウトずれ・選択を測る。node tools/pinTapCheck.mjs 出力フォルダ 接頭辞
// B123 戦術の6局面ポジショニングの再生を撮る・測る（2026-12-12）。b121shots.mjs の画面づくりを流用。
//   node tools/b123shots.mjs 出力フォルダ 接頭辞 [リポジトリの場所]      例: node tools/b123shots.mjs /tmp/b123 after
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const [out = '/tmp/rp', prefix = 'x', rootArg] = process.argv.slice(2);
const root = resolve(rootArg || fileURLToPath(new URL('../', import.meta.url)));
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const css = ['game', 'players', 'matches', 'extremeAura', 'training', 'recruiting', 'dashboard', 'coach', 'homeMint', 'talk', 'trainingScene', 'successFeel', 'feel', 'gameSkin'].map((n) => `<link rel="stylesheet" href="/ui/${n}.css">`).join('');
const page = (prep) => `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><div id="app"></div><div class="portrait"><strong>高校サッカー監督</strong><p>横向きにしてください</p></div><script type="module">
import {html,render,useState} from '/ui/vendor/preact-htm.js';
import {TacticsScreen,LineupEditor} from '/ui/tactics.js';
import {newSeasonState} from '/sim/session.js';
import {baseSetup,shapeNearest} from '/sim/friendly.js';
const state=newSeasonState(20261115);
const shape=[[0.03,0],[0.18,-0.3],[0.18,0.3],[0.34,-0.6],[0.34,0],[0.34,0.6],[0.48,-0.35],[0.48,0.35],[0.62,-0.6],[0.62,0.6],[0.77,0]];
const s0={...baseSetup(state),shape,formation:shapeNearest(shape).name,roles:undefined,zones:undefined};
function Prep(){const [s,setS]=useState(s0);return html\`<main class="coach-screen match-preparation soft-ui"><header class="screen-tabs"><div class="match-tabs soft-tabs"><button>相手</button><button aria-pressed="true">スタメン</button></div></header><div class="screen-body"><\${LineupEditor} state=\${state} setup=\${s} onChange=\${setS} busy=\${false} matchDay=\${true} compactPitch=\${${'new URLSearchParams(location.search).get("compact")==="1"'}}/></div></main>\`;}
function App(){return html\`<div class="shell"><header class="bar"><div class="bar-date"><strong>4月1日</strong></div></header><nav class="nav"><button>部</button><button class="active">戦術</button></nav>\${${prep}?html\`<\${Prep}/>\`:html\`<\${TacticsScreen} state=\${state} busy=\${false} draft=\${{setup:s0,loaded:null}}/>\`}</div>\`;}
render(html\`<\${App}/>\`,document.getElementById('app'));window.__ready=1;</script></body></html>`;
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__b123.html') { res.writeHead(200, { 'content-type': types['.html'] }); return res.end(page(true)); }
  const file = resolve(root, '.' + decodeURIComponent(u.pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());

const browser2=browser;
const res={};
for (const [w,h] of [[844,390],[390,844]]) for (const compact of [0,1]) {
  const p = await browser.newPage({ viewport:{width:w,height:h}, deviceScaleFactor:2 });
  await p.goto(`${base}/__b123.html?compact=${compact}`); await p.waitForFunction(()=>window.__ready,null,{timeout:15000}); await p.waitForTimeout(400);
  const pin = p.locator('.player-pin:not(.vacant)').nth(3);
  const rect = async()=>pin.evaluate(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y)]});
  await pin.scrollIntoViewIfNeeded(); await p.waitForTimeout(150); const r0=await rect(); const b=await pin.boundingBox(); const cx=b.x+b.width/2, cy=b.y+b.height/2;
  await p.mouse.move(cx,cy); await p.mouse.down(); await p.waitForTimeout(150);
  const r1=await rect(); await p.screenshot({path:`${out}/${prefix}_down_c${compact}_${w}x${h}.png`});
  await p.mouse.up(); await p.waitForTimeout(250);
  const r2=await rect(); await p.screenshot({path:`${out}/${prefix}_after_c${compact}_${w}x${h}.png`});
  res[`${w}x${h} compact=${compact}`]={before:r0,pressed:r1,afterTap:r2,selected:await pin.getAttribute('aria-pressed')};
  await p.close();
}
console.log(JSON.stringify(res,null,0).replace(/\},/g,'},\n')); await browser.close(); server.close();
