// B291: Jリーグの全画面を撮り、44px未満の操作・文字切れ・横はみ出しを数える。
// node tools/b291shots.mjs <出力先> [状態のキャッシュ.json]（PLAYWRIGHT_MODULE で playwright の場所を指定できる）
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newGame } from '../sim/state.js';
import { ownPlayers, primaryPosition } from '../sim/players.js';
import { newPro, advanceWeek, advanceCup, nextFixture } from '../sim/pro/state.js';
import { cupFixture } from '../sim/pro/cup.js';
import { prepareMatch, runMatch } from '../sim/pro/match.js';
import { ROUNDS } from '../sim/pro/consts.js';

const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const chromium = pw.chromium ?? pw.default.chromium;
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const out = resolve(process.argv[2] || 'shots'), cacheFile = process.argv[3];
await mkdir(out, { recursive: true });

function makeSchool() {
  const school = newGame(63, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' });
  const players = ownPlayers(school);
  const grads = [players.find((p) => primaryPosition(p) === 'GK'), ...players.filter((p) => primaryPosition(p) !== 'GK').slice(0, 11)].map((p) => p.id);
  for (const [i, id] of grads.entries()) {
    const p = school.persons[id], role = i === 10 ? 'employment' : 'professionalFootball';
    p.status = 'graduate'; p.school = null; p.grade = null; p.life.now = { kind: 'graduate', org: null, role };
    p.life.log.push([2026, 'graduation', { day: 0, school: school.ownSchool }]);
    school.schools[school.ownSchool].roster = school.schools[school.ownSchool].roster.filter((x) => x !== id);
    delete p.play.traitProgress;
    (school.archive.alumni ??= {})[id] = { grad: { year: 2026, score: 100, rank: 'S', role, nr: 20, ab: [...p.play.ab] }, cur: { age: 18, lv: 1, nt: 0, score: 100, role, year: 2026 }, log: [[2026, 1, 0, 100, '']] };
  }
  return { school, grads };
}
function states() {
  if (cacheFile && existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, 'utf8'));
  const { school, grads } = makeSchool();
  const fresh = newPro(7, { school, ids: grads, clubName: 'アイウエオカキクFC' });
  let s = fresh, mid = null;
  while (s.phase === 'season' && nextFixture(s)) {
    if (cupFixture(s)) s = advanceCup(s, runMatch(prepareMatch(s, { cup: true })));
    s = advanceWeek(s, runMatch(prepareMatch(s)));
    if (s.round === 17) mid = s;
  }
  const r = { school, fresh, mid: mid ?? s, end: s };
  if (cacheFile) writeFile(cacheFile, JSON.stringify(r));
  return r;
}
const data = states();

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://local').pathname;
  if (pathname === '/seed') { res.writeHead(200, { 'content-type': types['.html'] }); res.end('<!doctype html><title>seed</title>'); return; }
  const file = resolve(root, '.' + decodeURIComponent(pathname));
  try {
    if (!file.startsWith(root + sep)) throw new Error('範囲外');
    const bytes = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }); res.end(bytes);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, executablePath: process.env.CHROME_PATH || undefined });
const report = {}, errors = [];

