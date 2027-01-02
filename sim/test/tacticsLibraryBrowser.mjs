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
    await school.save(newGame(81), 'manual1');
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
  await screen.getByRole('button', { name: 'プリセット', exact: true }).click();
}
// 帯の保存。新規（枠あり）は「枠に保存」→ 選ばれている空き枠へ
async function saveDraft(page) {
  await page.locator('.edit-band button.primary').click();
  const dest = page.locator('.slot-panel[aria-label=保存先] button.primary');
  if (await dest.count()) await dest.click();
}
const bandSaved = page => page.locator('.edit-band .edit-state:not(.changed)').waitFor();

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
  await button(page, '別のセーブと受け渡し').waitFor();
  await button(page, 'お手本から選ぶ').waitFor();
}

async function screenshot(page, name) {
  if (output) await page.screenshot({ path: resolve(output, name + '.png') });
}
async function apply(page, name) {
  await button(page, '別のセーブと受け渡し').click();
  await button(page, '取り込む').click();
  await page.locator('.library-entry').filter({ hasText: name }).click();
  await button(page, 'これで作る').click();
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
  if (mode === 'school') await button(page.getByRole('dialog', { name: '操作の確認' }), '続ける').click();
  await bandSaved(page);
  const after = await saved();
  assert.equal(after.team.line, 1);
  assert.equal(after.shape.pos.length, 11);
  console.log('OK ' + mode + ': 自由配置を下書きに反映し、設定を保存した後だけセーブへ書き込む');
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
  const applyShared = async () => { await tab('プリセット'); await apply(page, '自由な配置'); };
  const before = await setup(), lineup = await lineupText();
  await defense();
  const initialLine = await line.inputValue();
  await applyShared();
  await page.locator('.edit-band-new').waitFor();
  await tab('プリセット'); // 反映のあとはスタメン（選手の札が多い）なので、棚の画面で字数を見る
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

async function unavailableStorage(browser) {
  const page = await browser.newPage();
  await page.goto(base + '/seed');
  await page.evaluate(async () => {
    Object.defineProperty(globalThis, 'indexedDB', { value: undefined });
    const { h, render } = await import('/ui/vendor/preact-htm.js');
    const { TacticsLibrary } = await import('/ui/tacticsLibrary.js');
    render(h(TacticsLibrary, { mode: 'school' }), document.body);
  });
  await button(page, 'お手本から選ぶ').click();
  await button(page.getByRole('group', {name:'戦術の種類'}), '歴代の名チーム').waitFor();
  await page.getByRole('group', {name:'地域'}).waitFor();
  await page.close();
  console.log('OK IndexedDB がなくても名チームを選べる');
}

async function historicalStorageFailure(browser, missing) {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  await page.goto(base + '/seed');
  await page.evaluate(async absent => {
    await new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = '/ui/game.css'; css.onload = resolve; css.onerror = reject;
      document.head.append(css);
    });
    Object.defineProperty(globalThis, 'indexedDB', { value: absent ? undefined : { open() { throw new Error('端末保存の読み込みに失敗'); } } });
    const { h, render } = await import('/ui/vendor/preact-htm.js');
    const { TacticsLibrary } = await import('/ui/tacticsLibrary.js');
    render(h(TacticsLibrary, { mode: 'national', setup: { formation: '4-4-2', tactics: { line: 1 } },
      onUse: make => { document.body.dataset.line = make({ formation: '4-4-2', tactics: { line: 1 } }).setup.tactics.line; } }), document.body);
  }, missing);
  await button(page, '別のセーブと受け渡し').click();
  if (missing) {
    assert.equal(await button(page, '取り込む').isDisabled(), true);
  } else {
    await button(page, '取り込む').click();
    await page.getByRole('alert').filter({ hasText: '読み込みに失敗' }).waitFor();
  }
  await button(page.getByRole('dialog'), '閉じる').click();
  await button(page, 'お手本から選ぶ').click();
  if (await button(page, '歴代の戦術').count()) await button(page, '歴代の戦術').click();
  await page.locator('.library-entry').filter({ hasText: '2002' }).click();
  await button(page, 'これで作る').click();
  assert.equal(await page.locator('body').getAttribute('data-line'), '0.5');
  await page.close();
}

async function assertUseInView(page, year, dimensions) {
  const box = await button(page, 'これで作る').evaluate(el => {
    const rect = el.getBoundingClientRect(), dialog = el.closest('dialog');
    return { top: rect.top, bottom: rect.bottom, height: innerHeight,
      hit: el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)),
      overflowX: dialog.scrollWidth - dialog.clientWidth, overflowY: dialog.scrollHeight - dialog.clientHeight };
  });
  console.log(`確認 ${year} ${dimensions}: ボタン下端 ${Math.round(box.bottom)}/${box.height} はみ出し 横${box.overflowX} 縦${box.overflowY}`);
  assert.ok(box.hit && box.top >= 0 && box.bottom <= box.height, `${year} ${dimensions}: これで作るが画面外`);
}

