// データの引っ越し（sim/backup.js）: 全部のモードにデータを作る → 書き出す → 全消し → 読み込む → 元と一致。弾くときは何も変えない。
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { createStore } from '../store.js';
import { newSuccess } from '../success/state.js';
import { createSuccessStore } from '../success/store.js';
import { newPro } from '../pro/state.js';
import { createProStore } from '../pro/store.js';
import { newNational } from '../national/save.js';
import { createNationalStore } from '../national/store.js';
import { createHallStore } from '../hall/store.js';
import { hsEntries } from '../hall/convert.js';
import { createTacticsLibrary, LIBRARY_LIMIT } from '../tacticsLibrary.js';
import { ownPlayers } from '../players.js';
import { createBackup, readBackupFile, planImport, applyBackup, recover, DATABASES, CHECK_DB, JOURNAL_DB } from '../backup.js';
import { fakeIdb } from './fakeIdb.js';

let passed = 0;
const test = async (name, fn) => { await fn(); console.log(`OK 引っ越し: ${name}`); passed++; };

function fakeStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return { map, get length() { return map.size; }, key: (i) => [...map.keys()][i], getItem: (k) => map.get(k) ?? null,
    setItem(k, v) { map.set(k, String(v)); }, removeItem: (k) => map.delete(k) };
}
const makeEnv = (local) => ({ idb: fakeIdb(), storage: fakeStorage(local) });
// 端末に保存している中身の全部（控え・検査用の一時データベースは除く）
const dump = (env) => JSON.stringify({
  dbs: DATABASES.map(({ name }) => [name, [...(env.idb.dbs.get(name) ?? [])].map(([s, v]) => [s, [...v.rows].sort(([a], [b]) => a.localeCompare(b))
    .map(([k, row]) => [k, JSON.stringify(row, (_, x) => (ArrayBuffer.isView(x) ? Array.from(x) : x))])]).filter(([, rows]) => rows.length)]),
  local: [...env.storage.map].sort(),
});
const wipe = (env) => { env.idb.dbs.clear(); env.storage.map.clear(); };
const pending = (env) => env.idb.dbs.get(JOURNAL_DB)?.get('journal').rows.size ?? 0;

