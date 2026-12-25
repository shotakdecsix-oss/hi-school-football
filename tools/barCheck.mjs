// バーの実測（手動）: 4モードを開き、各バーの高さ・ボタン・角・文字・はみ出し・文字切れを ui/bars.css の値と比べる。
//   node tools/barCheck.mjs [--portrait] [--strict] [--mode 高校,代表,サクセス,J] [--shots 出力先]
// --strict は違いが1件でもあれば終了コード1（移行が終わるまでは付けない）。例外が出たモードがあれば常に1。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }

const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const css = readFileSync(resolve(root, 'ui/bars.css'), 'utf8');
const V = Object.fromEntries([...css.matchAll(/(--[\w-]+):\s*([\d.]+)px/g)].map((m) => [m[1], Number(m[2])]));
const portrait = args.includes('--portrait'), shots = opt('--shots');
const viewport = portrait ? { width: 390, height: 844 } : { width: 844, height: 390 };
// 種類: [選択子（今の名前と新しい名前）, 帯の高さ/幅, ボタンの高さ, 文字]
const KINDS = {
  左ナビ: ['.bar-nav', portrait ? V['--nav-band-h'] : V['--nav-w'], V['--nav-btn-h'], V['--nav-font']],
  見出し行: ['.bar-head', V['--head-h'], V['--bar-btn-h'], V['--bar-font']],
  タブ行: ['.bar-tabs', V['--tab-h'], V['--bar-btn-h'], V['--bar-font']],
  操作行: ['.bar-ops, .lineup-toolbar', V['--ops-h'], V['--bar-btn-h'], V['--bar-font']],
  下部の帯: ['.bar-foot, .pitch-max-bar', V['--foot-h'], V['--foot-btn-h'], V['--bar-font']],
};
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
if (shots) await mkdir(shots, { recursive: true });
let diffs = 0, failed = 0;
const seen = new Set();

async function measure(p, where) {
  await p.waitForTimeout(500);
  if (shots) await p.screenshot({ path: `${shots}/${where.replace(/[^\p{L}\p{N}]+/gu, '_')}.png` });
  const found = await p.evaluate((kinds) => Object.entries(kinds).flatMap(([kind, [sel]]) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length).map((e) => {
    const r = e.getBoundingClientRect(), bs = [...e.querySelectorAll('button')].filter((b) => b.getClientRects().length);
    const uniq = (f) => [...new Set(bs.map(f))];
    return {
      kind, name: [...e.classList].slice(0, 3).join('.'), size: Math.round(kind === '左ナビ' && innerWidth > innerHeight ? r.width : r.height),
      btnH: uniq((b) => Math.round(b.getBoundingClientRect().height)), radius: uniq((b) => getComputedStyle(b).borderTopLeftRadius), font: [...new Set(bs.filter((b) => !b.matches('.settings-button, .bar-gear') && !b.closest('.home-today')).map((b) => parseFloat(getComputedStyle(b).fontSize)))], // ⚙ は絵、今日やることは絵の下の短い語（11）
      over: Math.max(0, e.scrollWidth - e.clientWidth), cut: bs.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.innerText.trim()),
    };
  })), KINDS);
  // 選択欄は中の文字がはみ出しても scrollWidth に出ないので、文字の幅を測る（矢印ぶん 18px）
  const sel = await p.evaluate(() => [...document.querySelectorAll('select')].filter((e) => e.getClientRects().length && e.selectedOptions[0]).flatMap((e) => {
    const c = getComputedStyle(e), g = document.createElement('canvas').getContext('2d'); g.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
    const t = e.selectedOptions[0].text.trim(), room = e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - 18;
    return g.measureText(t).width > room + 1 ? [`選択欄 ${e.getAttribute('aria-label') || e.className}: 「${t}」が切れる（幅 ${e.clientWidth}px）`] : [];
  }));
  for (const line of sel) if (!seen.has(line)) { seen.add(line); diffs++; console.log(`[${where}] ${line}`); }
  for (const f of found) {
    const [, size, btnH, font] = KINDS[f.kind], bad = [];
    if (f.size !== size) bad.push(`帯 ${f.size}→${size}`);
    if (f.btnH.some((h) => h !== btnH)) bad.push(`ボタン高 ${f.btnH.join('/')}→${btnH}`);
    if (f.radius.some((r) => parseFloat(r) !== V['--bar-btn-radius'])) bad.push(`角 ${f.radius.join('/')}→${V['--bar-btn-radius']}px`);
    if (f.font.some((s) => s !== font)) bad.push(`文字 ${f.font.join('/')}→${font}`);
    if (f.over) bad.push(`はみ出し ${f.over}px`);
    if (f.cut.length) bad.push(`文字切れ「${f.cut.join('」「')}」`);
    const line = `${f.kind} ${f.name}: ${bad.join('、')}`;
    if (bad.length && !seen.has(line)) { seen.add(line); diffs++; console.log(`[${where}] ${line}`); }
  }
}
const click = async (p, text, wait = 900) => { await p.locator('button:visible, label:visible, summary:visible', { hasText: text }).first().click({ timeout: 5000 }); await p.waitForTimeout(wait); };
const close = async (p) => { for (let i = 0; i < 6; i++) { const b = p.locator('dialog[open] button:visible', { hasText: /閉じる|OK|確認|続ける|あとで|後で|決定|読んだ|了解|スキップ/ }).first(); if (!(await b.count())) break; await b.click().catch(() => {}); await p.waitForTimeout(500); } };
const tabs = async (p, where, names) => { for (const t of names) { await click(p, t); await close(p); await measure(p, `${where} ${t}`); } };

