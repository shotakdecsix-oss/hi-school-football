// 全モードの画面を巡回して、左ナビの位置・形・色と、ダーク設定で明るいまま残る面を測る。
//   node tools/themeCheck.mjs [--shots 出力先] [--mode 題名,高校,代表,サクセス,J] [--theme dark|pop] [--safe left|right|both] [--portrait] [--root 別の場所] [--report]
// 左ナビ: 画面の高さいっぱい（上端0・下端）・左端＝安全領域・幅 --nav-w・角 0・色と選択中の見た目が全画面で同じ、を確かめる。
// ダーク: 画面のうち明るい画素（相対輝度 0.45 超）の割合が LIMIT を超える画面があれば失敗。
// --safe はノッチのある iPhone 横持ちの env()（左右 47・下 21）を CSS に差し込み、UA と向きも iPhone にする。
// --mode 高校進行,代表進行,サクセス進行,J進行 は日付・試合を進めて、ポップアップ・演出・試合中/後を測る（STEPS=回数。WALKLOG=1 で経過）。
// --report は失敗しても終了コード0（直す前の測定用）。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }

const args = process.argv.slice(2), opt = (n, d = null) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const root = resolve(opt('--root') || fileURLToPath(new URL('../', import.meta.url)));
const theme = opt('--theme', 'dark'), shots = opt('--shots'), safe = opt('--safe');
const LIMIT = 0.08, LUM = 0.45;
const INSET = safe ? { left: 47, right: 47, top: 0, bottom: 21 } : { left: 0, right: 0, top: 0, bottom: 0 };
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try {
    if (!file.startsWith(root + sep)) throw new Error();
    let body = await readFile(file);
    if (safe && file.endsWith('.css')) body = body.toString('utf8').replace(/env\(safe-area-inset-(left|right|top|bottom)(?:\s*,\s*[^)]*)?\)/g, (_, d) => `${INSET[d]}px`);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
if (shots) await mkdir(shots, { recursive: true });

const results = [], failures = [];
let analyzer, shot = 0;

async function analyze(png) {
  return analyzer.evaluate(async ([data, limit]) => {
    const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    let n = 0;
    for (let i = 0; i < d.length; i += 4) // 学校色・決定ボタンなどの鮮やかな色は「明るい面」に数えない
      if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) <= 110 && 0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2]) > limit) n++;
    return n / (d.length / 4);
  }, [png.toString('base64'), LUM]);
}

