import { createStore, GAME_SLOTS } from '../store.js?v=3';
import { newGame ,SCHEMA_VERSION} from '../state.js';
import { advanceDay } from '../advance.js';
import { pack, exportSave, exportBundle, readSaveFile, statesOf, SaveVersionError } from '../save.js';
import { ownPlayers } from '../players.js';
import {readReports} from './reportHelpers.js';
import { createSeason } from '../competitions.js';
import { startNextSeason } from '../seasonTransition.js';

const output = document.getElementById('result');
const lines = [];
const assert = (ok, name) => { if (!ok) throw new Error(name); lines.push(`OK ${name}`); output.textContent = lines.join('\n'); };
const canonical = value => Array.isArray(value) ? value.map(canonical) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
const equal = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const dbName = 'hsf-stage3-test';
const store = createStore({ open: (_name, version) => indexedDB.open(dbName, version) });
const rawDb = () => new Promise((resolve, reject) => { const req = indexedDB.open(dbName, 1); req.onerror = () => reject(req.error); req.onsuccess = () => resolve(req.result); });
async function chunkKeys() {
  const db = await rawDb();
  return new Promise((resolve, reject) => { const req = db.transaction('chunks').objectStore('chunks').getAllKeys(); req.onsuccess = () => { db.close(); resolve(req.result.map(k => k.join('/'))); }; req.onerror = () => reject(req.error); });
}
async function rawPut(storeName, value) {
  const db = await rawDb();
  return new Promise((resolve, reject) => { const tx = db.transaction(storeName, 'readwrite'); tx.objectStore(storeName).put(value); tx.oncomplete = () => { db.close(); resolve(); }; tx.onabort = () => reject(tx.error); });
}
const rejects = async (work, test) => { try { await work(); } catch (e) { return test ? test(e) : true; } return false; };
try {
  const [A, B] = GAME_SLOTS;
  let state = newGame(987);
  await store.save(state, A);
  assert(equal((await store.load(A)).state, state), '初回保存の復元（熱い側と冷たい側を合わせて元と一致）');
  const day0 = state; state = advanceDay(state).state; await store.save(state, A);
  let entry = (await store.list()).find(s => s.id === A);
  assert(entry.days.a === 0 && entry.days.b === 1 && entry.cur === 'b' && Object.keys(entry.revs).length === 2, '日が替わると反対側へ書き、前の日を残す（2世代）');
  const state1b = advanceDay(state).state; // 次の日
  await store.save(state, A); // 同じ日の再保存は同じ側
  entry = (await store.list()).find(s => s.id === A);
  assert(entry.cur === 'b' && entry.days.a === 0, '同じ日の保存は同じ側へ上書き（前の日は残る）');
  const keys = await chunkKeys();
  assert(keys.filter(k => k.startsWith(`${A}/archive/`)).length === 1, '冷たい側（archive）は版が変わらない間は1つだけ');
  await store.save(state, B); await store.save(state, GAME_SLOTS[2]);
  assert(equal((await store.load(B)).state, state), '複数スロットの保存・読み込み');
  const original = structuredClone(state);
  for (let i = 0; i < 364; i++) { state = advanceDay(readReports(state)).state; await store.save(state, A); }
  assert((await store.load(A)).state.clock.day === 365 && equal((await store.load(A)).state, state), '365日進行と毎日の実保存・復元一致');
  assert(equal((await store.load(B)).state, original), '別スロットを変えない');
  assert((await chunkKeys()).filter(k => k.startsWith(`${A}/archive/`)).length === 1, '1年分の毎日保存でも archive は書き直さない');
  // 当日の保存が壊れたら、前の日の保存から復旧して知らせる
  const cur = (await store.list()).find(s => s.id === A).cur;
  await rawPut('chunks', { key: [A, 'world', cur], value: {} });
  const recovered = await store.load(A);
  assert(recovered.recovered && recovered.state.clock.day === 364 && recovered.day === 364, '最新の保存が壊れたら前の日の保存へ復旧して知らせる');
  await store.save(state, A);
  // 年度更新で archive が新しい版になり、古い版は消える
  let season = createSeason(newGame(31));
  await store.save(season, A);
  const r1 = season.meta.archiveRev;
  const filesBefore = (await chunkKeys()).filter(k => k.startsWith(`${A}/archive/`));
  await store.save(season, A);
  assert(equal((await chunkKeys()).filter(k => k.startsWith(`${A}/archive/`)), filesBefore), '同じ版の保存では archive を増やさない');
  // ファイル・版
  const zip = await exportSave(state), data = await readSaveFile(zip);
  assert(equal(statesOf(data)[0].state, state), 'gzip書き出し・読み込み');
  const future = pack(state); future.schemaVersion = future.meta.schemaVersion = 99;
  assert(await rejects(() => readSaveFile(new Blob([JSON.stringify(future)])), e => e instanceof SaveVersionError && e.newer), '新しい版のファイルを拒否');
  const old = pack(state); old.schemaVersion = old.meta.schemaVersion = SCHEMA_VERSION - 2;
  assert(await rejects(() => readSaveFile(new Blob([JSON.stringify(old)])), e => e.message === `この版のセーブは使えません（版 ${SCHEMA_VERSION - 2}）`), '版20以下のファイルを拒否');
  const prev = pack(state); prev.schemaVersion = prev.meta.schemaVersion = SCHEMA_VERSION - 1; delete prev.world.club.captain; delete prev.world.club.fmgr;
  assert(statesOf(await readSaveFile(new Blob([JSON.stringify(prev)])))[0].state.club.captain === null, '版21のファイルは移行して読める');
  const broken = pack(state); broken.world.ownSchool = 's404';
  assert(await rejects(() => readSaveFile(new Blob([JSON.stringify(broken)]))), '参照破損のファイルを拒否');
  // 旧版のスロット（旧い入れ物の形）: 一覧には出す・開かない・上書きしない・自動で消さない・利用者の操作でだけ削除
  const oldWorld = { key: ['manual5', 'world'], value: { format: 'hsf-save', schemaVersion: SCHEMA_VERSION - 2, meta: { schemaVersion: SCHEMA_VERSION - 2 }, world: {} } };
  await rawPut('chunks', oldWorld); await rawPut('chunks', { key: ['manual5', 'archive'], value: {} });
  await rawPut('slots', { id: 'manual5', revision: 9999, savedAt: 1, day: 10, school: '旧校' });
  const slot5 = (await store.list()).find(s => s.id === 'manual5');
  assert(slot5.unusable && slot5.schema === SCHEMA_VERSION - 2 && slot5.school === '旧校', '旧版スロットを「使えない」として一覧に出す');
  const before = JSON.stringify(await chunkKeys());
  assert(await rejects(() => store.load('manual5'), e => e instanceof SaveVersionError && e.message.includes('使えません')), '旧版スロットは開かない');
  assert(await rejects(() => store.save(state, 'manual5')), '旧版スロットへは上書き保存しない');
  await store.save(state, A); await store.save(state, B);
  assert(JSON.stringify(await chunkKeys()).includes('manual5/world') && (await store.list()).some(s => s.id === 'manual5'), '他の保存で旧版スロットは消えない');
  await store.remove('manual5');
  assert(!(await store.list()).some(s => s.id === 'manual5') && !(await chunkKeys()).some(k => k.startsWith('manual5/')), '利用者の削除操作で旧版スロットを消す');
  // 版21のスロット: 一覧に出る（使える）・開くと移行して返す・変換前の原本を1回だけ退避・開いただけでは保存先を書き換えない
  {
    const C = GAME_SLOTS[3];
    await store.save(state, C);
    const rec = (await store.list()).find(s => s.id === C), side = rec.cur;
    const db = await rawDb();
    const world = await new Promise((resolve, reject) => { const r = db.transaction('chunks').objectStore('chunks').get([C, 'world', side]); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    db.close();
    const v21 = structuredClone(world); v21.value.meta.schemaVersion = SCHEMA_VERSION - 1; delete v21.value.world.club.captain; delete v21.value.world.club.fmgr;
    await rawPut('chunks', v21); await rawPut('slots', { ...rec, schema: SCHEMA_VERSION - 1 });
    const listed = (await store.list()).find(s => s.id === C);
    assert(!listed.unusable && listed.schema === SCHEMA_VERSION - 1, '版21のスロットは使えるものとして一覧に出す');
    const keysBefore = (await chunkKeys()).filter(k => !k.includes('/backup/')).join();
    const loaded = (await store.load(C)).state;
    assert(loaded.meta.schemaVersion === SCHEMA_VERSION && loaded.club.captain === null && loaded.club.fmgr === null && equal(loaded, state), '版21のスロットは移行して開く（中身は同じ）');
    assert((await chunkKeys()).includes(`${C}/backup/${SCHEMA_VERSION - 1}`), '変換前の原本を退避する');
    await store.load(C);
    assert((await chunkKeys()).filter(k => k.includes('/backup/')).length === 1 && (await chunkKeys()).filter(k => !k.includes('/backup/')).join() === keysBefore, '退避は1回だけ・開いただけでは保存先を書き換えない');
    await store.save(loaded, C);
    assert((await store.load(C)).state.meta.schemaVersion === SCHEMA_VERSION, '保存し直すと版22になる');
    await store.remove(C);
    assert(!(await chunkKeys()).some(k => k.startsWith(`${C}/`)), '削除で退避も消える');
  }
  // 公式戦の途中保存
  await store.saveLive(A, { day: state.clock.day, fixture: 'm1', note: 'x' });
  assert(equal(await store.loadLive(A), { day: state.clock.day, fixture: 'm1', note: 'x' }), '公式戦の途中保存を保存・読込');
  await store.save(state, A);
  assert((await store.loadLive(A)) !== null, '通常の保存では途中保存を消さない');
  await store.clearLive(A);
  assert((await store.loadLive(A)) === null, '試合の終わりに途中保存を消す');
  // 一括
  const all = await store.exportAll();
  assert(all.length >= 3 && equal(statesOf(await readSaveFile(await exportBundle(all))).map(x => x.id), all.map(x => x.id)), '全スロットの一括書き出し・読み込み');
  // 連続書き込みの順序
  const batch = [advanceDay(state).state]; batch.push(advanceDay(batch[0]).state);
  await Promise.all(batch.map(s => store.save(s, A)));
  assert(equal((await store.load(A)).state, batch[1]), '連続書き込みの順序を維持');
  // 接続の復旧
  let connection, opens = 0, rejectConnections = false;
  const reconnectStore = createStore({ open: (_name, version) => {
    const request = indexedDB.open('hsf-stage3-reconnect-test', version);
    request.addEventListener('success', () => {
      connection = request.result; opens++;
      if (rejectConnections) {
        const nativeTransaction = connection.transaction.bind(connection), db = connection;
        connection.transaction = (...args) => { db.close(); return nativeTransaction(...args); };
      }
    });
    return request;
  } });
  await reconnectStore.save(state, A);
  let count = opens;
  connection.close(); // 明示closeはcloseイベントを出さない。実際のInvalidStateErrorを再現。
  assert((await reconnectStore.list()).length > 0 && opens === count + 1, 'close通知なしでも保存一覧を再接続');
  count = opens; connection.close();
  assert(equal((await reconnectStore.load(A)).state, state) && opens === count + 1, '閉じた接続から読込を復旧');
  count = opens; connection.close();
  await reconnectStore.save(state, A);
  assert(opens === count + 1 && equal((await reconnectStore.load(A)).state, state), '閉じた接続から保存を復旧');
  connection.close(); connection.dispatchEvent(new Event('close'));
  count = opens; await reconnectStore.list();
  assert(opens === count + 1, 'closeイベントで接続キャッシュを破棄');
  connection.dispatchEvent(new Event('versionchange'));
  count = opens; await reconnectStore.list();
  assert(opens === count + 1, 'versionchangeで接続キャッシュを破棄');
  const beforeFailure = await reconnectStore.list();
  connection.close(); connection.dispatchEvent(new Event('close')); rejectConnections = true; count = opens;
  let connectionRejected = false;
  try { await reconnectStore.save(state, A); } catch (e) { connectionRejected = e.message.includes('接続を再開できません'); }
  assert(connectionRejected && opens === count + 2, '再接続も失敗したら1回で打ち切る');
  rejectConnections = false;
  assert(equal(await reconnectStore.list(), beforeFailure), '開始できなかった保存で枠を変更しない');
  await reconnectStore.save(state, A);
  assert(equal((await reconnectStore.load(A)).state, state), '接続障害後も次の保存を実行できる');
  lines.push(`保存量 ${new TextEncoder().encode(JSON.stringify(pack(state))).length} bytes`);
  const times = [];
  for (let i = 0; i < 10; i++) { const start = performance.now(); await store.save(state, A); times.push(performance.now() - start); }
  times.sort((a, b) => a - b);
  lines.push(`ブラウザ保存10回 中央値 ${((times[4] + times[5]) / 2).toFixed(1)}ms 最大 ${times[9].toFixed(1)}ms（この端末のみ）`);
  lines.push('PASS browser storage'); output.textContent = lines.join('\n');
} catch (e) { output.textContent = `${lines.join('\n')}\nFAIL ${e.message}\n${e.stack}`; }
