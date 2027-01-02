// 実際の3画面を開き、セーブとJリーグの取り消しをブラウザで確認する。
// node sim/test/tacticsLibraryBrowser.mjs [画像出力先]（playwright-core と Chrome が必要）
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const { NATIONAL_HISTORICAL_TACTICS } = await import('../../data/nationalHistoricalTactics.js');
const root = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const output = process.argv[2];
if (output) await mkdir(output, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://local').pathname;
  if (pathname === '/seed') { res.writeHead(200, { 'content-type': types['.html'] }); res.end('<!doctype html><title>戦術ライブラリ試験</title>'); return; }
  const file = resolve(root, '.' + decodeURIComponent(pathname));
  try {
    if (!file.startsWith(root + sep)) throw new Error('範囲外');
    const bytes = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(bytes);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = 'http://127.0.0.1:' + server.address().port;
const button = (page, name) => page.getByRole('button', { name, exact: true });
let browser;

async function seed(page) {
  await page.goto(base + '/seed');
  await page.evaluate(async () => {
    const { newGame } = await import('/sim/state.js');
    const { createStore } = await import('/sim/store.js');
    const { newPro } = await import('/sim/pro/state.js');
    const { createProStore } = await import('/sim/pro/store.js');
    const { newNational, setSquad } = await import('/sim/national/save.js');
    const { autoCall } = await import('/sim/national/squad.js');
    const { beginCycle } = await import('/sim/national/cycle.js');
    const { createNationalStore } = await import('/sim/national/store.js');
    const school = createStore(), pro = createProStore();
    const { baseSetup, saveBaseSetup } = await import('/sim/friendly.js');
    const game = newGame(81);
    await school.save(saveBaseSetup(game, baseSetup(game)), 'manual1');
    await pro.save(newPro(82, { clubName: 'ライブラリFC' }));
    const nt = newNational(83, { mode: 'history', managerName: '監督' });
    await createNationalStore().save(beginCycle(setSquad(nt, autoCall(nt.pool, 'friendly'), 'friendly')));
    const { createTacticsLibrary } = await import('/sim/tacticsLibrary.js');
    const { formationShape } = await import('/data/shape.js');
    const shape = formationShape('4-3-3');
    shape[9][0] += .02;
    await createTacticsLibrary().save('自由な配置', 'national', { formation: '4-3-3', shape, tactics: { line: 1 } });
  });
}

async function openPresetTab(page) {
  const screen = page.locator('.tactics-screen');
  await screen.waitFor();
  const show = screen.getByRole('button', { name: /タブを表示/ });
  if (await show.count()) await show.click();
  await screen.getByRole('button', { name: '戦術帳', exact: true }).click();
}
const shelf = (page, id) => page.locator(`.book-shelves [data-shelf=${id}]`).click();
// 札をページ送りしながら探して押す
async function pick(page, text) {
  const entry = page.locator('.library-entry').filter({ hasText: text });
  const prev = button(page, '前へ');
  while (await prev.count() && !await prev.isDisabled()) await prev.click();
  for (;;) {
    await page.locator('.library-entry').first().waitFor();
    if (await entry.count()) break;
    await button(page, '次へ').click();
  }
  await entry.first().click();
}
// 帯の保存。新規（枠あり）は「枠に保存」→ 選ばれている空き枠へ
async function saveDraft(page) {
  await page.locator('.edit-band button.primary').click();
  const dest = page.locator('.slot-panel[aria-label=保存先] button.primary');
  if (await dest.count()) await dest.click();
}
const bandSaved = page => page.locator('.edit-band .edit-state:not(.changed)').waitFor({ timeout: 8000 }).catch(async e => { await page.screenshot({ path: '/tmp/binb-lib-fail.png' }); throw e; });

async function openTactics(page, mode) {
  if (mode === 'school') {
    await page.goto(base + '/game.html');
    await button(page, 'モード選択へ').click();
    await button(page.getByRole('group', { name: '高校監督の開始' }), '続きから').click();
    const guideClose = page.locator('.guide-pop').getByRole('button', { name: '閉じる', exact: true });
    if (await guideClose.isVisible()) await guideClose.click();
    await button(page, '戦術').click();
  } else if (mode === 'pro') {
    await page.goto(base + '/pro.html?go=continue');
    await page.locator('.sx.pro .bar-nav').getByRole('button', { name: /戦術/ }).click();
  } else {
    await page.goto(base + '/national.html?go=continue');
    await button(page, '戦術').click();
  }
  await openPresetTab(page);
  await page.locator('.book-shelves').waitFor();
  assert.equal(await page.locator('.book-shelves [data-shelf=own]').count(), mode === 'pro' ? 0 : 1);
  assert.equal(await page.locator('.book-shelves [data-shelf=formation]').innerText(), 'フォーメーション 11');
}

async function screenshot(page, name) {
  if (output) await page.screenshot({ path: resolve(output, name + '.png') });
}
async function apply(page, name) {
  await shelf(page, 'device');
  await pick(page, name);
  await page.locator('button.book-use').click();
}

async function visibleCharacters(page) {
  return page.evaluate(() => {
    function countVisible(root, covered) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let count = 0;
      function visible(rect, parent) {
        if (!rect.width || !rect.height) return false;
        const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
        if (covered && x >= covered.left && x <= covered.right && y >= covered.top && y <= covered.bottom) return false;
        return parent.contains(document.elementFromPoint(x, y));
      }
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement.closest('select')) continue;
        for (let i = 0; i < node.length; i++) {
          if (/\s/.test(node.data[i])) continue;
          range.setStart(node, i); range.setEnd(node, i + 1);
          if (visible(range.getBoundingClientRect(), node.parentElement)) count++;
        }
      }
      for (const select of root.querySelectorAll('select')) {
        if (visible(select.getBoundingClientRect(), select)) count += [...select.selectedOptions].map(option => option.textContent).join('').replace(/\s/g, '').length;
      }
      return count;
    }
    const dialog = document.querySelector('dialog[open]');
    if (!dialog) return countVisible(document.body);
    const count = countVisible(dialog), covered = dialog.getBoundingClientRect();
    // 閉じる→開き直すで画面が一覧へ戻らないように、この間の close イベントは止める
    const block = event => event.stopImmediatePropagation();
    window.addEventListener('close', block, true);
    dialog.close();
    try { return count + countVisible(document.body, covered); }
    finally { dialog.showModal(); setTimeout(() => window.removeEventListener('close', block, true), 100); }
  });
}

