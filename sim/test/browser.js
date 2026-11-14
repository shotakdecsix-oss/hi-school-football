import { createStore } from '../store.js';
import { newGame } from '../state.js';
import { advanceDay } from '../advance.js';
import { pack, exportSave, readSaveFile } from '../save.js';

const output = document.getElementById('result');
const lines = [];
const assert = (ok, name) => { if (!ok) throw new Error(name); lines.push(`OK ${name}`); output.textContent = lines.join('\n'); };
const canonical = value => Array.isArray(value) ? value.map(canonical) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
const equal = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const dbName = 'hsf-stage3-test';
const store = createStore({ open: (_name, version) => indexedDB.open(dbName, version) });
async function corruptLatest() {
  const latest = (await store.list()).find(s => s.id.startsWith('auto'));
  const req = indexedDB.open(dbName, 1);
  await new Promise((resolve, reject) => {
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result, tx = db.transaction('chunks', 'readwrite');
      tx.objectStore('chunks').put({ key: [latest.id, 'world'], value: {} });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => reject(tx.error);
    };
  });
}
try {
  let state = newGame(987);
  await store.save(state);
  const firstSlot = (await store.list()).find(s => s.id.startsWith('auto')).id;
  state = advanceDay(state).state; await store.save(state);
  const secondSlot = (await store.list()).find(s => s.id.startsWith('auto')).id;
  assert(firstSlot !== secondSlot, '自動2枠を交互に更新');
  assert(equal((await store.latest()).state, state), 'IndexedDB world/archiveの復元');
  await store.save(state, 'manual1'); await store.save(state, 'manual2'); await store.save(state, 'manual3');
  assert(equal(await store.load('manual2'), state), '手動3枠の保存・読み込み');
  const original = structuredClone(state);
  for (let i = 0; i < 364; i++) { state = advanceDay(state).state; await store.save(state); }
  assert((await store.latest()).state.clock.day === 365, '365日進行と毎日の実保存');
  assert(equal(await store.load('manual1'), original), '自動保存で手動枠を変えない');
  await corruptLatest();
  const recovered = await store.latest();
  assert(recovered.recovered && recovered.state.clock.day === 364, '最新破損時にもう一方へ復旧');
  await store.save(state);
  const zip = await exportSave(state), data = await readSaveFile(zip);
  assert(equal(await store.importData(data), state), 'gzip書き出し・読み込み・保存');
  const before = await store.list(), future = pack(state);
  future.schemaVersion = future.meta.schemaVersion = 99;
  let rejected = false;
  try { await store.importData(future); } catch { rejected = true; }
  assert(rejected && equal(await store.list(), before), '未来版は保存枠を変更せず拒否');
  const broken = pack(state); broken.world.ownSchool = 's404'; rejected = false;
  try { await store.importData(broken); } catch { rejected = true; }
  assert(rejected && equal(await store.list(), before), '参照破損は保存枠を変更せず拒否');
  const batch = [advanceDay(state).state]; batch.push(advanceDay(batch[0]).state);
  await Promise.all(batch.map(s => store.save(s)));
  assert(equal((await store.latest()).state, batch[1]), '連続書き込みの順序を維持');
  lines.push('PASS browser storage'); output.textContent = lines.join('\n');
} catch (e) { output.textContent = `${lines.join('\n')}\nFAIL ${e.message}\n${e.stack}`; }
