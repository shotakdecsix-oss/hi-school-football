// データの引っ越し: この端末に保存しているもの全部（下の6つの IndexedDB と localStorage）を1ファイルにまとめて、書き戻す。
// 保存の形式・キー・モードごとの書き出し/読み込みは変えない。中身の検査は各モードの既存の関数を使う。
// 読み込みは「全部を検査 → 元の中身を控える（journal）→ 書く → 控えを消す」。途中で止まったら控えから戻す。
// ファイルに無いものは消さない。env = { idb, storage, locks? }（試験は偽物を渡す）。
import { createStore } from './store.js';
import { createSuccessStore } from './success/store.js';
import { createProStore } from './pro/store.js';
import { createNationalStore } from './national/store.js';
import { createHallStore } from './hall/store.js';
import { createTacticsLibrary, previewLibraryTactic, LIBRARY_LIMIT } from './tacticsLibrary.js';
import { unpack as unpackSuccess } from './success/save.js';
import { unpack as unpackPro } from './pro/save.js';
import { unpack as unpackNational } from './national/save.js';
import { unpack as unpackHall, addPlayers } from './hall/save.js';
import { MANUAL_SLOTS } from './slotStore.js';
import { encodeRaw, decodeRaw } from './rawSave.js';

export const FORMAT = 'hsf-backup';
export const VERSION = 1;
export const CHECK_DB = 'hsf-backup-check', JOURNAL_DB = 'hsf-backup';
const MAX_BYTES = 128 * 1024 * 1024;
const SLOT_IDS = ['auto0', 'auto1', ...MANUAL_SLOTS];

// make: 保存領域を作る（無ければ）ために、そのモードの入れ物の list() を呼ぶ。作り方はここに写さない。
export const DATABASES = [
  { name: 'hsf-game', label: '高校', unit: '件', stores: { slots: 'id', chunks: 'key' }, make: (f) => createStore(f).list() },
  { name: 'hsf-success', label: 'サクセス', unit: '件', stores: { slots: 'id' }, unpack: unpackSuccess, make: (f) => createSuccessStore(f).list() },
  { name: 'hsf-pro', label: 'Jリーグ', unit: '件', stores: { slots: 'id' }, unpack: unpackPro, make: (f) => createProStore(f).list() },
  { name: 'hsf-national', label: '日本代表', unit: '件', stores: { slots: 'id' }, unpack: unpackNational, make: (f) => createNationalStore(f).list() },
  { name: 'hsf-hall', label: '殿堂', unit: '人', stores: { slots: 'id' }, unpack: unpackHall, make: (f) => createHallStore(f).list() },
  { name: 'hsf-shared', label: '戦術', unit: '件', stores: { tactics: 'id' }, make: (f) => createTacticsLibrary(f).list() },
];
const broken = () => new Error('ファイルが壊れているか、引っ越し用のファイルではありません');
const NEWER = '新しい版のデータが入っています。アプリを更新してください';

// ── IndexedDB の生の読み書き ──
function openDb(env, name, upgrade) {
  return new Promise((resolve, reject) => {
    if (!env.idb) { reject(new Error('このブラウザでは端末への保存が使えません')); return; }
    const req = upgrade ? env.idb.open(name, 1) : env.idb.open(name);
    if (upgrade) req.onupgradeneeded = () => upgrade(req.result);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('別の画面を閉じてからもう一度お試しください'));
  });
}
// work(tx) は同期でリクエストを出す。トランザクションは1つなので、その保存領域は全部書けるか何も書けないか。
async function transact(env, name, stores, mode, work, upgrade) {
  const db = await openDb(env, name, upgrade);
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      let value, failure;
      const fail = (error) => { failure = error; tx.abort(); };
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('保存できませんでした。空き容量を確認してください'));
      try { work(tx, (v) => { value = v; }, fail); } catch (error) { fail(error); }
    });
  } finally { db.close(); }
}
// tx の中の全 store を読んでから next(data) を呼ぶ
function readInTx(tx, names, next) {
  const data = {};
  let left = names.length;
  for (const name of names) {
    const req = tx.objectStore(name).getAll();
    req.onsuccess = () => { data[name] = req.result; if (--left === 0) next(data); };
  }
}
async function readDb(env, db) {
  await db.make(env.idb);
  const names = Object.keys(db.stores);
  return transact(env, db.name, names, 'readonly', (tx, set) => readInTx(tx, names, set));
}

// ── localStorage ──
function readLocal(storage) {
  const out = {};
  if (!storage) return out;
  for (let i = 0; i < storage.length; i++) { const key = storage.key(i); out[key] = storage.getItem(key); }
  return out;
}