async function measure(p, where) {
  await p.waitForTimeout(500);
  await p.addStyleTag({ content: '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important}' });
  await p.waitForTimeout(150);
  const png = await p.screenshot(shots ? { path: `${shots}/${String(++shot).padStart(2, '0')}_${where.replace(/[^\p{L}\p{N}]+/gu, '_')}.png` } : {});
  // 明るさは、挿絵（練習の風景・3D のピッチなど。絵そのもの）を隠して測る
  const art = await p.addStyleTag({ content: '.training-scene,.match-pitch canvas,.match-screen section canvas{visibility:hidden!important}' });
  const bright = await analyze(await p.screenshot());
  await art.evaluate((e) => e.remove());
  const info = await p.evaluate((LUM) => {
    const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const nav = [...document.querySelectorAll('.bar-nav')].find(vis);
    let bar = null;
    if (nav && !document.querySelector('dialog:modal')) {
      const r = nav.getBoundingClientRect(), s = getComputedStyle(nav), on = nav.querySelector('button[aria-current=page]'), off = [...nav.querySelectorAll('button:not([aria-current]):not(:disabled)')][0];
      const look = (b) => { if (!b) return null; const c = getComputedStyle(b), q = b.getBoundingClientRect(); return `${Math.round(q.width)}x${Math.round(q.height)} r${c.borderTopLeftRadius} bg ${c.backgroundColor} ink ${c.color} line ${c.borderTopWidth} ${c.borderTopColor}`; };
      bar = { top: Math.round(r.top), bottom: Math.round(innerHeight - r.bottom), left: Math.round(r.left), width: Math.round(r.width), radius: s.borderTopLeftRadius, bg: s.backgroundColor, selected: look(on), normal: look(off) };
    }
    // 明るい面の持ち主（原因を追うため）。背景色の相対輝度が高い大きい要素
    const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const big = [];
    for (const e of document.querySelectorAll('body, body *')) {
      if (e instanceof SVGElement || !vis(e)) continue;
      const s = getComputedStyle(e), m = s.backgroundColor.match(/[\d.]+/g);
      const light = m && (m.length < 4 || Number(m[3]) > 0.5) && 0.2126 * f(+m[0]) + 0.7152 * f(+m[1]) + 0.0722 * f(+m[2]) > LUM;
      if (!light) continue;
      const r = e.getBoundingClientRect(), a = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      if (a > 600) big.push([Math.round(a), `${e.tagName.toLowerCase()}.${[...e.classList].join('.')}${e.getAttribute('aria-pressed') === 'true' ? '[on]' : ''}`]);
    }
    const sum = new Map();
    for (const [a, k] of big) sum.set(k, (sum.get(k) || 0) + a);
    // 参考: 読みにくい文字（コントラスト 3 未満。背景がグラデ・画像の上は対象外）
    const L = (c) => 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]), rgb = (s) => { const v = (s.match(/[\d.]+/g) || []).map(Number); return s.startsWith('color(srgb') ? v.map((x, i) => (i < 3 ? x * 255 : x)) : v; }; // color-mix の結果は 0〜1
    const bgOf = (el) => { const stack = []; for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e); if (c.backgroundImage !== 'none') return null; const q = rgb(c.backgroundColor); const a = q.length > 3 ? q[3] : 1; if (a > 0) stack.push([q, a]); if (a >= 1) break; } let base = [11, 15, 14]; for (const [q, a] of stack.reverse()) base = base.map((v, i) => q[i] * a + v * (1 - a)); return base; };
    const low = [];
    const scope = document.querySelector('dialog[open]') || document.body;
    for (const e of scope.querySelectorAll('*')) {
      if (e instanceof SVGElement || !vis(e) || e.closest(':disabled') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
      const bg = bgOf(e); if (!bg) continue;
      const a = L(rgb(getComputedStyle(e).color)), b = L(bg), cr = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (cr < 3) low.push(`${e.tagName.toLowerCase()}.${[...e.classList].join('.')}「${e.textContent.trim().slice(0, 10)}」${cr.toFixed(1)}`);
    }
    return { bar, low: [...new Set(low)], big: [...sum].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, a]) => `${k} ${a}`) };
  }, LUM);
  results.push({ where, bright, ...info });
}

const click = async (p, text, wait = 900) => { await p.locator('button:visible, label:visible, summary:visible', { hasText: text }).first().click({ timeout: 5000 }); await p.waitForTimeout(wait); };
const close = async (p) => { for (let i = 0; i < 6; i++) { const b = p.locator('dialog[open] button:visible', { hasText: /閉じる|OK|確認|続ける|あとで|後で|決定|読んだ|了解|スキップ/ }).first(); if (!(await b.count())) break; await b.click().catch(() => {}); await p.waitForTimeout(500); } };
const TABS = '.bar-tabs button[aria-pressed]:visible, .match-tabs button[aria-pressed]:visible';
// いまの画面のタブを全部開く
async function tabs(p, where) {
  const names = [...new Set((await p.locator(TABS).allInnerTexts()).map((t) => t.replace('›', '').trim()).filter(Boolean))];
  for (const t of names) {
    const b = p.locator(TABS, { hasText: t }).first();
    if (!(await b.count())) continue;
    await b.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(600); await close(p); await measure(p, `${where} ${t}`);
  }
}
async function navs(p, mode, after) {
  const names = (await p.locator('.bar-nav button:visible').allInnerTexts()).map((t) => t.trim());
  for (const n of names) {
    const b = p.locator('.bar-nav button:visible', { hasText: n }).first();
    if (!(await b.count()) || await b.isDisabled()) continue;
    await b.click(); await p.waitForTimeout(1200); await close(p);
    await measure(p, `${mode} ${n}`); await tabs(p, `${mode} ${n}`);
    if (after) await after(n);
    if (!(await p.locator('.bar-nav:visible').count())) await click(p, '戻る', 1200);
  }
}


