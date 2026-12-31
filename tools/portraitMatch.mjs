// 試合画面の縦画面（390×797）の確認。4モード × 試合前・中・終了後 × 最大・縮小（＋実況・スタッツを開いた最大表示）。
// 判定: ボタンが画面の外に出ない・ボタンが他のものに隠れない／重ならない・横スクロールが出ない・ピッチが幅いっぱい・PK の札が得点の札に重ならない。
// 使い方: node tools/portraitMatch.mjs [撮影の出力フォルダ] [--size 390x797] [--modes school,success,pro,national] [--root 配信するフォルダ]
//   環境変数 PLAYWRIGHT（playwright の場所）・CHROME（Chrome の実行ファイル）。横画面（--size 844x390）は撮るだけで判定しない。
import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const [W, H] = opt('size', '390x797').split('x').map(Number), modes = opt('modes', 'school,success,pro,national').split(',').filter((m) => ['school', 'success', 'pro', 'national'].includes(m));
const ROOT = resolve(opt('root', fileURLToPath(new URL('..', import.meta.url)))), SELF = resolve(fileURLToPath(new URL('.', import.meta.url)));
const outDir = args[0] || null, portrait = H > W;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const p = path === '/tools/portraitMatch.html' ? join(SELF, 'portraitMatch.html') : join(ROOT, path);
  if (!existsSync(p) || !statSync(p).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
if (outDir) mkdirSync(outDir, { recursive: true });
let bad = 0;
const fail = (where, list) => { if (list.length) { bad += list.length; console.log(`NG ${where}: ${list.join(' / ')}`); } else console.log(`ok ${where}`); };

// 画面内の判定（ブラウザ側）
function inspect() {
  const out = [], vw = innerWidth, vh = innerHeight, screen = document.querySelector('.match-screen');
  const name = (e) => (e.getAttribute('aria-label') || e.textContent.trim() || e.tagName).slice(0, 14);
  if (document.documentElement.scrollWidth > vw + 1 || screen.scrollWidth > vw + 1) out.push(`横スクロール ${Math.max(document.documentElement.scrollWidth, screen.scrollWidth)}px`);
  const seen = [];
  // 最大表示で実況・スタッツを開いている間は、その下の画面は覆われてよい（開いた欄と下の帯だけを見る）
  // 線を引く選択中は、引く面が下を覆う（選択欄と表示の操作だけを見る）
  const layer = screen.querySelector('.sx-drawlayer') ? '.sx-choice button, .pitch-controls button' : screen.classList.contains('side-open') ? '.match-side button, .match-side select, .match-bottom button' : 'button, select';
  for (const b of screen.querySelectorAll(layer)) {
    const r = b.getBoundingClientRect();
    if (!r.width || !r.height || b.closest('dialog, .bar-menu:not(.open)') || getComputedStyle(b).visibility === 'hidden') continue;
    // 縦に送れる欄の中で隠れているものは、送れば出るので数えない
    let box = null; for (let a = b.parentElement; a && a !== screen; a = a.parentElement) if (/(auto|scroll)/.test(getComputedStyle(a).overflowY) && a.scrollHeight > a.clientHeight + 1) { box = a.getBoundingClientRect(); break; }
    if (box && (r.top < box.top - 1 || r.bottom > box.bottom + 1)) continue;
    if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) { out.push(`画面の外「${name(b)}」`); continue; }
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (hit !== b && !b.contains(hit)) out.push(`隠れる「${name(b)}」← ${hit?.className?.baseVal ?? hit?.className ?? hit?.tagName}`);
    else for (const [o, s] of seen) if (Math.min(r.right, s.right) - Math.max(r.left, s.left) > 3 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 3) out.push(`重なる「${name(b)}」と「${name(o)}」`);
    seen.push([b, r]);
  }
  const pitch = screen.querySelector('.match-pitch')?.getBoundingClientRect();
  if (pitch?.width && pitch.width < vw * .9) out.push(`ピッチ幅 ${Math.round(pitch.width)}px`);
  const panel = screen.querySelector('.match-panel')?.getBoundingClientRect();
  if (panel?.height && panel.height < 90) out.push(`実況の欄の高さ ${Math.round(panel.height)}px`);
  return out;
}