function inspect() {
  const seen = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const name = (e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 18)}`;
  // 重ね表示があるときはその中だけ
  const top = document.querySelector('dialog[open]') ?? [...document.querySelectorAll('.pro-overlay, .shape-step-dialog')].at(-1) ?? document;
  const small = [], cut = [], outside = [];
  for (const e of top.querySelectorAll('button, select, input:not([type=hidden]):not([type=file]), summary')) {
    if (!seen(e)) continue;
    const r = e.getBoundingClientRect();
    const hit = e.matches('input[type=checkbox], input[type=radio]') ? e.closest('label')?.getBoundingClientRect() : r; // チェック欄は行全体が押せる
    if (e.matches('input[type=checkbox], input[type=radio]') && hit && hit.height >= 43.5) continue;
    if (r.width < 43.5 || r.height < 43.5) small.push(`${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  for (const e of top.querySelectorAll('*')) {
    if (!seen(e)) continue;
    const s = getComputedStyle(e), r = e.getBoundingClientRect();
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (own && e.clientWidth && e.scrollWidth > e.clientWidth + 1 && s.overflowX !== 'visible') cut.push(name(e));
    let clip = false;
    for (let p = e.parentElement; p; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') { clip = true; break; }
    if (!clip && r.right > innerWidth + 1) outside.push(name(e));
  }
  return { small, cut, outside: outside.slice(0, 8), docOverflow: document.documentElement.scrollWidth > innerWidth };
}

for (const [w, h] of [[844, 390], [844, 600]]) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: false });
  if (process.env.B291_DARK) await context.addInitScript(() => localStorage.setItem('hsf:ui:theme', JSON.stringify('dark')));
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  const shot = async (id) => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/${id}_${h}.png` });
    report[`${id}_${h}`] = await page.evaluate(inspect);
  };
  const step = async (id, fn) => { try { await fn(); await shot(id); } catch (e) { report[`${id}_${h}`] = { failed: String(e).split('\n')[0] }; } };
  const click = (sel) => page.locator(sel).first().click({ timeout: 4000 });
  const btn = (text, scope = page) => scope.getByRole('button', { name: text }).first().click({ timeout: 4000 });
  const nav = (text) => btn(text, page.locator('.bar-nav'));
  async function seed(pro, school = data.school) {
    await page.goto(base + '/seed');
    await page.evaluate(async ([pro, school]) => {
      for (const d of await indexedDB.databases()) await new Promise((r) => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = r; });
      const { createStore } = await import('/sim/store.js');
      const { createProStore } = await import('/sim/pro/store.js');
      await createStore().save(school, 'manual1');
      if (pro) await createProStore().save(pro);
    }, [pro, school]);
  }
  const open = async (q = 'continue') => { await page.goto(`${base}/pro.html?go=${q}`); await page.waitForSelector('.sx.pro'); await page.waitForTimeout(300); };

  await seed(null);
  await step('01_start-source', async () => { await open('new'); await page.waitForSelector('.sx-slot button:not([disabled])'); });
  await step('02_start-grads', async () => { await click('.sx-slot button:not([disabled])'); await btn('★ 強い順'); });
  await step('03_start-club', async () => { await btn('次へ ▶'); await click('.pro-club'); });
  await step('04_start-custom', async () => { await btn('✏ 自作'); });

  await seed(data.mid); await open();
  await step('10_home', async () => {});
  await step('11_gear', async () => { await click('.bar-gear'); });
  await step('12_saves', async () => { await btn('セーブ', page.locator('dialog[open]')); await page.waitForSelector('.sx-saves'); });
  await btn('閉じる', page.locator('.sx-saves'));
  await step('20_roster', async () => { await nav(/名簿|選手/); });
  await step('21_detail', async () => { await click('.pro-roster .pd-name'); });
  await page.keyboard.press('Escape');
  await step('30_tactics', async () => { await nav(/先発|戦術/); });
  if (await page.locator('.tactics-screen').count()) {
    for (const [i, tab] of ['スタイル', 'ポジショニング', '個人指示', 'プリセット'].entries()) {
      await step(`3${i + 1}_tactics-${tab}`, async () => {
        const show = page.getByRole('button', { name: /タブを表示/ });
        if (await show.count()) await show.first().click();
        await btn(tab, page.locator('.bar-tabs').first());
      });
    }
  } else {
    for (const [i, tab] of ['配置', '役割', '局面', '個人指示'].entries()) await step(`3${i + 1}_tactics-${tab}`, async () => { await btn(tab, page.locator('[aria-label="配置の編集"]')); });
  }
  await step('36_tactics-picker', async () => { const show = page.getByRole('button', { name: /タブを表示/ }); if (await show.count() === 0) await btn('スタメン', page.locator('.bar-tabs').first()); await click('.side-main .player-pin'); });
  await page.keyboard.press('Escape');
  await step('37_tactics-pin-detail', async () => { await btn('詳細', page.locator('.roster-picker')); });
  await page.keyboard.press('Escape');
  await step('40_table', async () => { await nav('順位'); });
  await step('45_cup', async () => { await nav('カップ'); });
  await step('50_records', async () => { await nav('記録'); });
  await step('15_match', async () => { await nav('ホーム'); await btn('試合を観戦 →'); await page.locator('.vs-intro').click({ timeout: 3000 }).catch(() => {}); await page.waitForSelector('.match-score', { timeout: 30000, state: 'attached' }); await page.waitForTimeout(1500); });

  await seed(data.fresh); await open();
  await step('51_records-empty', async () => { await nav('記録'); });
  await step('46_cup-fresh', async () => { await nav('カップ'); });
  await step('16_home-fresh', async () => { await nav('ホーム'); });

  await seed(data.end); await open();
  await step('60_home-end', async () => {});
  await step('61_off-summary', async () => { await btn('総括へ →'); });
  await step('62_off-contracts', async () => { await btn('オフへ ▶'); });
  await step('63_off-join', async () => { const keep = page.locator('.pro-keep'); for (let i = 0; i < Math.min(3, await keep.count()); i++) await keep.nth(i).click(); await btn('次へ ▶'); });
  await step('64_off-join-grads', async () => { await btn('🎓 卒業生'); await btn('探す'); await page.waitForSelector('.sx-slot button:not([disabled])'); await click('.sx-slot button:not([disabled])'); });
  await context.close();
}
await browser.close(); server.close();
await writeFile(`${out}/report.json`, JSON.stringify({ report, errors }, null, 1));
for (const [k, v] of Object.entries(report)) console.log(k, v.failed ? `失敗 ${v.failed}` : `小${v.small.length} 切${v.cut.length} 外${v.outside.length}${v.docOverflow ? ' 横スクロール' : ''}`);
console.log('例外', errors.slice(0, 5));
