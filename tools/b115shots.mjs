// B115 の画面（高校ホーム＋割り込み）の画像と「見える字数」を、844×390・667×375 で取る（2026-12-10）。
//   node tools/b115shots.mjs 出力フォルダ 接頭辞 [before]   例: node tools/b115shots.mjs /tmp/shots after
// 状態は newSeasonState に、今日の誕生日と会話（1年の馴染み＝大事でない話）を足したもの。
// before を付けると、旧来の出し方（誕生日のポップアップがホームに重なる）を再現する。important はポジション争い（ポップアップのまま）。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const [out = '/tmp/shots', prefix = 'shot', mode = 'after'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const css = ['game', 'players', 'matches', 'training', 'recruiting', 'dashboard', 'coach', 'talk', 'feel'].map((n) => `<link rel="stylesheet" href="/ui/${n}.css">`).join('');
const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><div id="app"></div><script type="module">
import {html,render} from '/ui/vendor/preact-htm.js';
import {Dashboard} from '/ui/dashboard.js';
import {BirthdayPopup} from '/ui/birthdayPopup.js';
import {TalkPopup} from '/ui/talk.js';
import {newSeasonState} from '/sim/session.js';
import {ownPlayers} from '/sim/players.js';
import {TALK} from '/sim/talk.js';
const q=new URLSearchParams(location.search),before=q.get('mode')==='before',scene=q.get('scene');
const s=newSeasonState(20261115),day=s.clock.day,ps=ownPlayers(s),p1=ps.find(p=>p.grade===1)||ps[0],p2=ps.find(p=>p!==p1);
const bd={id:'b115-bd',day,kind:'birthday',need:false,done:false,params:{players:[p2.id]}};
const talk={id:'b115-t',day,kind:'talk',need:false,done:false,params:{player:p1.id,topic:scene==='important'?'positionCompetition':'settlingIn',expires:day+TALK.expiresAfter}};
s.inbox.push(bd,talk);
const talkHome={busy:false,seen:[],onJoin:()=>{},onSeen:()=>{},onOpen:()=>{},onBirthday:()=>{}};
const pop=scene==='important'?html\`<\${TalkPopup} state=\${s} notice=\${talk} busy=\${false} onChoose=\${()=>{}} onLater=\${()=>{}} onClose=\${()=>{}}/>\`
  :before?html\`<\${BirthdayPopup} state=\${s} report=\${bd} busy=\${false} onClose=\${()=>{}} onAct=\${()=>{}}/>\`:null;
render(html\`<div class="game-root"><\${Dashboard} state=\${s} onNavigate=\${()=>{}} onNews=\${()=>{}} talk=\${talkHome}/>\${pop}</div>\`,document.getElementById('app'));
window.__ready=1;</script></body></html>`;
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__home.html') { res.writeHead(200, { 'content-type': types['.html'] }); return res.end(html); }
  const file = resolve(root, '.' + decodeURIComponent(u.pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
const count = () => { const W = innerWidth, H = innerHeight; let n = 0; const top = document.querySelector('dialog[open]') || document.body;
  const w = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  for (let t; (t = w.nextNode());) { const s = t.nodeValue.replace(/\s/g, ''); if (!s) continue; const e = t.parentElement; if (!e || e.closest('script,style')) continue;
    if (e.closest('details:not([open])') && !e.closest('summary')) continue; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const r = document.createRange(); r.selectNodeContents(t); for (const b of r.getClientRects()) if (b.width > 0 && b.bottom > 0 && b.top < H && b.right > 0 && b.left < W) { n += s.length; break; } }
  return n; };
const check = () => { const bad = []; for (const e of document.querySelectorAll('#app *')) { const r = e.getBoundingClientRect(); if (e.closest('details:not([open])') && !e.closest('summary')) continue; if (r.width && (r.right > innerWidth + 1 || r.left < -1)) bad.push('はみ出し:' + e.tagName + ':' + (e.textContent || '').trim().slice(0, 12)); }
  for (const e of document.querySelectorAll('#app button, #app strong, #app b')) if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') bad.push('切れ:' + (e.textContent || '').trim().slice(0, 12)); return bad.slice(0, 12); };
const result = {};
try {
  for (const scene of ['home', 'home_scrolled', 'important']) for (const [w, h] of [[844, 390], [667, 375]]) {
    const pg = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 }), errs = [];
    pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await pg.goto(`${base}/__home.html?mode=${mode}&scene=${scene === 'important' ? 'important' : ''}`);
    await pg.waitForFunction(() => window.__ready, null, { timeout: 15000 }).catch(() => errs.push('ready なし')); await pg.waitForTimeout(500);
    if (scene === 'home_scrolled') await pg.evaluate(() => { const t = document.querySelector('.club-talk, .home-lower'); t?.scrollIntoView({ block: 'center' }); });
    await pg.waitForTimeout(200);
    await pg.screenshot({ path: `${out}/${prefix}_${scene}_${w}x${h}.png` });
    result[`${scene} ${w}x${h}`] = { chars: await pg.evaluate(count), dialog: await pg.evaluate(() => document.querySelector('dialog[open]')?.className || null), talkCard: await pg.evaluate(() => document.querySelector('.club-talk')?.innerText.replace(/\s+/g, ' ') || null), bad: await pg.evaluate(check), errs };
    await pg.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result, null, 1));