// ── 検査 ──
const isVersionError = (e) => typeof e?.newer === 'boolean';
// 高校: 別の一時データベースに写して、いつもの読み込み（peek。何も書き換えない）で開く
async function checkGame(env, data, exporting) {
  const bad = [];
  const stores = DATABASES[0].stores;
  const upgrade = (db) => { for (const [name, keyPath] of Object.entries(stores)) db.createObjectStore(name, { keyPath }); };
  await dropDb(env, CHECK_DB);
  try {
    await transact(env, CHECK_DB, Object.keys(stores), 'readwrite', (tx) => {
      for (const name of Object.keys(stores)) for (const row of data[name]) tx.objectStore(name).put(row);
    }, upgrade);
    let opened;
    const factory = { open: () => (opened = env.idb.open(CHECK_DB, 1)) };
    const store = createStore(factory);
    try {
      for (const entry of await store.list()) {
        if (entry.newer) { if (!exporting) throw new Error(NEWER); continue; } // 書き出し側は止めない
        if (entry.unusable) continue; // 今の版が読めない旧版は、そのまま運ぶ
        try { await store.peek(entry.id); }
        catch (error) { if (error?.newer) { if (!exporting) throw new Error(NEWER); } else bad.push({ id: entry.id, error }); }
      }
    } finally { opened?.result?.close(); }
  } finally { await dropDb(env, CHECK_DB); }
  return bad;
}
function dropDb(env, name) {
  return new Promise((resolve) => {
    if (!env.idb.deleteDatabase) { resolve(); return; }
    const req = env.idb.deleteDatabase(name);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}
// 戻り値 = 開けなかったもの ['db/id']。exporting=false（読み込み側）では、新しい版は例外。
async function findBroken(env, dbs, exporting) {
  const out = [];
  for (const db of DATABASES) {
    const data = dbs[db.name];
    if (!data) continue;
    if (db.name === 'hsf-game') {
      if (data.slots.length) out.push(...(await checkGame(env, data, exporting)).map(({ id }) => `${db.name}/${id}`));
    } else if (db.name === 'hsf-shared') {
      for (const entry of data.tactics) {
        try {
          if (typeof entry.name !== 'string') throw new Error('名前');
          previewLibraryTactic(entry, entry.mode, { tactics: {}, formation: entry.formation });
        } catch { out.push(`${db.name}/${entry.id}`); }
      }
    } else {
      for (const row of data.slots) {
        try { db.unpack(row.data); }
        catch (error) {
          if (isVersionError(error)) { if (error.newer && !exporting) throw new Error(NEWER); }
          else out.push(`${db.name}/${row.id}`);
        }
      }
    }
  }
  return out;
}
// 入れ物の形（名前・枠・鍵）の検査
function checkShapeOf(body) {
  const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!object(body) || !object(body.dbs) || !object(body.local) || !Array.isArray(body.asis)) throw broken();
  if (!Object.values(body.local).every((v) => typeof v === 'string')) throw broken();
  for (const [name, data] of Object.entries(body.dbs)) {
    const db = DATABASES.find((d) => d.name === name);
    if (!db) throw new Error(NEWER);
    if (!object(data) || Object.keys(data).join() !== Object.keys(db.stores).join()) throw broken();
    for (const [store, keyPath] of Object.entries(db.stores)) {
      if (!Array.isArray(data[store])) throw broken();
      const keys = new Set();
      for (const row of data[store]) {
        const key = row?.[keyPath];
        if (keyPath === 'key' ? !(Array.isArray(key) && typeof key[0] === 'string') : typeof key !== 'string') throw broken();
        if (store === 'slots' && !Number.isFinite(row.revision)) throw broken();
        if (store === 'slots' && name !== 'hsf-game' && !(name === 'hsf-hall' ? key === 'manual1' : SLOT_IDS.includes(key))) throw broken();
        keys.add(JSON.stringify(key));
      }
      if (keys.size !== data[store].length) throw broken();
    }
  }
}

// ── 件数 ──
function countOf(db, data) {
  if (!data) return 0;
  if (db.name === 'hsf-shared') return data.tactics.length;
  if (db.name === 'hsf-hall') return data.slots.reduce((n, row) => n + (row.data?.players?.length ?? 0), 0);
  return data.slots.length;
}

// ── 書き出し ──
async function sha256(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}
async function gzip(text) {
  if (typeof CompressionStream === 'undefined') throw new Error('このブラウザは書き出しに対応していません');
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(stream).arrayBuffer()], { type: 'application/gzip' });
}
export async function snapshot(env) {
  const dbs = {};
  for (const db of DATABASES) dbs[db.name] = await readDb(env, db);
  return { dbs, local: readLocal(env.storage) };
}
export function createBackup(env) {
  return locked(env, async () => {
    await restore(env);
    const { dbs, local } = await snapshot(env);
    const items = DATABASES.map((db) => ({ label: db.label, unit: db.unit, count: countOf(db, dbs[db.name]) }))
      .concat({ label: '設定', unit: '件', count: Object.keys(local).length });
    if (items.every((i) => !i.count)) throw new Error('書き出すデータがありません');
    // 端末の中ですでに開けないものは、直さずそのまま運ぶ（読み込みで全体が弾かれないように印をつける）
    const asis = await findBroken(env, dbs, true);
    const body = await encodeRaw({ dbs, local, asis });
    const blob = await gzip(JSON.stringify({ format: FORMAT, version: VERSION, createdAt: Date.now(), sha256: await sha256(body), body }));
    return { blob, items, asis };
  });
}