// 高校の進行: 日付を進め、出てくるポップアップ・演出・報告・試合前/中/後を、種類ごとに1回ずつ測る
const seen = new Set();
const PREFER = /閉じる|OK|確認|続ける|あとで|後で|決定|読んだ|了解|スキップ|次へ|ホームへ|戻る/;
async function screenKey(p) {
  return p.evaluate(() => {
    const vis = (e) => e.getClientRects().length > 0;
    const d = [...document.querySelectorAll('dialog[open]')].at(-1);
    const root = d || [...document.querySelectorAll('.match-screen')].find(vis) || document.querySelector('#app');
    const head = [...root.querySelectorAll('h1,h2')].find(vis)?.textContent.trim().replace(/\d+/g, '#').slice(0, 16) || '';
    const kind = d ? `窓 ${d.getAttribute('aria-label') || d.className}` : root.matches('.match-screen') ? '試合' : root.querySelector('.advance-button') && [...root.querySelectorAll('.bar-nav')].some(vis) ? '日送り' : '画面';
    return { kind, key: `${kind} ${head}`.trim(), dialog: !!d, buttons: [...root.querySelectorAll('button')].filter((b) => vis(b) && !b.disabled).map((b) => (b.textContent.trim() || b.getAttribute('aria-label') || '').slice(0, 20)) };
  });
}
// 試合の画面: 試合前 → 試合中（タブ・交代・メニュー・表示設定）→ 終了まで計算 → 試合後（データの窓）
async function playMatch(p, mode) {
  const scr = p.locator('.match-screen');
  const hit = async (name, wait = 700) => { const b = typeof name === 'string' ? scr.locator(name) : scr.locator('button:visible:enabled', { hasText: name }); if (!(await b.first().isVisible().catch(() => false))) return false; await b.first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(wait); return true; };
  await measure(p, `${mode} 試合 開始前`);
  await hit(/試合開始/, 4000); await measure(p, `${mode} 試合中`);
  await hit(/止める/);
  const sub = async (where) => {
    if (await hit(/選手・戦術/, 1200)) { await measure(p, `${mode} ${where} 交代`); await tabs(p, `${mode} ${where} 交代`); await p.locator('button:visible', { hasText: /戻る|閉じる/ }).first().click().catch(() => {}); await p.waitForTimeout(700); }
  };
  await sub('試合中');
  if (await hit(/☰/)) {
    await measure(p, `${mode} 試合中 メニュー`);
    if (await hit(/表示設定/)) { await measure(p, `${mode} 試合中 表示設定`); await hit(/閉じる$/); await hit(/☰/); }
    if (await hit(/^実況$/)) { for (const t of ['実況', '体力', '停止', 'スタッツ']) if (await hit(new RegExp(`^${t}$`))) await measure(p, `${mode} 試合中 ${t}`); await hit(/閉じて観戦に戻る/); }
    await hit(/☰/);
    if (await hit(/指定分まで計算/)) { await measure(p, `${mode} 指定分まで計算`); await p.locator('dialog[open] button:visible', { hasText: '閉じる' }).click().catch(() => {}); await p.waitForTimeout(500); }
    if (!(await p.locator('.bar-menu.open').count())) await hit(/☰/);
    if (await hit(/縮小/, 1200)) { await measure(p, `${mode} 試合中 通常表示`); for (const t of ['体力', '停止', 'スタッツ', '実況']) if (await hit(new RegExp(`^${t}$`))) await measure(p, `${mode} 試合中 通常 ${t}`); }
  }
  if (await hit(/終了(まで計算)?$|スキップして結果へ/)) { if (await p.locator("dialog[open]").count()) { await measure(p, `${mode} 終了まで計算`); await p.locator("dialog[open] button.primary").click().catch(() => {}); } }
  await p.waitForTimeout(9000); await measure(p, `${mode} 試合後 直後`);
  await p.waitForTimeout(3000); await measure(p, `${mode} 試合後`);
  if (await hit(/試合後データ/, 1500)) { await measure(p, `${mode} 試合後データ`); const names = await p.locator('dialog[open] button[aria-pressed]:visible').allInnerTexts(); for (const t of names) { await p.locator('dialog[open] button[aria-pressed]:visible', { hasText: t.trim() }).first().click().catch(() => {}); await measure(p, `${mode} 試合後データ ${t.trim()}`); } await close(p); }
  await hit(/結果を保存/, 3000); await measure(p, `${mode} 試合後 保存後`);
}
async function walk(p, mode, steps) {
  let matches = 0;
  let last = '', same = 0;
  for (let i = 0; i < steps; i++) {
    const s = await screenKey(p);
    if (s.kind === '試合' && s.buttons.some((b) => b.includes('試合開始'))) { if (matches++ < 1) { await playMatch(p, mode); continue; } }
    if (!seen.has(s.key)) { seen.add(s.key); await measure(p, `${mode} ${s.key}`).catch(() => {}); if (process.env.WALKLOG) console.log(i, s.key, JSON.stringify(s.buttons.slice(0, 14))); }
    const sig = `${s.key}|${s.buttons.join()}`; same = sig === last ? same + 1 : 0; last = sig;
    const scope = s.dialog ? p.locator('dialog[open]').last() : p.locator('#app');
    const btn = (re) => scope.locator('button:visible:enabled', { hasText: re }).first();
    // 読み込み中（戻るだけ）は待つ。セーブ・タイトルは押さない
    if (!s.dialog && s.buttons.every((t) => /^(セーブ|タイトル|戻る|試合前に戻る)?$/.test(t)) && same < 6) { await p.waitForTimeout(2500); continue; }
    let b = null;
    // サクセスの練習: 先にカードを1つ選ばないと決定できない
    if (!s.dialog && await p.locator('.sx-menu button.primary:disabled:visible').count()) { await p.locator('.sx-menu button[aria-pressed=false]:visible').first().click().catch(() => {}); await p.waitForTimeout(500); }
    for (const re of [/^結果を保存/, /終了まで計算/, /終了$/, /^計算する|^実行/, /試合開始|キックオフ|この内容で|試合を始める|▶ 観戦|試合へ|^試合準備へ|場面の再生|結果を見る|^通常|合宿を終え|開幕へ|練習して試合前へ|次の週|次の試合へ|今週を進める|卒業・入部して|翌年度へ/, PREFER, /^体づくり/]) if (await btn(re).count()) { b = btn(re); break; }
    if (s.kind === '日送り') b = p.locator('.advance-button:visible').first();
    if (!b || same > 2) b = scope.locator('button.primary:visible:enabled').first();
    if (!(await b.count()) || same > 4) b = scope.locator('button:visible:enabled', { hasNotText: /セーブ|タイトル|💾|⏏/ }).nth(same % Math.max(1, s.buttons.length));
    await b.click({ timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(s.kind === '日送り' ? 450 : 350);
    if (same > 12) { if (process.env.WALKLOG) console.log('停止', i, s.key, JSON.stringify(s.buttons)); break; }
  }
}

const MODES = {
  題名: [null, async (p) => { await measure(p, '題名'); await click(p, 'モード選択へ'); await measure(p, 'モード選択'); }],
  高校: ['高校', async (p) => {
    await click(p, 'スロット 1', 500); await click(p, 'このスロットで始める', 4000); await p.locator('.intro-skip').click({ timeout: 2000 }).catch(() => {});
    await measure(p, '高校 開始直後'); await close(p); await measure(p, '高校 ホーム');
    await navs(p, '高校');
    await p.locator('.bar-nav button:visible').first().click(); await p.waitForTimeout(800);
    const set = p.locator('.settings-button:visible').first();
    if (await set.count()) { await set.click(); await p.waitForTimeout(600); await measure(p, '高校 設定'); await close(p); }
  }],
  高校進行: ['高校', async (p) => {
    await click(p, 'スロット 1', 500); await click(p, 'このスロットで始める', 4000);
    await walk(p, '高校進行', Number(process.env.STEPS || 150));
  }],
  高校年度末: ['高校', async (p) => {
    // 開発メニュー（?dev=1）で先の日付へ飛び、合宿・引退・卒業・入部などの報告と演出を測る
    await p.goto(p.url().split('?')[0] + '?dev=1'); await p.waitForTimeout(2500);
    await click(p, 'モード選択へ'); await click(p, '高校', 1500); await click(p, 'はじめから', 3000); await click(p, 'スロット 1', 500); await click(p, 'このスロットで始める', 4000); await close(p);
    for (const date of (process.env.DATES || '2026-07-20,2027-03-31').split(',')) {
      for (let i = 0; i < 4; i++) { if (await p.locator('button[aria-label=開発メニュー]:visible').count()) break; await close(p); await p.locator('.advance-button:visible').first().click().catch(() => {}); await p.waitForTimeout(1000); }
      await p.locator('button[aria-label=開発メニュー]:visible').click(); await p.waitForTimeout(500);
      await p.locator('dialog[open] input[type=date]').fill(date); await p.locator('dialog[open] button[type=submit]').click();
      await p.waitForFunction(() => !document.querySelector('dialog[open] button[type=submit]:disabled'), null, { timeout: Number(process.env.JUMPWAIT || 900000), polling: 2000 });
      await p.waitForTimeout(1500);
      await p.locator('dialog[open] button:visible', { hasText: '閉じる' }).first().click({ timeout: 2000 }).catch(() => {});
      await walk(p, `高校年度末 ${date}`, Number(process.env.STEPS || 25));
    }
  }],
  代表進行: ['日本代表', async (p) => {
    await click(p, '開始', 6000); await click(p, '候補を作る', 2500); await p.locator('button.primary:visible:enabled').first().click(); await p.waitForTimeout(3000);
    await walk(p, '代表進行', Number(process.env.STEPS || 80));
  }],
  サクセス進行: ['サクセス', async (p) => {
    await click(p, '入団オファーを見る', 2000); await click(p, '期待される立場', 500); await click(p, 'このクラブに入団する', 3000);
    await walk(p, 'サクセス進行', Number(process.env.STEPS || 80));
  }],
  J進行: ['Jリーグ', async (p) => {
    await click(p, '卒業生なし', 2000); await click(p, '栃木SC'); await click(p, '始める', 3000);
    await walk(p, 'J進行', Number(process.env.STEPS || 80));
  }],
  代表: ['日本代表', async (p) => {
    await click(p, '開始', 6000); await click(p, '候補を作る', 2500); await measure(p, '代表 開始'); await p.locator('button.primary:visible:enabled').first().click(); await p.waitForTimeout(3000); await close(p);
    await measure(p, '代表 ホーム');
    await navs(p, '代表');
  }],
  サクセス: ['サクセス', async (p) => {
    await measure(p, 'サクセス 作成'); await click(p, '入団オファーを見る', 2000); await measure(p, 'サクセス オファー');
    await click(p, '期待される立場', 500); await click(p, 'このクラブに入団する', 3000); await measure(p, 'サクセス 合宿'); await close(p);
    await measure(p, 'サクセス ホーム'); await tabs(p, 'サクセス');
    await navs(p, 'サクセス');
  }],
  J: ['Jリーグ', async (p) => {
    await measure(p, 'J 開始'); await click(p, '卒業生なし', 2000); await measure(p, 'J クラブ選び'); await click(p, '栃木SC'); await click(p, '始める', 3000); await close(p);
    await measure(p, 'J ホーム'); await tabs(p, 'J ホーム');
    await navs(p, 'J');
    await click(p, 'ホーム'); await click(p, '試合を観戦', 5000); await close(p); await measure(p, 'J 試合中');
  }],
};

const want = opt('--mode')?.split(',') || Object.keys(MODES);
for (const name of want) {
  const [label, flow] = MODES[name];
  const ctx = await browser.newContext({ viewport: args.includes('--portrait') ? { width: 390, height: 844 } : { width: 844, height: 390 }, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce',
    ...(safe ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' } : {}) });
  await ctx.addInitScript(([theme, safe]) => {
    localStorage.setItem('hsf:ui:theme', JSON.stringify(theme));
    let s = 12345; Math.random = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
    if (safe === 'left' || safe === 'right') Object.defineProperty(window, 'orientation', { get: () => (safe === 'left' ? 90 : -90) });
  }, [theme, safe]);
  const p = await ctx.newPage(); p.on('pageerror', (e) => failures.push(`[${name}] 例外 ${e.message}`));
  analyzer = await browser.newPage();
  try {
    await p.goto(`http://127.0.0.1:${server.address().port}/game.html`); await p.waitForTimeout(2500);
    if (label) { await click(p, 'モード選択へ'); await click(p, label, 1500); await click(p, 'はじめから', 3000); }
    await flow(p);
  } catch (e) { failures.push(`[${name}] 操作に失敗 ${String(e.message).split('\n')[0]}`); if (shots) await p.screenshot({ path: `${shots}/fail_${name}.png` }); }
  await analyzer.close(); await ctx.close();
}
await browser.close(); server.close();

// 左ナビの規則
const wantLeft = safe === 'right' ? 0 : INSET.left, bars = args.includes('--portrait') ? [] : results.filter((r) => r.bar); // 左ナビの規則は横画面だけ
const navW = Number((await readFile(resolve(root, 'ui/bars.css'), 'utf8')).match(/--nav-w:\s*(\d+)px/)?.[1] ?? 56);
for (const { where, bar } of bars) {
  const bad = [];
  if (bar.top !== 0) bad.push(`上端 ${bar.top}`);
  if (bar.bottom !== 0) bad.push(`下の隙間 ${bar.bottom}`);
  if (bar.left !== wantLeft) bad.push(`左端 ${bar.left}→${wantLeft}`);
  if (bar.width !== navW) bad.push(`幅 ${bar.width}`);
  if (bar.radius !== '0px') bad.push(`角 ${bar.radius}`);
  if (bad.length) failures.push(`左ナビ [${where}] ${bad.join('、')}`);
}
// 色と選択中の見た目は、モードの中の全画面で1通り（ダークの選択色は学校色なので、モードどうしは比べない）
for (const mode of new Set(bars.map((r) => r.where.split(' ')[0]))) for (const [key, label] of [['bg', '帯の色'], ['selected', '選択中'], ['normal', '通常のボタン']]) {
  const kinds = new Map();
  for (const { where, bar } of bars) if (where.startsWith(`${mode} `) && bar[key]) kinds.set(bar[key], [...(kinds.get(bar[key]) || []), where]);
  if (kinds.size > 1) failures.push(`左ナビ [${mode}] の${label}が ${kinds.size} 通り:\n` + [...kinds].map(([k, w]) => `    ${k} … ${w.length}画面（例 ${w.slice(0, 3).join(' / ')}）`).join('\n'));
}
for (const r of results) {
  const over = theme !== 'pop' && r.where !== '題名' && r.bright > LIMIT; // 題名は9幕の絵
  console.log(`${over ? '明' : ' '} ${(r.bright * 100).toFixed(1).padStart(5)}%  ${r.where}${over ? `  ← ${r.big.join(' / ')}` : ''}`);
  if (over) failures.push(`明るい面 [${r.where}] ${(r.bright * 100).toFixed(1)}%`);
}
const low = new Map();
for (const r of results) for (const x of r.low) if (!low.has(x)) low.set(x, r.where);
if (low.size) console.log(`参考: コントラスト3未満の文字 ${low.size} 種\n` + [...low].slice(0, 80).map(([x, w]) => `    ${x} … ${w}`).join('\n'));
console.log(`画面 ${results.length}（左ナビあり ${bars.length}）・失敗 ${failures.length} 件`);
if (failures.length) console.log(failures.join('\n'));
process.exit(failures.length && !args.includes('--report') ? 1 : 0);
