// UIレビュー用: 高校モードの全画面スクショを撮る（横向き・スマホ相当 844×390）。
//   node tools/reviewshots.mjs [出力フォルダ] [リポジトリの場所]      既定: review/screens/high
//   撮れた/撮れなかった画面は最後に表示し、出力フォルダの _撮影結果.json にも書く。
// 撮り直し: そのまま再実行（同名は上書き）。一部だけ: ONLY=試合 node tools/reviewshots.mjs（画面名に含む語で絞る）。
// playwright / playwright-core のどちらかが要る。圧縮は python3(PIL) か pngquant があれば自動（無ければそのまま）。
// ブラウザのデータは毎回の一時プロファイルで、リポジトリには何も残さない。画面の中身（校名・選手名）は実行ごとに変わる。
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, readdir, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const root = resolve(process.argv[3] || fileURLToPath(new URL('../', import.meta.url)));
const out = resolve(process.argv[2] || resolve(root, 'review/screens/high'));
const ONLY = process.env.ONLY || '';
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, deviceScaleFactor: 1, serviceWorkers: 'block' });
const p = await ctx.newPage(), pageErrors = [];
p.on('pageerror', (e) => pageErrors.push(e.message));

const shots = [], failed = [];
const safe = (s) => s.replace(/[^\p{L}\p{N} ._-]/gu, '').trim();
const wait = (ms) => p.waitForTimeout(ms);
// 画面名で絞る（ONLY）。流れを進める操作は絞りに関係なく実行する。
async function shot(name, { clip } = {}) {
  name = safe(name); if (ONLY && !name.includes(ONLY)) return;
  await wait(500);
  await p.screenshot({ path: `${out}/high_${name}.png`, ...(clip ? { clip } : {}) });
  shots.push(name);
}
let depth = 0;
// 最上位の手順の前に、出ているポップアップ（部員の話など）を閉じる。入れ子の手順（試合中の選手・戦術など）では閉じない。
async function step(name, fn) { const top = depth++ === 0; try { if (top) await popups().catch(() => {}); await fn(); } catch (e) { failed.push({ name, reason: String(e.message || e).split('\n').slice(0, 6).join(' ').slice(0, 420) }); } finally { depth--; } }
const vis = (sel, text) => p.locator(`${sel}:visible`, text ? { hasText: text } : undefined).first();
const exact = (t) => new RegExp(`^\\s*${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`);
const nav = async (n) => { await p.locator('.bar-nav button:visible', { hasText: exact(n) }).first().click(); await wait(900); };
const tab = async (n) => { await p.locator('.bar-tabs button:visible, .match-tabs button:visible, [role=tab]:visible', { hasText: exact(n) }).first().click(); await wait(700); };
const advBtn = () => p.locator('.bar-head .advance-button').first();
const goHome = async () => { await nav('ホーム'); };
const seenPopups = new Set();
// 開いているダイアログ（ポップアップ）を 1 回ずつ撮って閉じる。戻り値: 閉じた数
async function popups() {
  let n = 0;
  for (let i = 0; i < 6; i++) {
    const d = await p.evaluate(() => { const e = document.querySelector('dialog[open]'); return e ? { cls: e.className, label: e.getAttribute('aria-label') || '' } : null; });
    if (!d) break;
    const key = d.label || d.cls || 'dialog';
    if (!seenPopups.has(key)) { seenPopups.add(key); await shot(`ポップアップ_${key}`); }
    const close = p.locator('dialog[open] button').filter({ hasText: /閉じる|OK|確認|続ける|あとで|後で|決定|読んだ|了解/ }).first();
    if (await close.count()) await close.click(); else await p.locator('dialog[open] button').first().click({ timeout: 3000 });
    await wait(700); n++;
  }
  return n;
}
// 公式戦・練習試合の当日まで日を進める（ポップアップは撮って閉じる）
async function advanceTo(re, maxSteps = 80) {
  for (let i = 0; i < maxSteps; i++) {
    await popups();
    const t = ((await advBtn().innerText()) || '').trim();
    if (re.test(t)) return t;
    if (await advBtn().isDisabled()) { await wait(800); continue; }
    await advBtn().click(); await wait(1300);
  }
  throw new Error('目的の日まで進めなかった');
}
const pngs = async () => (await readdir(out)).filter((f) => f.endsWith('.png'));