const school = newGame(63, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' });
school.archive.alumni ??= {};
for (const p of ownPlayers(school)) school.archive.alumni[p.id] = { grad: { year: 2026, score: 100, rank: 'S', role: 'professionalFootball', nr: 20 },
  cur: { age: 31, lv: 3, nt: 0, score: 110, role: 'professionalFootball', year: 2039 }, log: [[2030, 3, 1, 130, 'nt']] };
const setup = { formation: '4-4-2', tactics: { line: 0.5 } };

async function fill(env, { seed = 1 } = {}) {
  const game = createStore(env.idb);
  await game.save(school, 'manual1');
  await game.save(newGame(seed + 1), 'manual3');
  await game.saveLive('manual1', { tick: 5, changes: [] });
  const success = createSuccessStore(env.idb);
  await success.save(newSuccess(seed)); await success.save(newSuccess(seed + 1)); await success.save(newSuccess(seed + 2), 'manual2');
  await createProStore(env.idb).save(newPro(seed, { clubName: '試験FC' }));
  const national = createNationalStore(env.idb);
  await national.save(newNational(seed, { mode: 'history' })); await national.save(newNational(seed + 1, { mode: 'history' }), 'manual1');
  await createHallStore(env.idb).add(hsEntries(school).slice(0, 3));
  await createTacticsLibrary(env.idb).save(`戦術${seed}`, 'school', setup);
  env.storage.setItem('hsf:ui:theme', '"dark"'); env.storage.setItem('hsf:ui:guide.seen', '{}'); env.storage.setItem('fb3d:cam', 'tv');
}
const fileOf = async (env) => (await createBackup(env)).blob;
const textOf = async (blob) => new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text();

const source = makeEnv();
await fill(source);
const original = dump(source);
const blob = await fileOf(source);

await test('書き出しは何も変えず、件数と中身がそろう', async () => {
  const { items, asis } = await createBackup(source);
  assert.equal(dump(source), original);
  assert.deepEqual(items.map((i) => [i.label, i.count]), [['高校', 2], ['サクセス', 3], ['Jリーグ', 1], ['日本代表', 2], ['殿堂', 3], ['戦術', 1], ['設定', 3]]);
  assert.deepEqual(asis, []);
});
await test('全消し→読み込む→元と一致し、各モードの読み込みで開ける', async () => {
  const env = makeEnv();
  await fill(env); wipe(env);
  const body = await readBackupFile(env, blob);
  assert.deepEqual((await planImport(env, body)).map((i) => i.replaced), [0, 0, 0, 0, 0, 0, 0]);
  await applyBackup(env, body);
  assert.equal(dump(env), original);
  assert.equal(pending(env), 0);
  assert.equal(env.idb.dbs.has(CHECK_DB), false);
  const game = createStore(env.idb);
  assert.deepEqual((await game.load('manual1')).state, (await createStore(source.idb).load('manual1')).state);
  assert.deepEqual(await game.loadLive('manual1'), { tick: 5, changes: [] });
  assert.equal((await createSuccessStore(env.idb).latest()).state.seed, (await createSuccessStore(source.idb).latest()).state.seed);
  await createProStore(env.idb).latest(); await createNationalStore(env.idb).latest();
  assert.equal((await createHallStore(env.idb).list()).length, 3);
});
await test('端末にしかないものは残し、同じ枠は置き換える。取り込んだ自動セーブが「続きから」になる', async () => {
  const env = makeEnv({ 'hsf:ui:only': '1' });
  await fill(env, { seed: 50 });
  const game = createStore(env.idb);
  await game.save(newGame(99), 'manual5');
  await game.saveLive('manual3', { tick: 1 });
  await createNationalStore(env.idb).save(newNational(9, { mode: 'history' }), 'manual3');
  for (let i = 0; i < 3; i++) await createProStore(env.idb).save(newPro(80 + i, { clubName: '端末FC' }), 'manual1');
  await createProStore(env.idb).save(newPro(90, { clubName: '端末FC' }), 'manual2');
  env.storage.setItem('hsf:ui:theme', '"pop"');
  const body = await readBackupFile(env, blob);
  const items = await planImport(env, body);
  assert.deepEqual(items.map((i) => i.replaced), [2, 3, 1, 2, 3, 0, 1]);
  await applyBackup(env, body);
  assert.deepEqual((await game.list()).map((s) => s.id).sort(), ['manual1', 'manual3', 'manual5']);
  assert.equal((await game.load('manual1')).state.meta.seed, school.meta.seed);
  assert.equal(await game.loadLive('manual3'), null); // 置き換えた枠の途中の試合は残さない
  assert.equal((await createProStore(env.idb).latest()).state.seed, 1);
  assert.equal((await createSuccessStore(env.idb).latest()).state.seed, 2);
  assert.ok((await createNationalStore(env.idb).list()).some((s) => s.id === 'manual3'));
  assert.ok((await createProStore(env.idb).list()).some((s) => s.id === 'manual2'));
  assert.equal((await createTacticsLibrary(env.idb).list()).length, 2);
  assert.equal(env.storage.getItem('hsf:ui:only'), '1');
  assert.equal(env.storage.getItem('hsf:ui:theme'), '"dark"');
});

const gz = async (text) => new Blob([await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()]);
const sha = async (text) => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toString('hex');
// 中身を書き換えて、検査値を付け直したファイル
async function edited(change) {
  const head = JSON.parse(await textOf(blob)), body = JSON.parse(head.body);
  change(body, head);
  head.body = JSON.stringify(body); head.sha256 = await sha(head.body);
  return gz(JSON.stringify(head));
}
await test('壊れた・古い・新しい版のファイルは弾き、1文字も変えない', async () => {
  const env = makeEnv();
  await fill(env, { seed: 7 });
  const before = dump(env), head = JSON.parse(await textOf(blob));
  const slotOf = (body, db) => body.dbs[db].slots[0];
  const cases = {
    空: new Blob([]), ゴミ: new Blob(['abc']), 途中まで: blob.slice(0, blob.size >> 1),
    別のJSON: new Blob(['{"format":"hsf-save"}']),
    検査値の違い: await gz(JSON.stringify({ ...head, body: head.body.replace('試験FC', '別のFC') })),
    新しいファイル: await gz(JSON.stringify({ ...head, version: 2 })),
    古いファイル: await gz(JSON.stringify({ ...head, version: 0 })),
    知らない保存領域: await edited((b) => { b.dbs['hsf-new'] = { slots: [] }; }),
    壊れたサクセス: await edited((b) => { delete slotOf(b, 'hsf-success').data.hero; }),
    壊れたJ: await edited((b) => { slotOf(b, 'hsf-pro').data.players = []; }),
    新しい代表: await edited((b) => { slotOf(b, 'hsf-national').data.version = 99; }),
    壊れた殿堂: await edited((b) => { slotOf(b, 'hsf-hall').data.players[0].id = 1; }),
    壊れた戦術: await edited((b) => { b.dbs['hsf-shared'].tactics[0].formation = null; }),
    壊れた高校: await edited((b) => { b.dbs['hsf-game'].chunks = b.dbs['hsf-game'].chunks.filter((c) => c.key[1] !== 'archive'); }),
    新しい高校: await edited((b) => { for (const s of b.dbs['hsf-game'].slots) s.schema = 999; }),
    枠の指定: await edited((b) => { slotOf(b, 'hsf-pro').id = 'x'; }),
  };
  for (const [name, file] of Object.entries(cases)) {
    await assert.rejects(readBackupFile(env, file), name);
    assert.equal(dump(env), before, name);
    assert.equal(env.idb.dbs.has(CHECK_DB), false, name);
  }
});
await test('戦術が上限を超える分だけ飛ばし、ほかは読み込む（端末の戦術は残る）', async () => {
  const from = makeEnv(), source2 = createTacticsLibrary(from.idb);
  await fill(from);
  for (const name of ['追加A', '追加B']) await source2.save(name, 'school', setup);
  const rows = from.idb.dbs.get('hsf-shared').get('tactics').rows;
  let at = 0;
  for (const row of rows.values()) row.savedAt = { 戦術1: 1, 追加A: 2, 追加B: 3 }[row.name] ?? ++at;
  const file = await fileOf(from);
  for (const have of [LIBRARY_LIMIT - 2, LIBRARY_LIMIT]) {
    const env = makeEnv(), library = createTacticsLibrary(env.idb);
    for (let i = 0; i < have; i++) await library.save(`端末${i}`, 'school', setup);
    const body = await readBackupFile(env, file);
    const skipped = 3 - (LIBRARY_LIMIT - have);
    assert.equal((await planImport(env, body)).find((i) => i.label === '戦術').skipped, skipped);
    assert.deepEqual(await applyBackup(env, body), { skipped });
    const names = (await library.list()).map((t) => t.name);
    assert.equal(names.length, LIBRARY_LIMIT);
    assert.equal(names.filter((n) => n.startsWith('端末')).length, have);
    // 空きには新しい順に入る
    assert.deepEqual(names.filter((n) => !n.startsWith('端末')).sort(), have === LIBRARY_LIMIT ? [] : ['追加A', '追加B']);
    assert.ok((await createStore(env.idb).list()).length, '高校は読み込まれる');
    assert.equal(pending(env), 0);
    // 同じファイルをもう一度: 入っているものは置き換え扱いで、飛ばす数は変わらない
    assert.deepEqual(await applyBackup(env, body), { skipped });
  }
});
await test('書き込みの途中で失敗したら元に戻る（保存領域・設定）', async () => {
  for (const fail of ['hsf-national', 'local']) {
    const env = makeEnv();
    await fill(env, { seed: 30 });
    const before = dump(env), body = await readBackupFile(env, blob);
    if (fail !== 'local') {
      const open = env.idb.open.bind(env.idb);
      let writes = 0;
      env.idb.open = (name, v) => {
        const req = open(name, v);
        if (name !== fail) return req;
        let success;
        Object.defineProperty(req, 'onsuccess', { set: (f) => { success = f; }, get: () => () => {
          const db = req.result, tx = db.transaction;
          db.transaction = (names, mode) => { if (mode === 'readwrite' && writes++ === 0) throw new Error('書けない'); return tx(names, mode); };
          success();
        } });
        return req;
      };
    }
    else { // 最後の設定で1回だけ失敗する
      env.storage.map.set('fb3d:cam', 'old');
      let n = 0;
      env.storage.setItem = function (k, v) { if (k === 'fb3d:cam' && n++ === 0) throw new Error('容量不足'); this.map.set(k, String(v)); };
    }
    const expected = dump(env);
    await assert.rejects(applyBackup(env, body), /元のままです/, fail);
    assert.equal(dump(env), expected, fail);
    assert.equal(pending(env), 0, fail);
    if (fail !== 'local') assert.equal(expected, before);
  }
});
await test('途中でアプリが閉じても、次に開いたときに元へ戻る', async () => {
  const env = makeEnv();
  await fill(env, { seed: 40 });
  const before = dump(env), body = await readBackupFile(env, blob);
  // 設定を書くところで閉じた（そのあとは何も読み書きできない）ことにする
  const set = env.storage.setItem.bind(env.storage), open = env.idb.open.bind(env.idb);
  env.storage.setItem = () => { env.idb.open = () => { throw new Error('閉じた'); }; throw new Error('閉じた'); };
  await assert.rejects(applyBackup(env, body), /開き直す/);
  assert.notEqual(dump(env), before);
  assert.equal(pending(env), 1);
  env.storage.setItem = set; env.idb.open = open;
  assert.equal(await recover(env), true);
  assert.equal(dump(env), before);
  assert.equal(await recover(env), false);
});
await test('端末ですでに開けないデータは、そのまま運ぶ', async () => {
  const env = makeEnv();
  await fill(env);
  env.idb.dbs.get('hsf-success').get('slots').rows.get('"manual2"').data.version = 1; // 読めない旧版
  delete env.idb.dbs.get('hsf-pro').get('slots').rows.get('"auto0"').data.players; // 壊れている
  const state = dump(env);
  const { blob: file, asis } = await createBackup(env);
  assert.deepEqual(asis, ['hsf-pro/auto0']);
  wipe(env);
  await applyBackup(env, await readBackupFile(env, file));
  assert.equal(dump(env), state);
});
console.log(`PASS 引っ越し ${passed}`);
