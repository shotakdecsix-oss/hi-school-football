// 公式戦の途中保存と「続きから」の通し試験（ヘッドレス Chrome。手動。playwright-core が要る）。
// 公式戦を始める→途中保存が書かれる→再読込→「続きから」で同じ試合の保存した時刻へ戻る→他アプリへ移って戻ると進行が続く。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import('playwright-core');
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/json'};
const server = createServer(async (req, res) => { const file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); try { const body = await readFile(file); res.writeHead(200, {'content-type': types[extname(file)]||'application/octet-stream'}); res.end(body);} catch { res.writeHead(404); res.end(); } });
await new Promise(d => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, serviceWorkers: 'block' });
const page = await ctx.newPage(), errors = [];
page.on('console', m => { if (/途中保存/.test(m.text())) console.log('WARN', m.text()); }); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
await page.goto(`${base}/game.html`); await page.waitForTimeout(1200);
const info = await page.evaluate(async () => {
  const { createStore } = await import('/sim/store.js'); const { newGame } = await import('/sim/state.js');
  const { createSeason, dueMatch } = await import('/sim/competitions.js'); const { advanceDay } = await import('/sim/advance.js');
  const { syncCoach } = await import('/sim/coach.js'); const { KANAGAWA_REAL } = await import('/sim/seasonProfile.js');
  const { pendingReports, acknowledgeReport } = await import('/sim/seasonReview.js');
  let s = syncCoach(createSeason(newGame(11, { pref: 'kanagawa', schoolKind: 'public', level: 'weak' }), KANAGAWA_REAL));
  let n = 0; while (!dueMatch(s) && n++ < 200) { for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id); const r = advanceDay(s); if (!r.advanced) break; s = r.state; }
  await createStore().save(s, 'manual1'); return { day: s.clock.day, due: dueMatch(s)?.id };
});
console.log(JSON.stringify(info));
await page.reload(); await page.waitForTimeout(1200);
await page.getByRole('group', { name: '高校監督の開始' }).getByRole('button', { name: '読み込む' }).click(); await page.getByText('スロット 1').click(); await page.getByRole('button', { name: '選んだスロットから再開' }).click(); await page.waitForTimeout(1500);
console.log((await page.innerText('body')).slice(0, 300));
await page.getByRole('button', { name: /公式戦へ/ }).click(); await page.waitForTimeout(1200);
await page.getByRole('button', { name: /試合を始める|公式戦を始める|練習試合を始める/ }).click(); await page.waitForTimeout(500); await page.locator('.view-mode-choices button').first().click(); await page.waitForTimeout(3000);
await page.getByRole('button', { name: '再開' }).first().click(); await page.waitForTimeout(4000);
const getLive = () => page.evaluate(async () => { const { createStore } = await import('/sim/store.js'); const l = await createStore().loadLive('manual1'); return l && { fixture: l.fixture, t: l.t, hasSession: !!l.session }; });
await page.evaluate(async () => { const { createStore } = await import('/sim/store.js'); const st = createStore(); const l = await st.loadLive('manual1'); l.t = 9000; await st.saveLive('manual1', l); });
const live = await getLive(); console.log('LIVE', JSON.stringify(live));
await page.reload(); await page.waitForTimeout(1500);
await page.getByRole('group', { name: '高校監督の開始' }).getByRole('button', { name: '読み込む' }).click(); await page.getByText('スロット 1').click(); await page.getByRole('button', { name: '選んだスロットから再開' }).click(); await page.waitForTimeout(3000);
const body = await page.innerText('body'); console.log('RESUMED', body.includes('前回の途中から戻りました'), (await page.innerText('.match-screen')).match(/前半 [\d:]+|後半 [\d:]+/)?.[0], body.slice(0, 200).replace(/\n/g, ' '));
// 背景に回る→戻る（自動で続く）
await page.getByRole('button', { name: '再開' }).first().click(); await page.waitForTimeout(1500);
const t1 = await page.evaluate(() => document.querySelector('.match-screen')?.innerText.replace(/\n/g,' ').slice(0,400));
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
await page.waitForTimeout(800);
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
await page.waitForTimeout(3000);
const t2 = await page.evaluate(() => document.querySelector('.match-screen')?.innerText.replace(/\n/g,' ').slice(0,400));
const ok = live?.t === 9000 && /前半 7:30/.test(String(await page.innerText('.match-screen').catch(()=>'')) + body) ; console.log('AUTORESUME t1', t1, 't2', t2, (await page.innerText('body')).includes('試合') );
console.log('ERR', errors.join('|')); if (errors.length) process.exitCode = 1;
await browser.close(); server.close();