// ---- 1. タイトル ----
await p.goto(`${base}/game.html`); await wait(2500);
// 2026-12-18 以降のタイトルは「はじめる」→モード選択の2段。出ていれば先へ進める（旧タイトルなら何もしない）
await p.locator('button:visible', { hasText: /モード選択へ/ }).first().click({ timeout: 2000 }).then(() => wait(800)).catch(() => {});
await step('タイトル', async () => { await shot('タイトル'); });
await step('タイトル_設定', async () => { await p.locator('button:visible', { hasText: exact('設定') }).first().click(); await wait(800); await shot('タイトル_設定'); await p.locator('dialog[open] button', { hasText: '閉じる' }).first().click(); await wait(500); });
await step('タイトル_高校モードの説明', async () => { await p.locator('button:visible', { hasText: /^[？?]$/ }).first().click(); await wait(800); await shot('タイトル_高校モードの説明'); await p.keyboard.press('Escape'); await wait(500); await popups(); });
await step('新規開始', async () => {
  await p.locator('button:visible', { hasText: 'はじめから' }).first().click(); await wait(900); await shot('新規開始');
  await p.locator('label:visible, .slot:visible', { hasText: 'スロット 1' }).first().click();
  await p.locator('button:visible', { hasText: 'このスロットで始める' }).click(); await wait(4000); await p.locator('.intro-skip').click({ timeout: 2000 }).catch(() => {}); // B235 就任の演出を閉じる
});

// ---- 2. ホーム ----
await step('ホーム', async () => { await popups(); await shot('ホーム'); });
await step('ホーム_下へスクロール', async () => {
  await p.evaluate(() => { const e = [...document.querySelectorAll('main, .screen-body, .dashboard, .shell > *')].find((x) => x.scrollHeight > x.clientHeight + 20); (e || document.scrollingElement).scrollTop = 9999; });
  await shot('ホーム_下へスクロール'); await p.evaluate(() => { document.querySelectorAll('*').forEach((x) => { if (x.scrollTop) x.scrollTop = 0; }); });
});
await step('ホーム_今後7日', async () => { await p.locator('button:visible', { hasText: '今後7日' }).first().click(); await wait(800); await shot('ホーム_今後7日'); });
await step('ホーム_ニュース（受信箱）', async () => { await p.locator('button:visible', { hasText: 'ニュース' }).first().click(); await wait(900); await shot('ホーム_ニュース'); await goHome(); });
await step('ホーム_ヘルプ', async () => { await p.locator('.coach-help-button:visible, button:visible', { hasText: /^？$/ }).first().click(); await wait(800); await shot('ホーム_ヘルプ'); await p.keyboard.press('Escape'); await popups(); });
await step('設定ダイアログ', async () => { await p.locator('.settings-button').click(); await wait(800); await shot('設定ダイアログ'); await popups(); });

// ---- 3. 各メニュー（下位タブも全部） ----
const menus = [
  ['選手', ['状態', '能力', 'スタッツ', '気持ち', '選手層', '背番号']],
  ['戦術', ['スタメン', 'スタイル', 'ポジショニング', 'セットプレー', '個人指示', 'プリセット']],
  ['試合', ['相手', 'スタメン', '体調', '当日指示', 'セットプレー', '個人指示']],
  ['大会', ['予定', '結果', '大会表', '練習試合']],
  ['練習', ['直近予定', 'ルーチン', '重点育成', '成長報告', 'チーム成長', '足跡']],
  ['行動', []],
  ['部', ['年度', '目標', '実績', '卒業生', '勧誘結果', 'ユニフォーム', '運営']],
];
for (const [m, tabs] of menus) {
  await step(m, async () => { await nav(m); await popups(); await shot(m); });
  for (const t of tabs) await step(`${m}_${t}`, async () => { await nav(m); await tab(t); await shot(`${m}_${t}`); });
}
await step('選手_個別の詳細', async () => { await nav('選手'); await tab('状態'); await p.locator('main button:visible, .screen-body button:visible', { hasText: /\d+ .+ \d年/ }).first().click(); await wait(900); await shot('選手_個別の詳細'); await p.keyboard.press('Escape'); await popups(); });
await step('行動_視察・勧誘', async () => { await nav('行動'); await p.locator('button:visible', { hasText: '視察・勧誘へ' }).first().click(); await wait(1500); await popups(); await shot('勧誘（視察・勧誘）'); await goHome(); });
await step('練習_変更', async () => { await nav('練習'); await tab('直近予定'); await p.locator('button:visible', { hasText: '今日だけ休養' }).first().click(); await wait(700); await shot('練習_今日だけ休養'); });

// ---- 4. 週送り（ポップアップは出たものを撮る） ----
let matchBtn = '';
await step('週送り', async () => {
  await goHome(); await advBtn().click(); await wait(1500); await popups(); await shot('ホーム_1日後');
  matchBtn = await advanceTo(/公式戦へ|練習試合へ/);
  await goHome(); await shot('ホーム_試合当日');
});