const MODES = {
  高校: ['高校', async (p) => {
    await click(p, 'スロット 1', 500); await click(p, 'このスロットで始める', 4000); await p.locator('.intro-skip').click({ timeout: 2000 }).catch(() => {}); await close(p); await measure(p, '高校 ホーム');
    const navs = (await p.locator('.bar-nav button:visible').allInnerTexts()).length;
    for (let i = 1; i < navs; i++) {
      await p.locator('.bar-nav button:visible').nth(i).click(); await p.waitForTimeout(900); await close(p);
      const n = (await p.locator('.bar-nav button:visible').nth(i).innerText()).trim(); await measure(p, `高校 ${n}`);
      if (n === '戦術') await tabs(p, '高校 戦術', ['スタイル', 'プリセット']);
      if (n === '試合') await tabs(p, '高校 試合', ['スタメン']);
    }
  }],
  代表: ['日本代表', async (p) => {
    await click(p, '開始', 6000); await click(p, '候補を作る', 2500); await p.locator('button.primary:visible:enabled').first().click(); await p.waitForTimeout(3000); await close(p);
    await measure(p, '代表 ホーム');
    for (const n of ['選手', '戦術', '試合', '大会']) {
      await p.locator('.bar-nav button:visible', { hasText: n }).first().click(); await p.waitForTimeout(1500); await close(p); await measure(p, `代表 ${n}`);
      if (!(await p.locator('.bar-nav:visible').count())) await click(p, '戻る', 1200);
    }
  }],
  サクセス: ['サクセス', async (p) => {
    await click(p, '入団オファーを見る', 2000); await click(p, '期待される立場', 500); await click(p, 'このクラブに入団する', 3000); await close(p);
    await measure(p, 'サクセス ホーム'); await tabs(p, 'サクセス', ['選手', 'チーム情報']);
  }],
  J: ['Jリーグ', async (p) => {
    await click(p, '卒業生なし', 2000); await click(p, '栃木SC'); await click(p, '始める', 3000); await close(p);
    await measure(p, 'J ホーム'); await tabs(p, 'J', ['先発', '名簿', '順位']);
    await click(p, 'ホーム'); await click(p, '試合を観戦', 5000); await close(p); await measure(p, 'J 試合中');
  }],
};

const want = opt('--mode')?.split(',') || Object.keys(MODES);
for (const name of want) {
  const [label, flow] = MODES[name];
  const ctx = await browser.newContext({ viewport, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const p = await ctx.newPage(); p.on('pageerror', (e) => { failed++; console.log(`[${name}] 例外 ${e.message}`); });
  try {
    await p.goto(`http://127.0.0.1:${server.address().port}/game.html`); await p.waitForTimeout(2500);
    await click(p, 'モード選択へ'); await click(p, label, 1500); await click(p, 'はじめから', 3000); await flow(p);
  } catch (e) { failed++; console.log(`[${name}] 操作に失敗 ${String(e.message).split('\n')[0]}`); }
  await ctx.close();
}
await browser.close(); server.close();
console.log(`規格との違い ${diffs} 件${failed ? `・失敗 ${failed} 件` : ''}`);
process.exit(failed || (args.includes('--strict') && diffs) ? 1 : 0);