async function captureHistorical(page, name, dimensions, takeScreenshot = true) {
  const count = await visibleCharacters(page);
  assert.ok(count <= 250, `${name} ${dimensions}: ${count}字`);
  console.log(`OK 歴代 ${name} ${dimensions}: ${count}字`);
  if (takeScreenshot) await screenshot(page, `history-${name}-${dimensions}`);
}

async function schoolOrNationalSave(page, mode) {
  const saved = () => page.evaluate(async target => {
    if (target === 'school') {
      const { createStore } = await import('/sim/store.js');
      const { state } = await createStore().load('manual1');
      return state.club.tactics.find(({ id }) => id === state.club.lineup.tactic);
    }
    const { createNationalStore } = await import('/sim/national/store.js');
    const { state } = await createNationalStore().latest();
    return state.tactics?.presets.find(({ id }) => id === state.tactics.lineup.tactic) ?? null;
  }, mode);
  const before = await saved();
  await apply(page, '自由な配置');
  assert.deepEqual(await saved(), before);
  await saveDraft(page);
  await bandSaved(page);
  // 枠に保存しただけでは試合用は変わらない（代表の未設定は、標準の基本戦術のまま）
  if (before) assert.deepEqual(await saved(), before);
  else assert.deepEqual([(await saved()).id, (await saved()).team.line], ['base', 0]);
  await page.locator('.slot-panel button.slot-match').click();
  if (mode === 'school') await button(page.getByRole('dialog', { name: '操作の確認' }), '続ける').click();
  await page.locator('small.slot-match').waitFor();
  const after = await saved();
  assert.equal(after.team.line, 1);
  assert.equal(after.shape.pos.length, 11);
  console.log('OK ' + mode + ': 自由配置を下書きに反映し、枠に保存して「試合で使う」で試合用になる');
}
async function slotUse(page) {
  const slot = n => page.getByRole('button', { name: new RegExp(`^枠${n} `) });
  const band = page.locator('.edit-band');
  await openPresetTab(page);
  await slot(5).click();
  await band.getByRole('button', { name: '自分の枠' }).click();
  await slot(1).click();
  await band.getByText('元 枠1').waitFor();
  await openPresetTab(page);
  await band.getByRole('button', { name: '枠に保存' }).click();
  await page.getByLabel('戦術の名前').fill('試験戦術');
  await button(page, '枠5に保存').click();
  const confirm = page.getByRole('dialog', { name: '操作の確認' });
  if (await confirm.isVisible()) await button(confirm, '続ける').click();
  await page.getByText('枠5に保存しました', { exact: true }).waitFor().catch(() => {});
  await bandSaved(page);
  await slot(1).click();
  assert.equal(await band.locator('.edit-tag').innerText(), '枠1');
  console.log('OK 自分の枠を元に空き枠へ保存・枠を開く');
}
async function proCancel(page, dimensions) {
  const setup = () => page.evaluate(async () => {
    const { createProStore } = await import('/sim/pro/store.js');
    const store = createProStore();
    return { setup: (await store.latest()).state.setup, slots: (await store.list()).map(({ id, revision }) => ({ id, revision })) };
  });
  // B291: Jの戦術は高校と同じ画面。先発はピッチの札、指示はスタイル、共用プリセットはプリセットのタブ。
  const tab = async name => {
    const show = page.getByRole('button', { name: /タブを表示/ });
    if (await show.count()) await show.click();
    await page.locator('.tactics-screen > .bar-tabs').getByRole('button', { name, exact: true }).click();
  };
  const pins = page.locator('.side-main .player-pin');
  const formation = page.locator('select[aria-label="フォメ"]');
  const line = page.getByLabel('ライン高さ', { exact: true });
  const defense = async () => { await tab('スタイル'); await button(page.locator('.compact-tactics'), '守備').click(); };
  const lineupText = async () => { await tab('スタメン'); return pins.allTextContents(); };
  const applyShared = async () => { await tab('戦術帳'); await apply(page, '自由な配置'); };
  const before = await setup(), lineup = await lineupText();
  await defense();
  const initialLine = await line.inputValue();
  await applyShared();
  await page.locator('.edit-band-new').waitFor();
  await tab('戦術帳'); // 反映のあとはスタメン（選手の札が多い）なので、棚の画面で字数を見る
  assert.ok(await visibleCharacters(page) <= 250, 'Jリーグの下書き画面が250字を超えています');
  await screenshot(page, 'pro-draft-' + dimensions);
  await lineupText();
  assert.equal(await formation.inputValue(), '4-3-2-1'); // 自由な配置は実際の形を出す
  await screenshot(page, 'pro-draft-lineup-' + dimensions);
  await formation.selectOption('4-2-3-1');
  await button(page, '選手を入れ替える').click();
  await pins.nth(1).click();
  await pins.nth(2).click();
  await button(page, '選手を入れ替える').or(button(page, '入れ替えを終える')).first().click();
  await defense();
  assert.equal(await line.inputValue(), '1');
  await line.selectOption('-1');
  assert.notDeepEqual(await lineupText(), lineup);
  assert.deepEqual(await setup(), before);
  await button(page, '取り消す').click();
  assert.equal(await formation.inputValue(), before.setup.formation);
  assert.deepEqual(await lineupText(), lineup);
  await defense();
  assert.equal(await line.inputValue(), initialLine);
  assert.deepEqual(await setup(), before);
  const marks = page.locator('.bar-nav .unsaved-mark');
  assert.equal(await marks.count(), 0);

  await applyShared();
  await saveDraft(page);
  await button(page, '取り消す').waitFor({ state: 'hidden' });
  const after = await setup();
  assert.equal(after.setup.tactics.line, 1);
  assert.equal(await page.evaluate(async () => {
    const { createProStore } = await import('/sim/pro/store.js');
    const { prepareMatch } = await import('/sim/pro/match.js');
    return prepareMatch((await createProStore().latest()).state).input.teams[0].tactics.line;
  }), 1);
  assert.deepEqual(after.setup.starters, before.setup.starters);
  assert.deepEqual(after.setup.bench, before.setup.bench);
  assert.equal(after.setup.formation, '4-3-3'); // 呼び出した共用プリセットの配置
  assert.equal(after.setup.shape.length, 11);
  // 高校と同じ保存方式。変更だけではセーブへ書かず、タブを移っても下書きが残る
  const nav = name => page.locator('nav.bar-nav').getByRole('button', { name: new RegExp('^' + name) });
  const openTactics = async () => { await nav('戦術').click(); await defense(); };
  const dialog = page.getByRole('dialog', { name: '操作の確認' });
  const saved = await setup();
  await defense();
  await line.selectOption('-0.5');
  await marks.waitFor();
  await nav('ホーム').click();
  await openTactics();
  assert.equal(await line.inputValue(), '-0.5');
  assert.deepEqual(await setup(), saved);
  // 未保存のまま試合へ: 戻る → 破棄して進む
  await nav('ホーム').click();
  const skip = page.getByRole('button', { name: '結果', exact: true }).first();
  await skip.click();
  await dialog.waitFor();
  for (const b of await dialog.getByRole('button').all()) assert.ok((await b.boundingBox()).height >= 44);
  await screenshot(page, 'pro-gate-' + dimensions);
  await button(dialog, '戻る').click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await marks.count(), 1);
  assert.deepEqual(await setup(), saved);
  // 保存して進む: セーブへ書いてから試合を始める
  await skip.click();
  await button(dialog, '今の戦術に保存して進む').click();
  await page.waitForFunction(async () => {
    const { createProStore } = await import('/sim/pro/store.js');
    return (await createProStore().latest()).state.setup.tactics.line === -.5;
  });
  await page.locator('main.screen-match').waitFor();
  console.log('OK Jリーグ: 下書き・取り消し・今の戦術に保存・未保存の確認 ' + dimensions);
}