// ---- 5. 試合前→試合中→試合後 ----
let inMatch = false;
await step('試合前', async () => {
  await advBtn().click(); await wait(2500); await shot('試合前_相手');
  for (const t of ['スタメン', '体調', '当日指示', 'セットプレー', '個人指示']) await step(`試合前_${t}`, async () => { await tab(t); await shot(`試合前_${t}`); });
  await tab('スタメン');
  await p.locator('button:visible', { hasText: /試合を始める|公式戦を始める|練習試合を始める/ }).first().click(); await wait(500); await p.locator('.view-mode-choices button').first().click(); await wait(5500); inMatch = true;
});
await step('試合中', async () => {
  if (!inMatch) throw new Error('試合に入れなかった');
  await shot('試合中_開始前');
  await p.locator('button:visible', { hasText: /再開/ }).first().click(); await wait(7000); await shot('試合中_再生');
  await p.locator('button:visible', { hasText: '選手・戦術' }).first().click(); await wait(1500); await shot('試合中_選手・戦術');
  for (const t of ['スタイル', '配置', '予約']) await step(`試合中_選手戦術_${t}`, async () => { await p.locator('dialog[open] button:visible', { hasText: exact(t) }).first().click(); await wait(700); await shot(`試合中_選手戦術_${t}`); });
  await p.locator('dialog[open] button:visible', { hasText: /観戦を再開|閉じる/ }).first().click(); await wait(600);
  await p.locator('button:visible', { hasText: '☰' }).first().click(); await wait(700); await shot('試合中_メニュー');
  await p.locator('button:visible', { hasText: 'スタッツ' }).first().click(); await wait(1200); await shot('試合中_スタッツ'); await popups();
  await p.locator('button:visible', { hasText: '☰' }).first().click(); await wait(500);
  await p.locator('button:visible', { hasText: '指定分まで計算' }).first().click(); await wait(800); await shot('試合中_指定分まで計算'); await popups();
});
await step('試合後', async () => {
  const fin = p.locator('button.bar-finish:visible').first();
  await fin.click(); await wait(500); await shot('試合中_終了の確認'); await fin.click();
  for (let i = 0; i < 40; i++) { await wait(3000); if (await p.locator('button:visible', { hasText: '結果を保存' }).count()) break; }
  await wait(1000); await shot('試合後_結果の演出');
  await p.mouse.click(420, 200); await wait(900); await shot('試合後_結果');
  await p.locator('button:visible', { hasText: 'スタッツ' }).first().click().then(async () => { await wait(1000); await shot('試合後_スタッツ'); await popups(); }).catch(() => {});
  await p.locator('button:visible', { hasText: '結果を保存' }).first().click(); await wait(3000); await popups(); await shot('試合後_保存後');
});

// ---- 6. 年度末 ----
await step('年度末', async () => {
  await advanceTo(/年度末を確認|翌年度へ/, 160);
  await shot('年度末_進行ボタン');
  await advBtn().click(); await wait(2500); await popups(); await shot('年度末_振り返り');
  await p.evaluate(() => { const e = [...document.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 40 && getComputedStyle(x).overflowY !== 'visible'); if (e) e.scrollTop = 9999; });
  await shot('年度末_振り返り_下');
  const next = advBtn(); if (/翌年度へ/.test(await next.innerText())) { await next.click(); await wait(3500); await popups(); await shot('新年度の始まり'); }
});

// ---- 圧縮（python3 + PIL、無ければ pngquant。どちらも無ければそのまま） ----
let compressed = '未実施（python3/PIL も pngquant も無い）';
{
  const py = `import sys\nfrom PIL import Image\nfor f in sys.argv[1:]:\n    im=Image.open(f).convert('RGB').quantize(colors=128,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)\n    im.save(f,optimize=True)\n`;
  const files = (await pngs()).map((f) => `${out}/${f}`);
  for (const cmd of ['python3', 'python']) { const r = spawnSync(cmd, ['-c', py, ...files], { stdio: 'ignore' }); if (r.status === 0) { compressed = `${cmd}+PIL（128色）`; break; } }
  if (compressed.startsWith('未実施')) { const r = spawnSync('pngquant', ['--quality', '60-85', '--force', '--ext', '.png', ...files], { stdio: 'ignore' }); if (r.status === 0) compressed = 'pngquant'; }
}
let total = 0; for (const f of await pngs()) total += (await stat(`${out}/${f}`)).size;
const result = { 撮れた枚数: shots.length, 撮れた画面: shots, 撮れなかった画面: failed, ページ例外: pageErrors.slice(0, 10), 圧縮: compressed, 合計KB: Math.round(total / 1024) };
if (!ONLY) await writeFile(`${out}/_撮影結果.json`, JSON.stringify(result, null, 1));
console.log(JSON.stringify(result, null, 1));
await browser.close(); server.close();
