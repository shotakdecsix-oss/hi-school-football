import { pack, unpack, unpackRaw } from './save.js';
import { SCHEMA_VERSION } from './state.js';
import { assertState } from './check.js';

const AUTO = ['auto0', 'auto1'];
const MANUAL = ['manual1', 'manual2', 'manual3'];
export function createStore(factory = globalThis.indexedDB) {
  let opening;
  function open() {
    if (!factory) return Promise.reject(new Error('このブラウザでは端末への保存が使えません'));
    if (!opening) opening = new Promise((resolve, reject) => {
      const req = factory.open('hsf-game', 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('slots', { keyPath: 'id' });
        req.result.createObjectStore('chunks', { keyPath: 'key' });
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); opening = null; };
        resolve(db);
      };
      req.onerror = () => { opening = null; reject(req.error); };
      req.onblocked = () => { opening = null; reject(new Error('別の画面を閉じてから保存を再試行してください')); };
    });
    return opening;
  }
  async function list() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('slots');
      const req = tx.objectStore('slots').getAll();
      tx.oncomplete = () => resolve(req.result.sort((a, b) => b.revision - a.revision));
      tx.onabort = () => reject(tx.error || new Error('保存一覧を読めません'));
    });
  }
  // 書き込みの衝突を避ける。worldとarchiveと一覧は1トランザクション。
  let queue = Promise.resolve();
  function write(data, requested) {
    const frozen = structuredClone(data);
    const task = queue.then(async () => {
      const db = await open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['slots', 'chunks'], 'readwrite');
        const slots = tx.objectStore('slots'), chunks = tx.objectStore('chunks');
        const req = slots.getAll();
        let saved;
        req.onsuccess = () => {
          const all = req.result.sort((a, b) => b.revision - a.revision);
          const last = all.find(s => AUTO.includes(s.id));
          const id = requested === 'auto' ? (last?.id === 'auto0' ? 'auto1' : 'auto0') : requested;
          saved = { id, revision: (all[0]?.revision || 0) + 1, savedAt: Date.now(), day: frozen.world.clock.day };
          slots.put(saved);
          const { archive, ...world } = frozen;
          chunks.put({ key: [id, 'world'], value: world });
          chunks.put({ key: [id, 'archive'], value: archive });
        };
        tx.oncomplete = () => resolve(saved);
        tx.onabort = () => reject(tx.error || new Error('保存できませんでした。空き容量・ブラウザ設定を確認してください'));
      });
    });
    queue = task.catch(() => {});
    return task;
  }
  async function readRaw(id) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('chunks');
      const chunks = tx.objectStore('chunks');
      const world = chunks.get([id, 'world']), archive = chunks.get([id, 'archive']);
      tx.oncomplete = () => {
        if (!world.result || !archive.result) reject(new Error('保存データがありません'));
        else resolve({ ...world.result.value, archive: archive.result.value });
      };
      tx.onabort = () => reject(tx.error || new Error('保存データを読めません'));
    });
  }
  async function loadData(data) {
    const raw = unpackRaw(data);
    // 新版はbackupも変更せず拒否。旧版は変換前の原本を退避する。
    if (raw.meta.schemaVersion > SCHEMA_VERSION) return unpack(data);
    assertState(raw);
    if (raw.meta.schemaVersion < SCHEMA_VERSION) await write(data, 'backup');
    return unpack(data);
  }
  async function load(id) { return loadData(await readRaw(id)); }
  async function latest() {
    const slots = (await list()).filter(s => AUTO.includes(s.id));
    let lastError;
    for (let i = 0; i < slots.length; i++) {
      try { return { state: await load(slots[i].id), recovered: i > 0 }; }
      catch (error) {
        // 新版があるときは古い枠へ黙って戻さない。
        if (error.message.includes('新しい版')) throw error;
        lastError = error;
      }
    }
    throw lastError || new Error('自動セーブがありません。「新しく始める」を選んでください');
  }
  return {
    list, latest, load,
    save(state, id = 'auto') {
      if (id !== 'auto' && !MANUAL.includes(id)) throw new Error('保存枠が不正です');
      return write(pack(state), id);
    },
    async importData(data) {
      const state = await loadData(data);
      await write(pack(state), 'auto');
      return state;
    }
  };
}