// ── 読み込み（ここは何も書き換えない） ──
async function readText(file) {
  if (file.size > MAX_BYTES) throw new Error('ファイルが大きすぎます');
  const magic = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  let stream = file.stream();
  if (magic[0] === 0x1f && magic[1] === 0x8b) stream = stream.pipeThrough(new DecompressionStream('gzip'));
  const reader = stream.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, text = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > MAX_BYTES) { await reader.cancel(); throw new Error('ファイルが大きすぎます'); }
    text += decoder.decode(value, { stream: true });
  }
}
export async function readBackupFile(env, file) {
  let head;
  try { head = JSON.parse(await readText(file)); }
  catch (error) { throw error.message?.startsWith('ファイル') ? error : broken(); }
  if (head?.format !== FORMAT) throw broken();
  if (head.version !== VERSION) throw new Error(head.version > VERSION ? '新しい版のファイルです。アプリを更新してください' : 'この版のファイルは使えません');
  if (typeof head.body !== 'string' || await sha256(head.body) !== head.sha256) throw broken();
  let body;
  try { body = decodeRaw(head.body); } catch { throw broken(); }
  checkShapeOf(body);
  const bad = await findBroken(env, body.dbs, false);
  if (bad.some((id) => !body.asis.includes(id))) throw new Error('ファイルの中に壊れたデータがあります。何も変えていません');
  return body;
}

// ── 混ぜ方（ファイルの枠・IDは置き換え、端末にしかないものは残す） ──
// 残る枠より「新しい順」が後ろにならないように、取り込む枠の revision をずらす（順番は保つ）
function renumber(incoming, kept) {
  if (!incoming.length || !kept.length) return incoming;
  const top = Math.max(...kept.map((r) => r.revision)), low = Math.min(...incoming.map((r) => r.revision));
  return low > top ? incoming : incoming.map((r) => ({ ...r, revision: r.revision + top - low + 1 }));
}
// 戻り値: { put: {store: 行[]}, drop: {store: 鍵[]}, replaced: 置き換わる件数, skipped: 上限で入らない戦術の件数 }。書けない組み合わせは例外。
export function mergePlan(db, device, file) {
  const drop = {};
  if (db.name === 'hsf-shared') {
    // 端末にある戦術は残す。同じ ID は置き換え、新しい ID は空きの分だけ新しい順に入れる
    const had = new Set(device.tactics.map((t) => t.id));
    const same = file.tactics.filter((t) => had.has(t.id));
    const added = file.tactics.filter((t) => !had.has(t.id)).sort((a, b) => b.savedAt - a.savedAt);
    const fit = added.slice(0, Math.max(0, LIBRARY_LIMIT - had.size));
    return { put: { tactics: [...same, ...fit] }, drop, replaced: same.length, skipped: added.length - fit.length };
  }
  const ids = new Set(file.slots.map((r) => r.id));
  if (db.name === 'hsf-hall') {
    const mine = device.slots[0], theirs = file.slots[0];
    if (!theirs || !mine) return { put: { slots: file.slots }, drop, replaced: 0 };
    let hall, entries;
    try { hall = db.unpack(mine.data); entries = db.unpack(theirs.data).players; }
    catch { throw new Error('殿堂を合わせられません（版が違うか、壊れています）。何も変えていません'); }
    const merged = addPlayers(hall, entries), had = new Set(hall.players.map((p) => p.id));
    return { put: { slots: [{ ...theirs, revision: Math.max(mine.revision, theirs.revision) + 1, count: merged.players.length, data: merged }] }, drop,
      replaced: entries.filter((p) => had.has(p.id)).length };
  }
  const kept = device.slots.filter((r) => !ids.has(r.id));
  const newer = device.slots.some((r) => ids.has(r.id) && isNewer(db, r));
  if (newer) throw new Error(`${db.label}の保存がファイルより新しい版です。アプリを更新してください`);
  const put = { slots: renumber(file.slots, kept) };
  if (db.name === 'hsf-game') {
    // 置き換える枠の中身（両世代・途中の試合）は消してから入れる。移行前の退避は残す
    const all = new Set([...ids, ...file.chunks.map((c) => c.key[0])]);
    put.chunks = file.chunks;
    drop.chunks = device.chunks.filter((c) => all.has(c.key[0]) && c.key[1] !== 'backup').map((c) => c.key);
  }
  return { put, drop, replaced: device.slots.length - kept.length };
}
function isNewer(db, row) {
  if (db.name === 'hsf-game') return false; // 高校は list() の newer で見る（planImport）
  try { db.unpack(row.data); return false; } catch (error) { return error?.newer === true; }
}
// 確認画面に出す表。書けない組み合わせはここで弾く。
export async function planImport(env, body) {
  const now = await snapshot(env);
  const slotIds = new Set(body.dbs['hsf-game']?.slots.map((r) => r.id));
  for (const entry of await createStore(env.idb).list()) {
    if (entry.newer && slotIds.has(entry.id)) throw new Error('高校の保存がファイルより新しい版です。アプリを更新してください');
  }
  const items = DATABASES.map((db) => {
    const file = body.dbs[db.name];
    const { replaced = 0, skipped = 0 } = file ? mergePlan(db, now.dbs[db.name], file) : {};
    return { label: db.label, unit: db.unit, count: countOf(db, file), replaced, skipped };
  });
  const keys = Object.keys(body.local);
  items.push({ label: '設定', unit: '件', count: keys.length, replaced: keys.filter((k) => k in now.local && now.local[k] !== body.local[k]).length });
  return items;
}

