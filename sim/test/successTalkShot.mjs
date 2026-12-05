// 面談の画面の確認（ヘッドレス Chrome・横 844×390）。手動用（run.js には入れない）。
//   PLAYWRIGHT=/opt/npm-tools/node_modules/playwright-core/index.mjs node sim/test/successTalkShot.mjs <出力フォルダ>
// 状態を直接作って端末の保存に入れ、「続きから」→ 面談のカード → 応じ方を1回押す → 結果 → つづける、を確かめ、各画面の写真を撮る。
// 確かめること: ①カードと応じ方のボタンが全部、横844×390 の中に見えている（スクロールなし）②応じ方を1回押すだけで決まる ③「あとで」も1回で進む ④保存に記録が入る
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newSuccess, advanceWeek, prepareMatch, talkOffer } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { serialize } from '../success/save.js';
import { ENGINE_VERSION } from '../../engine/consts.js';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
const root = resolve(fileURLToPath(new URL('../../', import.meta.url))), out = resolve(process.argv[2] ?? '.');
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;

function week(s) {
  const p = prepareMatch(s);
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1], hero: { status: 'start', min: 90, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }).state;
}
// 「出番が続かない」の話題が既定の確率でも届く状態（種を探す）。topic: 'minutes'
function crafted(topic) {
  for (let seed = 1; seed < 400; seed++) {
    let s = newSuccess(seed); s = joinClub(s, s.offers.at(-1).id);
    while (s.round < 10) s = week(s);
    s.hero.play.cond.concerns.playingTime = 40; s.hero.eval = 50;
    if (talkOffer(s)?.topic === topic) return s;
  }
  throw new Error('届く状態が見つからない');
}
const browser = await chromium.launch({ channel: 'chrome' });
const results = [], problems = [];
try {
  for (const choice of ['challenge', 'later']) {
    const state = crafted('minutes'), page = await browser.newPage({ viewport: { width: 844, height: 390 } }), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}/success.html`, { waitUntil: 'networkidle' });
    await page.evaluate(async (text) => { const { deserialize } = await import('/sim/success/save.js'); const { createSuccessStore } = await import('/sim/success/store.js'); await createSuccessStore().save(deserialize(text)); }, serialize(state));
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /続きから/ }).click();
    await page.waitForSelector('.sx-talk');
    const fits = async (label) => {
      const m = await page.evaluate(() => {
        const vw = innerWidth, vh = innerHeight, boxes = [...document.querySelectorAll('.sx-talk, .sx-talk button')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim().slice(0, 14), l: r.left, t0: r.top, r: r.right, b: r.bottom }; });
        return { vw, vh, scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight], boxes };
      });
      const off = m.boxes.filter((b) => b.l < 0 || b.t0 < 0 || b.r > m.vw || b.b > m.vh);
      if (off.length || m.scroll[0] > m.vw || m.scroll[1] > m.vh) problems.push(`${choice}/${label}: はみ出し ${JSON.stringify(off)} scroll=${m.scroll}`);
      return m;
    };
    await fits('選ぶ前'); await page.screenshot({ path: `${out}/talk_${choice}_1_offer.png` });
    const label = choice === 'later' ? /あとで/ : /課題をもらう/;
    await page.getByRole('button', { name: label }).click(); // 1手
    if (choice === 'later') { await page.waitForSelector('.sx-two, .sx-tabs', { timeout: 5000 }); if (await page.locator('.sx-talk').count()) problems.push('later: カードが残っている'); }
    else { await page.waitForSelector('.sx-talk .sx-row .primary'); await fits('結果'); await page.screenshot({ path: `${out}/talk_${choice}_2_result.png` }); await page.getByRole('button', { name: 'つづける' }).click(); await page.waitForSelector('.sx-tabs'); }
    await page.screenshot({ path: `${out}/talk_${choice}_3_week.png` });
    const saved = await page.evaluate(async () => { const { createSuccessStore } = await import('/sim/success/store.js'); const s = await createSuccessStore().latest(); return s.state.hero.talk; });
    if (!saved?.log?.length || saved.log.at(-1)[3] !== choice) problems.push(`${choice}: 保存に記録が無い ${JSON.stringify(saved)}`);
    if (errors.length) problems.push(`${choice}: ページの例外 ${errors.join(' / ')}`);
    results.push({ choice, saved });
    await page.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(results));
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('OK 面談の画面: 横844×390 で収まり、応じ方は1回押すだけで決まり、保存に記録が入る');
