import { pack, unpack, unpackRaw } from './save.js';
import { SCHEMA_VERSION } from './state.js';
import { assertState } from './check.js';
import { fillMissingShirtNumbers } from './players.js';

const AUTO = ['auto0', 'auto1'];
export const GAME_SLOTS = ['manual1', 'manual2', 'manual3', 'manual4', 'manual5'];
export const slotLabel = id => `スロット ${GAME_SLOTS.indexOf(id) + 1}`;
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
  function list() {
    return transact('slots', 'readonly', (tx, resolve, reject) => {
      const req = tx.objectStore('slots').getAll();
      tx.oncomplete = () => resolve(req.result.sort((a, b) => b.revision - a.revision));
      tx.onabort = () => reject(tx.error || new Error('保存一覧を読めません'));
    });
  }
  // 書き込みの衝突を避ける。worldとarchiveと一覧は1トランザクション。
  let queue = Promise.resolve();
  function write(data, requested, expectedRevision) {
    const frozen = structuredClone(data);
    const task = queue.then(() => transact(['slots', 'chunks'], 'readwrite', (tx, resolve, reject) => {
        const slots = tx.objectStore('slots'), chunks = tx.objectStore('chunks');
        const req = slots.getAll();
        let saved;
        req.onsuccess = () => {
          const all = req.result.sort((a, b) => b.revision - a.revision);
          const last = all.find(s => AUTO.includes(s.id));
          const id = requested === 'auto' ? (last?.id === 'auto0' ? 'auto1' : 'auto0') : requested;
          const previous=all.find(s=>s.id===id);
          if(expectedRevision!==undefined&&(previous?.revision??null)!==expectedRevision){
            reject(new Error('このスロットは別の操作で更新されました。保存一覧から開き直してください'));
            tx.abort();
            return;
          }
          saved = { id, revision: (all[0]?.revision || 0) + 1, savedAt: Date.now(), day: frozen.world.clock.day,
            school: frozen.world.schools[frozen.world.ownSchool]?.name };
          slots.put(saved);
          const { archive, ...world } = frozen;
          chunks.put({ key: [id, 'world'], value: world });
          chunks.put({ key: [id, 'archive'], value: archive });
        };
        tx.oncomplete = () => resolve(saved);
        tx.onabort = () => reject(tx.error || new Error('保存できませんでした。空き容量・ブラウザ設定を確認してください'));
    }));
    queue = task.catch(() => {});
    return task;
  }
  function readRaw(id) {
    return transact('chunks', 'readonly', (tx, resolve, reject) => {
      const chunks = tx.objectStore('chunks');
      const world = chunks.get([id, 'world']), archive = chunks.get([id, 'archive']);
      tx.oncomplete = () => {
        if (!world.result || !archive.result) reject(new Error('保存データがありません'));
        else resolve({ ...world.result.value, archive: archive.result.value });
      };
      tx.onabort = () => reject(tx.error || new Error('保存データを読めません'));
    });
  }
  // 大会名の「（検証版）」「（試験版）」は表示しない（古いセーブも読み込み時に外す。保存データの版・中身の検査は変えない）
  const plainNames = state => { for (const c of Object.values(state?.comps || {})) if (typeof c?.name === 'string') c.name = c.name.replace(/（(?:検証版|試験版)）/g, ''); return state; };
  async function loadData(data) {
    const raw = unpackRaw(data);
    // 新版はbackupも変更せず拒否。旧版は変換前の原本を退避する。
    if (raw.meta.schemaVersion > SCHEMA_VERSION) return unpack(data);
    assertState(fillMissingShirtNumbers(raw));
    if (raw.meta.schemaVersion < SCHEMA_VERSION) await write(data, 'backup');
    return plainNames(unpack(data));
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
    list, latest, load, loadData,
    save(state, id = 'auto', expectedRevision) {
      if (id !== 'auto' && !GAME_SLOTS.includes(id)) throw new Error('保存枠が不正です');
      return write(pack(state), id, expectedRevision);
    },
    async importData(data) {
      const state = await loadData(data);
      await write(pack(state), 'auto');
      return state;
    }
  };
}