// ── 書き込み ──
const journalUpgrade = (db) => db.createObjectStore('journal', { keyPath: 'id' });
const journal = (env, mode, work) => transact(env, JOURNAL_DB, ['journal'], mode, work, journalUpgrade);
function writeLocal(storage, values) {
  for (const [key, value] of Object.entries(values)) {
    if (value === null) storage.removeItem(key); else storage.setItem(key, value);
  }
}
// 控え（読み込む前の中身）が残っていれば、そのとおりに戻して控えを消す。戻したら true
async function restore(env) {
  const row = await journal(env, 'readonly', (tx, set) => {
    const req = tx.objectStore('journal').get('pending');
    req.onsuccess = () => set(req.result ?? null);
  });
  if (!row) return false;
  for (const db of DATABASES) {
    const before = row.dbs[db.name];
    if (!before) continue;
    await db.make(env.idb);
    await transact(env, db.name, Object.keys(db.stores), 'readwrite', (tx) => {
      for (const name of Object.keys(db.stores)) {
        const store = tx.objectStore(name);
        store.clear();
        for (const item of before[name]) store.put(item);
      }
    });
  }
  writeLocal(env.storage, row.local);
  await journal(env, 'readwrite', (tx) => { tx.objectStore('journal').delete('pending'); });
  return true;
}
function locked(env, job) { return env.locks ? env.locks.request('hsf-backup', job) : job(); }
export function recover(env) { return locked(env, () => restore(env)); }

export function applyBackup(env, body) {
  return locked(env, async () => {
    await restore(env);
    await planImport(env, body); // 確認のあとに端末側が変わっていないか、もう一度
    const now = await snapshot(env);
    const targets = DATABASES.filter((db) => body.dbs[db.name] && Object.values(body.dbs[db.name]).some((rows) => rows.length));
    const before = { id: 'pending', dbs: Object.fromEntries(targets.map((db) => [db.name, now.dbs[db.name]])),
      local: Object.fromEntries(Object.keys(body.local).map((k) => [k, now.local[k] ?? null])) };
    await journal(env, 'readwrite', (tx) => { tx.objectStore('journal').put(before); });
    let skipped = 0; // 上限で入らなかった戦術
    try {
      for (const db of targets) {
        const names = Object.keys(db.stores);
        await transact(env, db.name, names, 'readwrite', (tx, set, fail) => readInTx(tx, names, (device) => {
          try {
            const { put, drop, skipped: over = 0 } = mergePlan(db, device, body.dbs[db.name]);
            skipped += over;
            for (const [name, keys] of Object.entries(drop)) for (const key of keys) tx.objectStore(name).delete(key);
            for (const [name, rows] of Object.entries(put)) for (const row of rows) tx.objectStore(name).put(row);
          } catch (error) { fail(error); }
        }));
      }
      writeLocal(env.storage, body.local);
      await journal(env, 'readwrite', (tx) => { tx.objectStore('journal').delete('pending'); });
    } catch (error) {
      try { await restore(env); }
      catch { throw new Error('読み込みが途中で止まりました。画面を開き直すと元に戻します'); }
      throw new Error(`読み込めませんでした。元のままです（${error?.message || '保存の失敗'}）`);
    }
    return { skipped };
  });
}