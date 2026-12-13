// 実際の3画面を開き、セーブとJリーグの取り消しをブラウザで確認する。
// node sim/test/tacticsLibraryBrowser.mjs [画像出力先]（playwright-core と Chrome が必要）
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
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

async function openTactics(page, mode) {
  if (mode === 'school') {
    await page.goto(base + '/game.html');
    await button(page.getByRole('group', { name: '高校監督の開始' }), '続きから').click();
    await button(page, '戦術').click();
  } else if (mode === 'pro') {
    await page.goto(base + '/pro.html?go=continue');
    await page.locator('.pro-nav').getByRole('button', { name: /先発/ }).click();
  } else {
    await page.goto(base + '/national.html?go=continue');
    await button(page, '戦術').click();
  }
  await button(page, 'ライブラリに保存').waitFor();
  await button(page, 'ライブラリから使う').waitFor();
}

async function screenshot(page, name) {
  if (output) await page.screenshot({ path: resolve(output, name + '.png') });
}
async function apply(page, name) {
  await button(page, 'ライブラリから使う').click();
  await page.locator('.library-entry').filter({ hasText: name }).click();
  await button(page, '下書きに反映').click();
}

async function visibleCharacters(page) {
  return page.evaluate(() => {
    const root = document.querySelector('dialog[open]') ?? document.body;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let count = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (let i = 0; i < node.length; i++) {
        if (/\s/.test(node.data[i])) continue;
        range.setStart(node, i); range.setEnd(node, i + 1);
        const rect = range.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        if (hit && node.parentElement.contains(hit)) count++;
      }
    }
    return count;
  });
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
  await page.locator('.tactics-screen .screen-tabs > button').last().click();
  if (mode === 'school') await button(page.getByRole('dialog', { name: '操作の確認' }), '続ける').click();
  await page.locator('.tactics-library-bar').getByText('下書きに反映しました', { exact: true }).waitFor({ state: 'hidden' });
  const after = await saved();
  assert.equal(after.team.line, 1);
  assert.equal(after.shape.pos.length, 11);
  console.log('OK ' + mode + ': 自由配置を下書きに反映し、設定を保存した後だけセーブへ書き込む');
}
async function proCancel(page, dimensions) {
  const setup = () => page.evaluate(async () => {
    const { createProStore } = await import('/sim/pro/store.js');
    const store = createProStore();
    return { setup: (await store.latest()).state.setup, slots: (await store.list()).map(({ id, revision }) => ({ id, revision })) };
  });
  const rows = page.locator('.pro-pick');
  const formation = page.getByLabel('陣形');
  const before = await setup(), lineup = await rows.allTextContents();
  const tactics = page.locator('.compact-tactics');
  await button(tactics, '守備').click();
  const line = page.getByLabel('ライン高さ', { exact: true });
  const initialLine = await line.inputValue();
  await apply(page, '自由な配置');
  assert.match(await page.locator('.pro-library-draft').innerText(), /陣形は現在のまま/);
  assert.equal(await formation.inputValue(), before.setup.formation);
  assert.equal(await line.inputValue(), '1');
  assert.ok(await visibleCharacters(page) <= 250, 'Jリーグの下書き画面が250字を超えています');
  await screenshot(page, 'pro-draft-' + dimensions);
  await formation.selectOption('4-2-3-1');
  await rows.nth(1).click();
  await rows.nth(2).click();
  await line.selectOption('-1');
  assert.notDeepEqual(await rows.allTextContents(), lineup);
  assert.deepEqual(await setup(), before);
  await button(page, '取り消す').click();
  assert.equal(await formation.inputValue(), before.setup.formation);
  assert.equal(await line.inputValue(), initialLine);
  assert.deepEqual(await rows.allTextContents(), lineup);
  assert.deepEqual(await setup(), before);
  assert.equal(await button(page, '設定を保存').count(), 0);

  await apply(page, '自由な配置');
  await button(page, '設定を保存').click();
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
  assert.equal(after.setup.formation, before.setup.formation);
  await line.selectOption('-0.5');
  await page.waitForFunction(async () => {
    const { createProStore } = await import('/sim/pro/store.js');
    return (await createProStore().latest()).state.setup.tactics.line === -.5;
  });
  console.log('OK Jリーグ: 下書き・取り消し・確定・通常の自動保存 ' + dimensions);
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
  await page.getByText('戦術ライブラリには IndexedDB が必要です').waitFor();
  assert.equal(await page.getByRole('button').count(), 0);
  await page.close();
  console.log('OK IndexedDB がないときは理由だけを表示');
}
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  await unavailableStorage(browser);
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
      await button(page, 'ライブラリに保存').click();
      await page.getByLabel('戦術名').fill('戦術 ' + mode);
      await button(page.getByRole('dialog'), '保存').click();
      await page.getByText('ライブラリに保存しました。', { exact: true }).waitFor();
      await button(page.getByRole('dialog'), '閉じる').click();
      if (mode === 'pro') await proCancel(page, dimensions);
      else await schoolOrNationalSave(page, mode);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
}
