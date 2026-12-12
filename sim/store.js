import { checkSchema, SaveVersionError } from './save.js';
import { assertState } from './check.js';
import { SCHEMA_VERSION } from './state.js';
import { splitState, joinState } from './cold.js';
import { readableSchema, migrateState } from './migrate.js';
import { encodeRaw } from './rawSave.js';

export const GAME_SLOTS = ['manual1', 'manual2', 'manual3', 'manual4', 'manual5'];
export const slotLabel = id => GAME_SLOTS.includes(id) ? `スロット ${GAME_SLOTS.indexOf(id) + 1}` : '旧セーブ';
const LAYOUT = 2;
const other = key => key === 'a' ? 'b' : 'a';
const slotRange = id => IDBKeyRange.bound([id], [id, []]);

// 保存の入れ物（IndexedDB）。1スロットの中身:
//   [id,'world',a|b]  熱い側（毎日変わる）。日が替わるたびに a/b を入れ替え、前の日の最後の保存を残す（2世代）。
//   [id,'archive',rev] 冷たい側（終わった年度の記録）。年度更新で rev が変わるときだけ書く（gzip）。
//   [id,'live']        公式戦の途中保存（試合の終わりに消す）。
//   [id,'backup',版]  古い版のセーブを初めて開くとき、変換の前の中身を1回だけ退避（スロットの削除で一緒に消える）。
export function createStore(factory = globalThis.indexedDB) {
  let opening, connected;
  function invalidate(db) {
    // 古い接続のcloseイベントで、新しい接続を破棄しない。
    if (connected === db) { connected = null; opening = null; }
  }
  function open() {
    if (!factory) return Promise.reject(new Error('このブラウザでは端末への保存が使えません'));
    if (!opening) opening = new Promise((resolve, reject) => {
      const req = factory.open('hsf-game', 1);
      let abandoned = false;
      req.onupgradeneeded = () => {
        req.result.createObjectStore('slots', { keyPath: 'id' });
        req.result.createObjectStore('chunks', { keyPath: 'key' });
      };
      req.onsuccess = () => {
        const db = req.result;
        if (abandoned) { db.close(); return; }
        connected = db;
        db.onclose = () => invalidate(db);
        db.onversionchange = () => { invalidate(db); db.close(); };
        resolve(db);
      };
      req.onerror = () => { opening = null; reject(req.error); };
      req.onblocked = () => { abandoned = true; opening = null; reject(new Error('別の画面を閉じてから保存を再試行してください')); };
    });
    return opening;
  }
  async function transact(names, mode, work) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const db = await open();
      let tx;
      try { tx = db.transaction(names, mode); }
      catch (error) {
        // close通知より先に、閉じかけた接続へのtransactionが失敗する場合もある。
        // リクエストをまだ発行していないため、この時点だけ安全に再試行できる。
        if (error.name !== 'InvalidStateError') throw error;
        invalidate(db); db.close();
        if (attempt === 1) throw new Error('保存用の接続を再開できません。画面を開き直して、もう一度お試しください');
        continue;
      }
      // transaction作成と最初のrequestは同じ同期スタックで発行する。
      return new Promise((resolve, reject) => work(tx, resolve, reject));
    }
  }

  async function compress(value) {
    if (typeof CompressionStream === 'undefined') return { raw: value };
    const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('gzip'));
    return { gz: new Uint8Array(await new Response(stream).arrayBuffer()) };
  }
  async function decompress(stored) {
    if (!stored) throw new Error('保存データがありません');
    if (stored.raw) return stored.raw;
    const stream = new Blob([stored.gz]).stream().pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(await new Response(stream).text());
  }

  const legacyCache = new Map();
  function legacySchema(rec) {
    const key = `${rec.id}:${rec.revision}`;
    if (!legacyCache.has(key)) legacyCache.set(key, transact('chunks', 'readonly', (tx, resolve) => {
      const req = tx.objectStore('chunks').get([rec.id, 'world']);
      tx.oncomplete = () => resolve(req.result?.value?.meta?.schemaVersion ?? req.result?.value?.schemaVersion ?? 0);
      tx.onabort = () => resolve(0);
    }));
    return legacyCache.get(key);
  }
  function rawSlots() {
    return transact('slots', 'readonly', (tx, resolve, reject) => {
      const req = tx.objectStore('slots').getAll();
      tx.oncomplete = () => resolve(req.result.sort((a, b) => b.revision - a.revision));
      tx.onabort = () => reject(tx.error || new Error('保存一覧を読めません'));
    });
  }
  // 版が違うセーブも一覧に出す（unusable）。開かない・書き換えない。
  async function list() {
    const all = await rawSlots();
    return Promise.all(all.map(async rec => {
      const schema = rec.layout === LAYOUT ? rec.schema : await legacySchema(rec);
      return { ...rec, schema, unusable: !readableSchema(schema, SCHEMA_VERSION) || rec.layout !== LAYOUT, newer: schema > SCHEMA_VERSION };
    }));
  }

  // 書き込みの衝突を避ける。
  let queue = Promise.resolve();
  function enqueue(job) { const task = queue.then(job); queue = task.catch(() => {}); return task; }

  function write(state, id, expectedRevision) {
    assertState(state);
    const { meta, world, archive } = splitState(state, true);
    const rev = meta.archiveRev ?? 0, day = world.clock.day, school = world.schools[world.ownSchool]?.name;
    return enqueue(async () => {
      const before = (await rawSlots()).find(s => s.id === id);
      const have = before?.layout === LAYOUT ? Object.values(before.revs) : [];
      const packed = have.includes(rev) ? null : await compress(archive);
      return transact(['slots', 'chunks'], 'readwrite', (tx, resolve, reject) => {
        const slots = tx.objectStore('slots'), chunks = tx.objectStore('chunks');
        const req = slots.getAll();
        let saved;
        req.onsuccess = () => {
          const all = req.result.sort((a, b) => b.revision - a.revision);
          const prev = all.find(s => s.id === id);
          const fail = message => { reject(new Error(message)); tx.abort(); };
          if (expectedRevision !== undefined && (prev?.revision ?? null) !== expectedRevision) return fail('このスロットは別の操作で更新されました。保存一覧から開き直してください');
          if (prev && prev.layout !== LAYOUT) return fail('使えない版のセーブが入っています。削除してから保存してください');
          if (packed === null && !(prev && Object.values(prev.revs).includes(rev))) return fail('保存の状態が変わりました。もう一度お試しください');
          // 同じ日の保存は同じ側へ上書き。日が替わったら反対側へ書き、前の日の最後の保存を残す。
          const key = !prev ? 'a' : prev.days[prev.cur] === day ? prev.cur : other(prev.cur);
          const keep = prev ? { ...prev.revs } : {}, keepDays = prev ? { ...prev.days } : {};
          keep[key] = rev; keepDays[key] = day;
          saved = { id, layout: LAYOUT, revision: (all[0]?.revision || 0) + 1, savedAt: Date.now(), day, school,
            schema: meta.schemaVersion, cur: key, revs: keep, days: keepDays };
          slots.put(saved);
          chunks.put({ key: [id, 'world', key], value: { meta, world } });
          if (packed) chunks.put({ key: [id, 'archive', rev], value: packed });
          const used = Object.values(keep);
          for (const old of prev ? Object.values(prev.revs) : []) if (!used.includes(old)) chunks.delete([id, 'archive', old]);
        };
        tx.oncomplete = () => resolve(saved);
        tx.onabort = () => reject(tx.error || new Error('保存できませんでした。空き容量・ブラウザ設定を確認してください'));
      });
    });
  }

  function readSide(id, key, rev) {
    return transact('chunks', 'readonly', (tx, resolve, reject) => {
      const chunks = tx.objectStore('chunks');
      const world = chunks.get([id, 'world', key]), archive = chunks.get([id, 'archive', rev]);
      tx.oncomplete = () => resolve({ world: world.result?.value, archive: archive.result?.value });
      tx.onabort = () => reject(tx.error || new Error('保存データを読めません'));
    });
  }
  async function loadSide(rec, key) {
    const { world, archive } = await readSide(rec.id, key, rec.revs[key]);
    if (!world?.meta || !world.world) throw new Error('保存データがありません');
    checkSchema(world.meta.schemaVersion);
    // 古い版（21 以降）は現在の版まで移行して返す。保存し直すまで保存先の中身は書き換えない。
    return assertState(migrateState(joinState({ meta: world.meta, world: world.world, archive: await decompress(archive) }), SCHEMA_VERSION));
  }
  // 変換の前の原本を、版ごとに1回だけ退避する（両側 a/b とその冷たい側をそのまま写す）。
  function backupLegacy(rec) {
    return enqueue(() => transact('chunks', 'readwrite', (tx, resolve, reject) => {
      const chunks = tx.objectStore('chunks'), key = [rec.id, 'backup', rec.schema];
      const have = chunks.get(key);
      have.onsuccess = () => {
        if (have.result) return;
        const keys = [...Object.keys(rec.revs).map(k => [rec.id, 'world', k]), ...Object.values(rec.revs).map(r => [rec.id, 'archive', r])];
        const got = keys.map(k => chunks.get(k));
        let left = got.length;
        for (const req of got) req.onsuccess = () => {
          if (--left === 0) chunks.put({ key, value: { from: rec.schema, backedUpAt: Date.now(), slot: rec, chunks: got.map((r, i) => ({ key: keys[i], value: r.result?.value })).filter(c => c.value !== undefined) } });
        };
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('移行前の退避ができませんでした'));
    }));
  }
  // 読めなければ前の日の保存へ戻り、recovered で知らせる（黙って戻さない）。版違いは戻さない。
  async function read(id, backup) {
    const rec = (await rawSlots()).find(s => s.id === id);
    if (!rec) throw new Error('保存データがありません');
    if (rec.layout !== LAYOUT) throw new SaveVersionError(await legacySchema(rec));
    if (backup && rec.schema < SCHEMA_VERSION) await backupLegacy(rec);
    try { return { state: await loadSide(rec, rec.cur), recovered: false }; }
    catch (error) {
      if (error instanceof SaveVersionError || rec.revs[other(rec.cur)] === undefined) throw error;
      return { state: await loadSide(rec, other(rec.cur)), recovered: true, day: rec.days[other(rec.cur)] };
    }
  }

  const load = id => read(id, true);
  // 読むだけ（サクセスが高校のセーブを読む。B69）。load と同じ結果を返し、移行前の退避も含めて何も書かない。
  const peek = id => read(id, false);

  function remove(id) {
    return enqueue(() => transact(['slots', 'chunks'], 'readwrite', (tx, resolve, reject) => {
      tx.objectStore('slots').delete(id);
      tx.objectStore('chunks').delete(slotRange(id));
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('削除できませんでした'));
    }));
  }

  // 公式戦の途中保存。
  function putLive(id, value) {
    return enqueue(() => transact('chunks', 'readwrite', (tx, resolve, reject) => {
      const chunks = tx.objectStore('chunks');
      if (value) chunks.put({ key: [id, 'live'], value }); else chunks.delete([id, 'live']);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('途中保存できませんでした'));
    }));
  }
  function loadLive(id) {
    return transact('chunks', 'readonly', (tx, resolve, reject) => {
      const req = tx.objectStore('chunks').get([id, 'live']);
      tx.oncomplete = () => resolve(req.result?.value ?? null);
      tx.onabort = () => reject(tx.error || new Error('途中保存を読めません'));
    });
  }

  function check(id) { if (!GAME_SLOTS.includes(id)) throw new Error('保存枠が不正です'); }
  async function exportRaw() {
    if (!factory) throw new Error('このブラウザでは端末への保存が使えません');
    const db = await new Promise((resolve, reject) => {
      const req = factory.open('hsf-game');
      // 空の端末で呼んだ場合も、新しい保存領域は作らない。
      req.onupgradeneeded = () => req.transaction.abort();
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
      req.onblocked = () => reject(new Error('別の画面を閉じてからもう一度お試しください'));
    });
    let data;
    try {
      data = await new Promise((resolve, reject) => {
        const tx = db.transaction(['slots', 'chunks'], 'readonly');
        const slots = tx.objectStore('slots').getAll();
        const chunks = tx.objectStore('chunks').getAll();
        tx.oncomplete = () => resolve({ slots: slots.result, chunks: chunks.result });
        tx.onabort = () => reject(tx.error || new Error('保存データを読めません'));
      });
    } finally {
      db.close();
    }
    return encodeRaw(data);
  }

  return {
    list, load, peek, remove, loadLive, exportRaw,
    save(state, id, expectedRevision) { check(id); return write(state, id, expectedRevision); },
    saveLive(id, value) { check(id); return putLive(id, value); },
    clearLive(id) { check(id); return putLive(id, null); },
    // 使える全スロットの状態（一括書き出し用）
    async exportAll() {
      const out = [];
      for (const entry of await list()) if (!entry.unusable && GAME_SLOTS.includes(entry.id)) out.push({ id: entry.id, state: (await load(entry.id)).state });
      return out;
    }
  };
}