const historicalRows = page => page.locator('.library-entry strong');
async function historicalNational(page, dimensions) {
  async function saved() {
    return page.evaluate(async () => {
      const { createNationalStore } = await import('/sim/national/store.js');
      return (await createNationalStore().latest()).state.tactics;
    });
  }
  const before = await saved();
  await page.evaluate(async () => {
    const { createTacticsLibrary, LIBRARY_LIMIT } = await import('/sim/tacticsLibrary.js');
    const library = createTacticsLibrary();
    for (let i = (await library.list()).length; i < LIBRARY_LIMIT; i++) {
      await library.save(`試験 ${i + 1}`, 'national', { formation: '4-4-2', tactics: { line: 1 } });
    }
  });
  await button(page, 'お手本から選ぶ').click();
  if (await button(page, '歴代の戦術').count()) await button(page, '歴代の戦術').click();
  assert.deepEqual((await historicalRows(page).allTextContents()).map(name => name.slice(0, 4)), ['1998', '2002', '2006', '2010']);
  assert.equal(await page.getByRole('dialog').getByRole('button', { name: /名前を変更|削除/ }).count(), 0);
  await captureHistorical(page, 'list', dimensions);
  assert.ok(await button(page, '次へ').evaluate(el => el.getBoundingClientRect().bottom <= el.closest('dialog').getBoundingClientRect().bottom));
  for (const year of [1998, 2002, 2006]) {
    await page.locator('.library-entry').filter({ hasText: String(year) }).click();
    await captureHistorical(page, `confirm-${year}`, dimensions, false);
    await assertUseInView(page, year, dimensions);
    await button(page, '戦術の備考').click();
    await captureHistorical(page, `details-${year}`, dimensions, false);
    const over = await page.locator('dialog[open]').evaluate(el => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]);
    console.log(`確認 ？${year} ${dimensions}: はみ出し 横${over[0]} 縦${over[1]}`);
    await button(page, '確認へ戻る').click();
    await button(page, '一覧へ').click();
  }
  await button(page, '次へ').click();
  assert.deepEqual((await historicalRows(page).allTextContents()).map(name => name.slice(0, 4)), ['2014', '2018', '2022', '2026']);
  await captureHistorical(page, 'list-next', dimensions);
  for (const year of [2014, 2018, 2022, 2026]) {
    await page.locator('.library-entry').filter({ hasText: String(year) }).click();
    await captureHistorical(page, `confirm-${year}`, dimensions, false);
    await assertUseInView(page, year, dimensions);
    await button(page, '戦術の備考').click();
    await captureHistorical(page, `details-${year}`, dimensions, false);
    const over = await page.locator('dialog[open]').evaluate(el => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]);
    console.log(`確認 ？${year} ${dimensions}: はみ出し 横${over[0]} 縦${over[1]}`);
    await button(page, '確認へ戻る').click();
    await button(page, '一覧へ').click();
  }
  await button(page, '前へ').click();
  await page.locator('.library-entry').filter({ hasText: '2010' }).click();
  await page.getByRole('img', { name: /6局面の立ち位置/ }).waitFor();
  await page.getByRole('dialog').getByText(/4-1-4-1/).first().waitFor();
  await page.getByText(/役割・6局面の配置もこの大会のものになります/).waitFor();
  assert.equal(await page.getByLabel('個人指示も入れる').isChecked(), true);
  await captureHistorical(page, 'confirm', dimensions);
  await assertUseInView(page, 2010, dimensions);
  await button(page, '戦術の備考').click();
  await page.getByText(/確度 高/).waitFor();
  await captureHistorical(page, 'details', dimensions);
  await button(page, '確認へ戻る').click();
  await button(page.getByRole('dialog'), '閉じる').click();
  assert.deepEqual(await saved(), before);
  assert.equal(await page.locator('.edit-band-new').count(), 0);

  await button(page, 'お手本から選ぶ').click();
  if (await button(page, '歴代の戦術').count()) await button(page, '歴代の戦術').click();
  await page.locator('.library-entry').filter({ hasText: '2010' }).click();
  await button(page, 'これで作る').click();
  await openPresetTab(page);
  await captureHistorical(page, 'applied-2010', dimensions);
  // 下書きを残したままホームへ: 破棄の確認に答える
  page.once('dialog', d => d.accept());
  await page.locator('nav.nat-home-nav').getByRole('button', { name: 'ホーム' }).click();
  await button(page, '戦術').click();
  await openPresetTab(page);
  assert.deepEqual(await saved(), before);
  assert.equal(await page.locator('.edit-band-new').count(), 0);

  for (const year of [1998, 2006, 2022]) {
    const entry = NATIONAL_HISTORICAL_TACTICS.find(item => item.year === year);
    const current = await saved();
    await button(page, 'お手本から選ぶ').click();
    if (await button(page, '歴代の戦術').count()) await button(page, '歴代の戦術').click();
    if (year > 2010) await button(page, '次へ').click();
    await page.locator('.library-entry').filter({ hasText: String(year) }).click();
    await button(page, 'これで作る').click();
    assert.deepEqual(await saved(), current);
    await openPresetTab(page);
    await captureHistorical(page, `applied-${year}`, dimensions);
    await saveDraft(page);
    await bandSaved(page);
    const after = await saved();
    const preset = after.presets.find(({ id }) => id === after.lineup.tactic);
    assert.deepEqual(preset.team, entry.tactics);
    if (entry.shape) assert.deepEqual(preset.shape.pos, entry.shape);
    else assert.equal(preset.shape.def, entry.formation);
    assert.deepEqual(preset.zones, entry.zones);
    await openTactics(page, 'national');
    assert.deepEqual(await saved(), after);
  }
  console.log(`OK 日本代表: 30件満杯、取り消し、1998・2006・2022の反映、設定保存と再読込 ${dimensions}`);
}
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  await unavailableStorage(browser);
  await historicalStorageFailure(browser, true);
  await historicalStorageFailure(browser, false);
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
      await button(page, '別のセーブと受け渡し').click();
      await button(page, '持ち出す').click();
      await page.getByLabel('戦術名').fill('戦術 ' + mode);
      await button(page.getByRole('dialog'), '保存').click();
      await page.getByText('持ち出しました。', { exact: true }).waitFor();
      await button(page.getByRole('dialog'), '閉じる').click();
      if (mode !== 'national') {
        await button(page, 'お手本から選ぶ').click();
        assert.equal(await button(page, '歴代の戦術').count(), 0);
        await button(page.getByRole('dialog'), '閉じる').click();
      }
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
