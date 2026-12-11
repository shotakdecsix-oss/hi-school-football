// スタメンの連携の見込み（C の可否・T の高中低）の画像と「見える字数」を、戦術のスタメンと試合前のスタメンで 844×390・667×375 で取る（2026-12-10）。
//   node tools/xoshots.mjs 出力フォルダ 接頭辞      例: node tools/xoshots.mjs /tmp/shots xo
// 状態は newSeasonState に、先発の特性・戦術浸透・連携を足したもの（画面の確認用）。mode=unlock は日付を2年目の10月へずらす。全11陣形の切れ・はみ出しも見る。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const [out = '/tmp/shots', prefix = 'xo'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const link = (names) => names.map((n) => `<link rel="stylesheet" href="/ui/${n}.css">`).join('');
const hsCss = link(['game', 'players', 'matches', 'extremeAura', 'training', 'recruiting', 'dashboard', 'coach', 'talk', 'trainingScene', 'successFeel', 'feel']);
const page = (css, body) => `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><div id="app"></div><script type="module">${body}</script></body></html>`;
const setup = `
import {newSeasonState} from '/sim/session.js';
import {baseSetup} from '/sim/friendly.js';
import {pairKey} from '/sim/cohesion.js';
import {dayFromDate} from '/sim/clock.js';
import {FORMATIONS} from '/data/formations.js';
const q=new URLSearchParams(location.search),mode=q.get('mode')||'unlock';
let state=newSeasonState(20261115);
if(mode!=='locked'){const d=dayFromDate(2027,10,1)-state.clock.day;state.clock.day+=d;for(const m of Object.values(state.matches))if(typeof m.day==='number')m.day+=d;}
const sel=baseSetup(state).selection;
const T={2:['long_feed'],9:['run_behind'],6:['playmaker'],10:['finisher'],7:['cut_in'],3:['overlap']};
for(const [s,t] of Object.entries(T))state.persons[sel[s]].play.traits=mode==='none'?[]:t;
const fam=+(q.get('fam')||.95),link=+(q.get('link')||.8),c=state.club.cohesion;
for(const f of Object.keys(FORMATIONS))c.fam[f]=Object.fromEntries(sel.map(id=>[id,fam]));
for(let i=0;i<18;i++)for(let j=i+1;j<18;j++)c.link[pairKey(sel[i],sel[j])]=link;
`;
const tac = page(hsCss, setup + `
import {html,render} from '/ui/vendor/preact-htm.js';
import {TacticsScreen} from '/ui/tactics.js';
render(html\`<\${TacticsScreen} state=\${state} busy=\${false} onSave=\${async()=>true} onDelete=\${async()=>true}/>\`,document.getElementById('app'));window.__ready=1;`);
const hub = page(hsCss, setup + `
import {html,render} from '/ui/vendor/preact-htm.js';
import {MatchesHub} from '/ui/matches.js';
render(html\`<\${MatchesHub} state=\${state} busy=\${false} onStart=\${()=>{}} onSchedule=\${()=>{}}/>\`,document.getElementById('app'));window.__ready=1;`);
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__tac.html' || u.pathname === '/__hub.html') { res.writeHead(200, { 'content-type': types['.html'] }); return res.end(u.pathname === '/__tac.html' ? tac : hub); }
  const file = resolve(root, '.' + decodeURIComponent(u.pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
const count = (noIcon = false) => { // noIcon: 絵文字（アイコン）を数えず、1文字＝1と数える // 最初の表示（スクロールなし）に見える文字数（空白を除く）。aria-label・title・閉じた details の中は数えない
  const W = innerWidth, H = innerHeight; let n = 0;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t; (t = w.nextNode());) {
    const s0 = t.nodeValue.replace(/\s/g, ''), s = noIcon ? [...s0.replace(/[\p{Extended_Pictographic}\uFE0F\u200D★☆]/gu, '')].join('') : s0; if (!s) continue;
    const len = noIcon ? [...s].length : s.length;
    const e = t.parentElement; if (!e || e.closest('script,style')) continue;
    const d = e.closest('details:not([open])'); if (d && !e.closest('summary')?.parentElement?.isSameNode(d)) continue; // 閉じた details の中身（summary 以外）は見えない
    const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const r = document.createRange(); r.selectNodeContents(t);
    for (const b of r.getClientRects()) if (b.width > 0 && b.bottom > 0 && b.top < H && b.right > 0 && b.left < W) { n += len; break; }
  }
  return n;
};
const check = () => { // はみ出し（横）と、文字の重なり（兄弟の行ボックスが重なる）を拾う
  const bad = [];
  for (const e of document.querySelectorAll('#app *')) { const r = e.getBoundingClientRect(); if (e.closest('details:not([open])') && !e.closest('summary')) continue; if (r.width && (r.right > innerWidth + 1 || r.left < -1)) bad.push('はみ出し:' + e.tagName + ':' + (e.textContent || '').trim().slice(0, 12)); }
  for (const e of document.querySelectorAll('#app button, #app summary, #app strong, #app b')) { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') bad.push('切れ:' + (e.textContent || '').trim().slice(0, 12)); }
  return bad.slice(0, 12);
};
const overlap = () => { // 見込みの行の中で、部品どうしが重ならないか・行が切れないか
  const row = document.querySelector('.xo-row'); if (!row) return ['見込みの行なし'];
  const bad = [], kids = [...row.children].filter((e) => e.tagName !== 'DIALOG').map((e) => e.getBoundingClientRect());
  for (let i = 1; i < kids.length; i++) if (kids[i].left < kids[i - 1].right - 1 && kids[i].top < kids[i - 1].bottom - 1) bad.push('重なり:' + i);
  const r = row.getBoundingClientRect(); if (r.right > innerWidth + 1) bad.push('行のはみ出し');
  const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  for (const e of [...(row.parentElement?.children || []), ...document.querySelectorAll('.player-pin, .pitch-corner, .attack-direction')]) if (e !== row && !e.contains(row) && e.getBoundingClientRect().width && hit(r, e.getBoundingClientRect())) bad.push('ほかと重なり:' + (e.className || e.tagName));
  return bad;
};
const shots = [['tac_unlock', '/__tac.html?mode=unlock'], ['tac_locked', '/__tac.html?mode=locked'], ['tac_none', '/__tac.html?mode=none&fam=.5&link=.1'], ['tac_high', '/__tac.html?mode=unlock&fam=.99&link=.9'], ['hub_unlock', '/__hub.html?mode=unlock', 'hub'], ['hub_locked', '/__hub.html?mode=locked', 'hub']];
const result = {};
const open = async (url, w, h) => {
  const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 }), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(base + url); await p.waitForFunction(() => window.__ready, null, { timeout: 15000 }).catch(() => errs.push('ready なし')); await p.waitForTimeout(400);
  return { p, errs };
};
const hubTab = async (p) => { const b = p.locator('.match-tabs button', { hasText: 'スタメン' }).first(); if (await b.count()) { await b.click(); await p.waitForTimeout(300); } };
try {
  for (const [name, url, kind] of shots) for (const [w, h] of [[844, 390], [667, 375]]) {
    const { p, errs } = await open(url, w, h);
    if (kind === 'hub') await hubTab(p);
    await p.screenshot({ path: `${out}/${prefix}_${name}_${w}x${h}.png` });
    result[`${name} ${w}x${h}`] = { chars: await p.evaluate(count), letters: await p.evaluate(count, true), xo: await p.evaluate(() => document.querySelector('.xo-row')?.innerText.replace(/\s/g, '') ?? null), lines: await p.evaluate(() => document.querySelectorAll('.combo-link').length), bad: await p.evaluate(check), overlap: await p.evaluate(overlap), docOverflowX: await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), errs };
    if (name === 'tac_unlock') { // ？の説明
      await p.locator('.xo-help').first().click(); await p.waitForTimeout(200);
      result[`${name} ${w}x${h}`].helpNaN = await p.evaluate(() => /NaN|undefined/.test(document.querySelector('.xo-dialog')?.innerText ?? '')); // E2: 「？」に NaN が出ない
      await p.screenshot({ path: `${out}/${prefix}_${name}_help_${w}x${h}.png` });
    }
    await p.close();
  }
  // 全11陣形（戦術のスタメン・試合前のスタメン）
  for (const [screen, url, kind] of [['tac', '/__tac.html?mode=unlock'], ['hub', '/__hub.html?mode=unlock', 'hub']]) for (const [w, h] of [[844, 390], [667, 375]]) {
    const { p, errs } = await open(url, w, h);
    if (kind === 'hub') await hubTab(p);
    const forms = await p.evaluate(() => [...document.querySelectorAll('select[aria-label="フォメ"] option')].map((o) => o.value));
    const per = {};
    for (const f of forms) {
      await p.selectOption('select[aria-label="フォメ"]', f); await p.waitForTimeout(150);
      const bad = [...await p.evaluate(check), ...await p.evaluate(overlap)];
      per[f] = { chars: await p.evaluate(count), lines: await p.evaluate(() => document.querySelectorAll('.combo-link').length), bad };
    }
    result[`forms ${screen} ${w}x${h}`] = { n: forms.length, per, errs };
    await p.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result, null, 1));