// 戦術帳だけを単体で開く（端末保存が無い・読めない場合と、歴代の代表の棚）
async function mountBook(page, storage) {
  await page.goto(base + '/seed');
  await page.evaluate(async how => {
    for (const href of ['/ui/game.css', '/ui/coach.css']) await new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = href; css.onload = resolve; css.onerror = reject;
      document.head.append(css);
    });
    Object.defineProperty(globalThis, 'indexedDB', { value: how === 'missing' ? undefined : { open() { throw new Error('端末保存の読み込みに失敗'); } } });
    const { h, render, useState } = await import('/ui/vendor/preact-htm.js');
    const { TacticsBook } = await import('/ui/tacticsLibrary.js');
    const { NATIONAL_HISTORICAL_TACTICS } = await import('/data/nationalHistoricalTactics.js');
    const setup = { formation: '4-4-2', tactics: { line: 1 } };
    function App() {
      const [shelf, setShelf] = useState('classic');
      return h(TacticsBook, { mode: 'national', setup, shelf, onShelf: setShelf, history: NATIONAL_HISTORICAL_TACTICS,
        fromFormation: base => base, onUse: make => { document.body.dataset.line = make(setup).setup.tactics.line; } });
    }
    render(h(App), document.body);
  }, storage);
}
async function storageFailure(browser, how) {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  await mountBook(page, how);
  await shelf(page, 'device');
  await page.getByRole('alert').filter({ hasText: how === 'missing' ? 'この端末では使えません' : '読み込みに失敗' }).waitFor();
  if (how === 'missing') assert.equal(await button(page, '今の戦術を持ち出す').isDisabled(), true);
  await shelf(page, 'classic');
  await pick(page, '2002');
  await page.locator('button.book-use').click();
  assert.equal(await page.locator('body').getAttribute('data-line'), '0.5');
  await page.close();
  console.log('OK IndexedDB が使えなくてもお手本は選べる: ' + how);
}