for (const mode of modes) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H } }), errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  // 3D はソフトウェア描画だと遅いので 2D で見る（欄の並びは同じ）
  await page.addInitScript(() => { localStorage.setItem('hsf:ui:match.3d', 'false'); localStorage.setItem('hsf:ui:success.3d', 'false'); localStorage.setItem('hsf:ui:success.choice', 'true'); });
  const look = async (name) => {
    await page.waitForTimeout(350);
    if (outDir) writeFileSync(join(outDir, `${mode}_${name}.png`), await page.screenshot());
    if (portrait) fail(`${mode} ${name}`, await page.evaluate(inspect));
  };
  const click = (sel) => page.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().width); e?.click(); return !!e; }, sel);
  const size = async (small) => { // 最大 ⇔ 縮小
    const max = await page.evaluate(() => document.querySelector('.match-screen').classList.contains('pitch-max'));
    if (max !== small) return;
    if (!await click('.match-screen .pitch-full')) { // 試合中の最大表示は ☰ の中にある
      await click('.match-screen .bar-more'); await page.waitForTimeout(150);
      if (!await click('.match-screen .pitch-full')) throw new Error('最大⇔縮小のボタンが押せない');
    }
    await page.waitForTimeout(200);
    if (await page.evaluate(() => document.querySelector('.match-screen').classList.contains('pitch-max')) === small) throw new Error('最大⇔縮小が切り替わらない');
  };
  const side = async (name, label) => {
    if (!await click('.match-screen .bar-more')) return;
    const ok = await page.evaluate((t) => { const b = [...document.querySelectorAll('.match-screen .bar-menu.open button')].find((x) => x.textContent.includes(t)); b?.click(); return !!b; }, label);
    if (ok) { await look(name); await click('.match-screen .side-close'); } else await click('.match-screen .bar-more');
  };
  const phase = async (name) => {
    await size(false); await look(`${name}_最大`);
    await side(`${name}_最大_実況`, '実況'); await side(`${name}_最大_スタッツ`, 'スタッツ');
    await size(true); await look(`${name}_縮小`); await size(false);
  };
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/tools/portraitMatch.html?mode=${mode}`);
    await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 120000 });
    const e = await page.evaluate(() => window.__error); if (e) throw new Error(e);
    await page.waitForSelector('.match-screen .pitch-max-bar', { timeout: 120000 });
    await page.waitForTimeout(6000); // VS紹介
    await phase('前');
    await click('.pitch-max-bar .primary'); await page.waitForTimeout(2500); await click('.pitch-max-bar .primary'); // 進めて止める
    await phase('中');
    // PK の札の位置（実際の PK 戦を待たず、同じ形の見本を差し込む）
    await page.evaluate(() => { const d = document.createElement('div'); d.className = 'pk-board'; d.id = 'pkSample'; d.innerHTML = '<b>PK戦</b><div class="pk-row"><span class="pk-name">自校</span><span class="pk-marks">○×○○×</span><b class="pk-total">3</b></div><div class="pk-row"><span class="pk-name">相手</span><span class="pk-marks">○○×</span><b class="pk-total">2</b></div>'; document.querySelector('.match-pitch').append(d); });
    await page.waitForTimeout(100);
    if (portrait) fail(`${mode} PKの札`, await page.evaluate(() => {
      const a = document.querySelector('#pkSample').getBoundingClientRect(), b = document.querySelector('.match-hud .hud-score')?.getBoundingClientRect();
      return b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom ? ['得点の札に重なる'] : [];
    }));
    if (outDir) writeFileSync(join(outDir, `${mode}_PK.png`), await page.screenshot());
    await page.evaluate(() => document.querySelector('#pkSample').remove());
    if (mode === 'success') { // 決定的場面の選択（プレーする）。場面が来るまで進める
      for (let i = 0; i < 180 && !await page.$('.sx-choice'); i++) {
        await page.evaluate(() => { const b = document.querySelector('.pitch-max-bar .primary'); if (b && /再開|開始/.test(b.textContent)) b.click(); });
        await page.waitForTimeout(500);
      }
      if (await page.$('.sx-choice')) await look('決定的場面'); else console.log('未確認 success 決定的場面が出なかった');
    }
    await page.evaluate(() => [...document.querySelectorAll('.sx-choice button')].find((b) => /おまかせ/.test(b.textContent))?.click());
    await page.waitForTimeout(1500);
    if (mode === 'success') { // プレーするのままだと次の場面で計算が止まるので「見る」にする
      await click('.match-screen .bar-more');
      await page.evaluate(() => [...document.querySelectorAll('.bar-menu button')].find((b) => b.textContent === '見るに切替')?.click());
      await page.waitForTimeout(1500);
    }
    // 終了まで: 指定分（最後の分）まで計算してから、残りを進める
    await size(false);
    if (await click('.pitch-max-bar .bar-finish')) { await page.waitForTimeout(200); await click('.pitch-max-bar .bar-finish'); await page.waitForTimeout(6000); }
    await size(true);
    for (let i = 0; i < 60; i++) {
      const st = await page.evaluate(() => {
        const s = document.querySelector('.match-screen'), t = s.querySelector('.match-bottom').textContent;
        if (/試合後レポートへ|結果を保存|次へ|試合終了/.test(t)) return 'done';
        const choice = s.querySelector('.sx-choice'); if (choice) { [...choice.querySelectorAll('button')].find((b) => /おまかせ|任せ/.test(b.textContent))?.click(); return 'choice'; }
        const find = (re) => [...s.querySelectorAll('.match-bottom button')].find((b) => re.test(b.textContent) && !b.disabled);
        const end = find(/終了まで計算/); if (end) { end.click(); [...s.querySelectorAll('dialog[open] button.primary')].at(-1)?.click(); return 'end'; }
        const calc = find(/指定分まで計算/);
        if (calc) { calc.click(); const sel = s.querySelector('dialog[open] select'); if (sel) { sel.value = sel.options[sel.options.length - 1].value; sel.form.requestSubmit(); return 'calc'; } }
        const speed = s.querySelector('select[aria-label="再生速度"]');
        if (speed && speed.value !== speed.options[speed.options.length - 1].value) { speed.value = speed.options[speed.options.length - 1].value; speed.dispatchEvent(new Event('change', { bubbles: true })); }
        find(/再開|開始/)?.click(); return 'run';
      });
      if (st === 'done') break;
      await page.waitForTimeout(2500);
    }
    await page.waitForTimeout(6000); // 終了の演出
    if (!await page.evaluate(() => /試合後レポートへ|結果を保存|次へ|試合終了/.test(document.querySelector('.match-screen .match-bottom').textContent))) console.log(`未確認 ${mode} 終了まで進まなかった`);
    else await phase('後');
  } catch (e) { bad++; console.log(`NG ${mode}: ${e.message} // ${(await page.innerText('body').catch(() => '')).slice(0, 300)}`); }
  if (errs.length) { bad++; console.log(`NG ${mode} 例外: ${errs.slice(0, 3).join(' / ')}`); }
  await browser.close();
}
if (portrait) { // 2列のカード（.sx-two）: 中身が画面より長くても、次のカードが上に重ならない（本番の CSS に、長い中身の見本）
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  for (const file of ['success', 'pro', 'national']) {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const css = [...readFileSync(join(ROOT, `${file}.html`), 'utf8').matchAll(/rel="stylesheet" href="([^"]+)"/g)].map((m) => `<link rel="stylesheet" href="/${m[1]}">`).join('');
    const card = `<section class="card">${'<p>説明の行</p>'.repeat(30)}</section>`;
    await page.route('**/cards.html', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">${css}<div id="app"><main class="sx"><div class="sx-body sx-two">${card}${card}</div></main></div>` }));
    await page.goto(`http://127.0.0.1:${server.address().port}/cards.html`, { waitUntil: 'load' });
    fail(`${file} カード`, await page.evaluate(() => {
      const [a, b] = document.querySelectorAll('.sx-two > section'), last = a.lastElementChild.getBoundingClientRect().bottom;
      return last > b.getBoundingClientRect().top + 1 ? [`上のカードの中身が下のカードに隠れる ${Math.round(last - b.getBoundingClientRect().top)}px`] : [];
    }));
    await page.close();
  }
  await browser.close();
}
server.close();
console.log(portrait ? `指摘 ${bad}件` : '撮影のみ');
process.exit(bad ? 1 : 0);
