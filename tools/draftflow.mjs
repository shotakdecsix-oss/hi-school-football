// 戦術の下書き保持の通し試験と撮影（ヘッドレス Chrome。手動。2026-12-10）。
//   node tools/draftflow.mjs [出力フォルダ]
// 戦術を編集→他の画面を往復しても残る・未保存の印→試合へ進むと確認（戻る）→日付を進めると確認（破棄して進む）→編集→帯の「枠1に保存」で確定→新規（フォーメーション・お手本・自分の枠）→枠に保存、を確かめる。
// 844×390 と 667×375 で、未保存の印と確認の表示を撮り、見える字数・はみ出しを数える。
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright-core'); } catch { try { pw = await import('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); } }
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const [out = '/tmp/draftflow'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/json' };
const server = createServer(async (req, res) => {
  const file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try { if (!file.startsWith(root + sep)) throw new Error(); const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch());
const count = () => { // 見える字数（空白を除く。閉じた details の中は数えない）と横のはみ出し
  const W = innerWidth, H = innerHeight; let n = 0;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t; (t = w.nextNode());) {
    const s = t.nodeValue.replace(/\s/g, ''); if (!s) continue;
    const e = t.parentElement; if (!e || e.closest('script,style')) continue;
    const d = e.closest('details:not([open])'); if (d && !e.closest('summary')?.parentElement?.isSameNode(d)) continue;
    const dl = e.closest('dialog'); if (document.querySelector('dialog[open]') && !dl?.open) continue; // 確認が開いているときは確認の中だけ
    const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const r = document.createRange(); r.selectNodeContents(t);
    for (const b of r.getClientRects()) if (b.width > 0 && b.bottom > 0 && b.top < H && b.right > 0 && b.left < W) { n += [...s].reduce((k, c) => k + (/\p{Extended_Pictographic}/u.test(c) ? 2 : 1), 0); break; }
  }
  const over = [...document.querySelectorAll('button, dialog, nav')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map((e) => e.textContent.trim().slice(0, 10));
  return { chars: n, over };
};
const fails = [], ok = (c, m) => { if (!c) fails.push(m); console.log(c ? 'ok' : 'NG', m); };
const result = {};
try {
  for (const [W, H] of [[844, 390], [667, 375], [390, 797]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, serviceWorkers: 'block' });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}/game.html`); await page.waitForTimeout(1200);
    await page.evaluate(async () => {
      const { createStore } = await import('/sim/store.js'); const { newSeasonState } = await import('/sim/session.js');
      await createStore().save(newSeasonState(20261115), 'manual1');
    });
    await page.reload(); await page.waitForTimeout(1200);
    const entry = page.getByRole('button', { name: 'モード選択へ' }); if (await entry.count()) { await entry.click(); await page.waitForTimeout(600); }
    await page.getByRole('group', { name: '高校監督の開始' }).getByRole('button', { name: '読み込む' }).click(); await page.getByText('スロット 1').click();
    await page.getByRole('button', { name: '選んだスロットから再開' }).click(); await page.waitForTimeout(1500);
    const nav = (n) => page.locator('nav.bar-nav button', { hasText: n });
    const navMark = () => nav('戦術').locator('.unsaved-mark').count();
    const band = () => page.locator('.edit-band');
    const saveBtn = () => band().locator('button.primary');
    const saved = () => page.evaluate(async () => { const { createStore } = await import('/sim/store.js'); const s = (await createStore().peek('manual1')).state; return s ? JSON.stringify([s.club.tactics, s.club.lineup]) : ''; });
    const shot = async (n) => { await page.screenshot({ path: `${out}/${n}_${W}x${H}.png` }); result[`${n} ${W}`] = (await page.evaluate(count)).chars; };
    const tabTo = async (n) => { const t = page.locator('.bar-tabs button', { hasText: n }); if (!await t.count()) await page.locator('.fold-toggle').click(); await t.click(); await page.waitForTimeout(200); };
    const shelf = async (id) => { await page.locator(`.book-shelves [data-shelf=${id}]`).click(); await page.waitForTimeout(200); };
    const book = async (id = 'own') => { await tabTo('戦術帳'); if (await page.locator('.book-shelves').count()) await shelf(id); };
    const closeAsk = async () => { if (await page.locator('dialog[open]').count()) { await page.locator('dialog[open]').getByRole('button', { name: '続ける' }).click(); await page.waitForTimeout(800); } };
    const pressedStyle = () => page.locator('.style-grid button[aria-pressed=true] b').allInnerTexts();
    await nav('戦術').click(); await page.waitForTimeout(300);
    ok(await navMark() === 0, `${W} 開いた直後は未保存の印なし`);
    await tabTo('スタイル');
    const before = await pressedStyle();
    const target = page.locator('.style-grid button[aria-pressed=false]').first(), name = await target.locator('b').innerText();
    await target.click(); await page.waitForTimeout(200);
    ok(await navMark() === 1, `${W} 編集すると戦術のナビに未保存の印`);
    ok(/変更あり/.test(await band().innerText()) && await saveBtn().innerText() === '枠1に保存', `${W} 帯に「変更あり」と「枠1に保存」`);
    await page.screenshot({ path: `${out}/draft_mark_${W}x${H}.png` }); result[`mark ${W}x${H}`] = await page.evaluate(count);
    await nav('選手').click(); await page.waitForTimeout(300); await nav('ホーム').click(); await page.waitForTimeout(300); await nav('戦術').click(); await page.waitForTimeout(300);
    await tabTo('スタイル');
    ok((await pressedStyle()).includes(name) && await navMark() === 1, `${W} 他の画面を往復しても下書きが残る（${before.join('')}→${name}）`);
    // 試合へ: 確認が出る → 戻る
    await nav('試合').click(); await page.waitForTimeout(300);
    const dlg = page.locator('dialog[open]');
    ok(await dlg.count() === 1 && /未保存/.test(await dlg.innerText()), `${W} 試合へ進むと確認が出る`);
    await page.screenshot({ path: `${out}/draft_ask_${W}x${H}.png` }); result[`ask ${W}x${H}`] = await page.evaluate(count);
    await dlg.getByRole('button', { name: '戻る' }).click(); await page.waitForTimeout(300);
    ok(await page.locator('.tactics-screen').count() === 1 && await navMark() === 1, `${W} 戻ると戦術のまま・下書きも残る`);
    // 日付を進める: 確認 → 破棄して進む
    const day = await page.locator('.bar-date strong').innerText();
    await page.locator('button', { hasText: /1日進める/ }).click(); await page.waitForTimeout(300);
    ok(await page.locator('dialog[open]').count() === 1, `${W} 日付を進めると確認が出る`);
    await page.locator('dialog[open]').getByRole('button', { name: '破棄して進む' }).click();
    for (let i = 0; i < 40 && (await page.locator('.bar-date strong').innerText()) === day; i++) await page.waitForTimeout(250); // 日の進行の演出を待つ
    await page.waitForTimeout(800);
    for (let i = 0; i < 4 && await page.locator('dialog[open]').count(); i++) { const later = page.locator('dialog[open]').getByRole('button', { name: /あとで|閉じる/ }).first(); if (!await later.count()) break; await later.click(); await page.waitForTimeout(500); }
    { const m = await navMark(), d2 = await page.locator(".bar-date strong").innerText(); ok(m === 0 && d2 !== day, `${W} 破棄して進むと印が消え、日付が進む（印${m} ${day}→${d2}）`); }
    await tabTo('スタイル');
    ok(!(await pressedStyle()).includes(name) || before.includes(name), `${W} 破棄すると保存済みの戦術に戻る`);
    // 編集 → 枠1に保存
    const t2 = page.locator('.style-grid button[aria-pressed=false]').first(), n2 = await t2.locator('b').innerText();
    await t2.click(); await page.waitForTimeout(200);
    await saveBtn().click(); await page.waitForTimeout(800);
    if (await page.locator('dialog[open]').count()) { await page.locator('dialog[open]').getByRole('button', { name: '続ける' }).click(); await page.waitForTimeout(800); }
    ok(await navMark() === 0 && await saveBtn().count() === 0 && /保存済み/.test(await band().innerText()), `${W} 保存で印が消え、帯が「保存済み」`);
    await nav('ホーム').click(); await page.waitForTimeout(300); await nav('戦術').click(); await page.waitForTimeout(300);
    await tabTo('スタイル');
    ok((await pressedStyle()).includes(n2), `${W} 保存した戦術が確定している（${n2}）`);
    await nav('試合').click(); await page.waitForTimeout(300);
    ok(await page.locator('dialog[open]').count() === 0, `${W} 保存後は試合へ進んでも確認なし`);
    // 編集 → 試合へ → 保存して進む
    await nav('戦術').click(); await page.waitForTimeout(300); await tabTo('スタイル');
    const t3 = page.locator('.style-grid button[aria-pressed=false]').first(), n3 = await t3.locator('b').innerText(); await t3.click(); await page.waitForTimeout(200);
    await nav('試合').click(); await page.waitForTimeout(300);
    await page.locator('dialog[open]').getByRole('button', { name: '枠1に保存して進む' }).click(); await page.waitForTimeout(1200);
    if (await page.locator('dialog[open]').count()) { await page.locator('dialog[open]').getByRole('button', { name: '続ける' }).click(); await page.waitForTimeout(1000); }
    ok(await navMark() === 0 && await page.locator('.tactics-screen').count() === 0, `${W} 保存して進むと印が消え、試合の画面へ`);
    await nav('戦術').click(); await page.waitForTimeout(300); await tabTo('スタイル');
    ok((await pressedStyle()).includes(n3), `${W} 保存して進んだ戦術が確定している（${n3}）`);
    // 新規: 空き枠 → 何から作る？ → フォーメーション → 調整 → 枠に保存
    await book(); await shot('book_own');
    const base0 = await saved();
    await page.locator('.slot-cell').nth(3).click(); await page.waitForTimeout(200);
    ok(/何から作る/.test(await band().innerText()), `${W} 空き枠4で「何から作る？」`); await shot('band_from');
    await band().getByRole('button', { name: 'フォーメーション' }).click(); await page.waitForTimeout(200); await shot('book_formation');
    const inView = async (sel) => { const r = await page.locator(sel).first().boundingBox(); return !!r && r.y >= 0 && r.y + r.height <= H + 1; };
    if (W > H) ok(await page.locator('.book-cards .library-entry').count() >= 6 && await inView('.book-shelves') && await inView('.book-cards .library-entry >> nth=5') && await inView('button.book-use'), `${W} 棚の切り替え・カード6枚・主ボタンがスクロールなし`);
    while (!await page.locator('.library-entry', { hasText: '4-2-3-1' }).count()) await page.getByRole('button', { name: '次へ' }).click();
    await page.locator('.library-entry', { hasText: '4-2-3-1' }).click(); await page.locator('button.book-use').click(); await page.waitForTimeout(400);
    ok(/新規[\s\S]*4-2-3-1[\s\S]*2 調整/.test(await band().innerText()) && await saveBtn().innerText() === '枠に保存', `${W} 新規の帯`);
    ok(await saved() === base0, `${W} 枠を押し、元を選んだだけではセーブは変わらない`); await shot('band_new_lineup');
    for (const t of ['スタイル', 'ポジショニング', 'セットプレー', '個人指示']) { await tabTo(t); ok(/新規/.test(await band().innerText()) && await page.locator('.tactics-screen button.primary:visible').count() === 1, `${W} ${t}: 帯は同じで保存は1つ`); await shot('band_new_' + t); if (t === 'ポジショニング') console.log('zone', JSON.stringify(await page.locator('.zone-side').evaluate((e) => [e.clientHeight, e.scrollHeight, getComputedStyle(e).overflowY]))); }
    await saveBtn().click(); await page.waitForTimeout(300); await shot('dest_new');
    ok(await page.locator('.slot-panel button.primary').innerText() === '枠4に保存', `${W} 空き枠の入口からは枠4が先に選ばれる`);
    await page.locator('.slot-cell').nth(0).click(); await page.waitForTimeout(150);
    ok(/枠1『.*』を上書き/.test(await page.locator('.slot-panel button.primary').innerText()), `${W} 中身のある枠は「上書き」`);
    await page.locator('.slot-panel button.primary').click(); await page.waitForTimeout(150); await shot('dest_over');
    ok(/上書きする/.test(await page.locator('.slot-panel').innerText()) && await saved() === base0, `${W} 上書きは確認を1回出す`);
    await page.locator('.slot-panel').getByRole('button', { name: 'やめる' }).click();
    await page.locator('.slot-cell').nth(3).click(); await page.waitForTimeout(150);
    await page.locator('.slot-panel button.primary').click(); await page.waitForTimeout(800); await closeAsk();
    ok(/枠4[\s\S]*保存済み/.test(await band().innerText()), `${W} 保存すると札が「枠4」になる`); await shot('band_saved4');
    const t1 = JSON.parse(await saved())[0];
    ok(JSON.stringify(t1[0]) === JSON.stringify(JSON.parse(base0)[0][0]) && t1.some((t) => t.id === 'preset-4'), `${W} 枠4に入り、枠1は変わらない`);
    // 枠1を押すだけでは保存しない → 直す → 別の枠を押すと聞く
    const base1 = await saved();
    await page.locator('.slot-cell').nth(0).click(); await page.waitForTimeout(200);
    ok(/枠1[\s\S]*保存済み/.test(await band().innerText()) && await saved() === base1, `${W} 枠を押しただけでは保存しない`);
    await tabTo('スタイル'); await page.locator('.style-grid button[aria-pressed=false]').first().click(); await page.waitForTimeout(200); await shot('band_changed');
    await book(); await page.locator('.slot-cell').nth(3).click(); await page.waitForTimeout(200);
    ok(/変更は/.test(await band().innerText()), `${W} 変更を残して他の枠を押すと聞く`); await shot('band_ask');
    await band().getByRole('button', { name: '別の枠に保存' }).click(); await page.waitForTimeout(200); await shot('dest_other');
    await page.locator('.slot-panel').getByRole('button', { name: 'やめる' }).click(); await page.waitForTimeout(200);
    ok(/枠1[\s\S]*変更あり/.test(await band().innerText()) && await saved() === base1, `${W} やめると変更を持ったまま枠1に戻る`);
    await book(); await page.locator('.slot-cell').nth(3).click(); await band().getByRole('button', { name: '捨てる' }).click(); await page.waitForTimeout(200);
    ok(/枠4/.test(await band().innerText()) && await saved() === base1, `${W} 捨てて枠4へ`);
    // 試合で使う: 中身を変えずに試合用の枠だけが替わる
    await book(); await page.locator('.slot-cell').nth(3).click(); await page.waitForTimeout(200);
    const u0 = JSON.parse(await saved()), use = page.locator('.slot-panel button.slot-match');
    ok(u0[1].tactic === 'base', `${W} 枠4に保存しても試合用は枠1のまま`);
    await shot('use_button'); await use.click(); await page.waitForTimeout(800); await closeAsk();
    const u1 = JSON.parse(await saved());
    ok(u1[1].tactic === 'preset-4' && JSON.stringify(u0[0]) === JSON.stringify(u1[0]) && await use.count() === 0, `${W} 試合で使う: 中身は同じで試合用が枠4に替わる`);
    // 名前だけを変える
    await page.locator('.slot-panel').getByRole('button', { name: '名前' }).click();
    await page.getByLabel('戦術の名前').fill('速攻'); await shot('rename');
    await page.locator('.slot-panel').getByRole('button', { name: '決定' }).click(); await page.waitForTimeout(600);
    const r1 = JSON.parse(await saved());
    ok(r1[0].find((t) => t.id === 'preset-4').name === '速攻' && JSON.stringify(r1[0].map(({ name, ...t }) => t)) === JSON.stringify(u1[0].map(({ name, ...t }) => t)) && JSON.stringify(r1[1]) === JSON.stringify(u1[1]), `${W} 名前だけが変わる`);
    // 試合用でない枠で選手を入れ替える → 保存 → 離れるときに聞く
    await page.locator('.slot-cell').nth(0).click(); await page.waitForTimeout(200);
    const l0 = await saved();
    const swap = async () => {
      await tabTo('スタメン');
      await page.getByRole('button', { name: '選手を入れ替える' }).click();
      await page.locator('.side-main .player-pin').nth(1).click(); await page.locator('.side-main .player-pin').nth(2).click();
      await page.getByRole('button', { name: '入れ替えを終える' }).click(); await page.waitForTimeout(200);
    };
    await swap();
    await saveBtn().click(); await page.waitForTimeout(800); await closeAsk();
    const l1 = JSON.parse(await saved());
    ok(JSON.stringify(l1[1]) === JSON.stringify(JSON.parse(l0)[1]) && /並びは未反映/.test(await band().innerText()) && await navMark() === 1, `${W} 試合用でない枠に保存: 並びは変えず「未反映」`); await shot('band_lineup_wait');
    await book(); await page.locator('.slot-cell').nth(3).click(); await page.waitForTimeout(200);
    ok(/並びは？[\s\S]*試合で使う[\s\S]*捨てる[\s\S]*戻る/.test(await band().innerText()), `${W} 離れるときは「試合で使う／捨てる／戻る」`); await shot('band_lineup_ask');
    await band().getByRole('button', { name: '戻る' }).click();
    await nav('試合').click(); await page.waitForTimeout(300); await shot('gate_lineup');
    await page.locator('dialog[open]').getByRole('button', { name: '試合で使う' }).click(); await page.waitForTimeout(1000); await closeAsk();
    const l2 = JSON.parse(await saved());
    ok(l2[1].tactic === 'base' && l2[1].starters[1] !== JSON.parse(l0)[1].starters[1] && await navMark() === 0, `${W} 試合で使うで枠と並びが決まる`);
    await page.locator('.bar-tabs button', { hasText: 'スタメン' }).click(); await page.waitForTimeout(300); await shot('prematch');
    const chips = page.locator('.prematch-presets button');
    if (W > H) {
      ok(await chips.count() >= 2 && await chips.first().isVisible(), `${W} 試合前: この試合の札が「おまかせ・他」の外`);
      await chips.nth(1).click(); await page.waitForTimeout(200);
      ok(await chips.nth(1).getAttribute('aria-pressed') === 'true' && await saved() === JSON.stringify(l2), `${W} 札を押すと下書きだけが替わる`); await shot('prematch_pressed');
    }
    await nav('戦術').click(); await page.waitForTimeout(300);
    // お手本・別のセーブの棚
    await book('classic'); await shot('book_classic');
    ok(await page.locator('.book-cards .library-entry').count() === 6, `${W} お手本は1ページ6つ`);
    await page.getByRole('button', { name: 'くわしく' }).click(); await page.waitForTimeout(200); await shot('book_classic_detail');
    await shelf('device'); await page.getByRole('button', { name: '今の戦術を持ち出す' }).click(); await page.getByLabel('戦術の名前').fill('持ち出し'); await shot('book_export');
    await page.getByRole('button', { name: '保存', exact: true }).click(); await page.waitForTimeout(600); await shot('book_device');
    ok(await page.locator('.library-entry', { hasText: '持ち出し' }).count() === 1, `${W} 別のセーブに持ち出す`);
    await shelf('own'); await page.locator('.slot-cell').nth(3).click(); await page.waitForTimeout(200);
    const base2 = await saved();
    // 元 = 自分の枠・お手本。新規のまま試合へ → 枠に保存を開く
    await page.locator('.slot-panel').getByRole('button', { name: '元に作る' }).click(); await page.waitForTimeout(300);
    ok(/新規[\s\S]*元 枠4/.test(await band().innerText()), `${W} 元に作る: 元 枠4`); await shot('band_from_slot');
    await book('classic'); await page.locator('button.book-use').click(); await page.waitForTimeout(400);
    ok(/新規/.test(await band().innerText()) && await saved() === base2, `${W} お手本を元にしてもセーブは変わらない`); await shot('band_new_classic');
    await nav('試合').click(); await page.waitForTimeout(300); await shot('gate_new');
    await page.locator('dialog[open]').getByRole('button', { name: '枠に保存' }).click(); await page.waitForTimeout(500);
    ok(/どの枠に保存/.test(await page.locator('.slot-grid').innerText()), `${W} 新規の「枠に保存」は枠を選ぶ画面を開く`);
    await page.locator('.slot-panel button.primary').click(); await page.waitForTimeout(800); await closeAsk();
    ok(await navMark() === 0, `${W} 保存すると印が消える`);
    ok(!errors.length, `${W} 画面のエラーなし ${errors.slice(0, 2).join(' / ')}`);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(result));
console.log(fails.length ? `NG ${fails.length}` : 'PASS draftflow');
process.exitCode = fails.length ? 1 : 0;