async function historicalNational(page, dimensions) {
  const saved = () => page.evaluate(async () => {
    const { createNationalStore } = await import('/sim/national/store.js');
    return (await createNationalStore().latest()).state.tactics;
  });
  const before = await saved();
  for (const year of [1998, 2010, 2022]) {
    await shelf(page, 'classic');
    await button(page, '歴代代表').click();
    await pick(page, String(year));
    await captureHistorical(page, `list-${year}`, dimensions);
    await button(page, 'くわしく').click();
    await page.getByRole('img', { name: /6局面の立ち位置/ }).waitFor();
    await page.getByText(/役割・6局面の配置もこの大会のものになります/).waitFor();
    await screenshot(page, `history-detail-${year}-${dimensions}`);
    await button(page, '一覧へ').click();
  }
  assert.deepEqual(await saved(), before);
  for (const year of [1998, 2006, 2022]) {
    const entry = NATIONAL_HISTORICAL_TACTICS.find(item => item.year === year);
    const current = await saved();
    await shelf(page, 'classic');
    await button(page, '歴代代表').click();
    await pick(page, String(year));
    await page.locator('button.book-use').click();
    assert.deepEqual(await saved(), current);
    await openPresetTab(page);
    await captureHistorical(page, `applied-${year}`, dimensions);
    await saveDraft(page);
    await bandSaved(page);
    await page.locator('.slot-panel button.slot-match').click();
    await page.locator('small.slot-match').waitFor();
    const after = await saved();
    const preset = after.presets.find(({ id }) => id === after.lineup.tactic);
    assert.deepEqual(preset.team, entry.tactics);
    if (entry.shape) assert.deepEqual(preset.shape.pos, entry.shape);
    else assert.equal(preset.shape.def, entry.formation);
    assert.deepEqual(preset.zones, entry.zones);
    await openTactics(page, 'national');
    assert.deepEqual(await saved(), after);
  }
  console.log(`OK 日本代表: 歴代の戦術の反映、枠に保存して試合で使う、再読込 ${dimensions}`);
}
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  await storageFailure(browser, 'missing');
  await storageFailure(browser, 'broken');
  for (const [width, height] of [[844, 390], [667, 375]]) {
    const dimensions = width + 'x' + height;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await seed(page);
    for (const mode of ['school', 'pro', 'national']) {
      await openTactics(page, mode);
      const count = await visibleCharacters(page);
      assert.ok(count <= 250, mode + ' ' + dimensions + ' ' + count + '字');
      console.log(mode + ' ' + dimensions + ': ' + count + '字');
      await screenshot(page, mode + '-' + dimensions);
      await shelf(page, 'device');
      await button(page, '今の戦術を持ち出す').click();
      await page.getByLabel('戦術の名前').fill('戦術 ' + mode);
      await button(page, '保存').click();
      await page.getByText('持ち出しました', { exact: true }).waitFor();
      if (mode === 'pro') await proCancel(page, dimensions);
      else { await schoolOrNationalSave(page, mode); if (mode === 'school') await slotUse(page); }
      if (mode === 'national') await historicalNational(page, dimensions);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
  const portrait = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' });
  await seed(portrait);
  await openTactics(portrait, 'school');
  await screenshot(portrait, 'school-390x844');
  await portrait.close();
} finally {
  await browser?.close();
  server.close();
}
