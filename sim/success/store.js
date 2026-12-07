// 端末への保存。高校モード（sim/store.js の 'hsf-game'）とは別のデータベースを使い、高校のセーブには触らない。
// 枠: 自動2（交互）＋手動3。
import { VERSION } from './consts.js';
import { pack, unpack, SuccessVersionError } from './save.js';

export const DB_NAME = 'hsf-success';
export const DEBUG_DB_NAME = 'hsf-success-debug'; // テスト用（?debug=nt）。通常のセーブとは別のデータベース
const AUTO = ['auto0', 'auto1'];
export const SUCCESS_SLOTS = ['manual1', 'manual2', 'manual3'];

export function createSuccessStore(factory = globalThis.indexedDB, dbName = DB_NAME) {
  let opening;
  function open() {
    if (!factory) return Promise.reject(new Error('このブラウザでは端末への保存が使えません'));
    if (!opening) opening = new Promise((resolve, reject) => {
      const req = factory.open(dbName, 1);
      let abandoned = false;
      req.onupgradeneeded = () => { req.result.createObjectStore('slots', { keyPath: 'id' }); };
      req.onsuccess = () => {
        const db = req.result;
        if (abandoned) { db.close(); return; }
        db.onclose = () => { opening = null; };
        db.onversionchange = () => { opening = null; db.close(); };
        resolve(db);
      };
      req.onerror = () => { opening = null; reject(req.error); };
      req.onblocked = () => { abandoned = true; opening = null; reject(new Error('別の画面を閉じてから保存を再試行してください')); };
    });
    return opening;
  }
  async function transact(mode, work) {
    for (let attempt = 0; ; attempt++) {
      const db = await open();
      let tx;
      try { tx = db.transaction('slots', mode); }
      catch (error) {
        // 閉じかけた接続。リクエストの発行前なので、開き直して1回だけ再試行する。
        if (error.name !== 'InvalidStateError' || attempt) throw error;
        opening = null; db.close(); continue;
      }
      return new Promise((resolve, reject) => work(tx, resolve, reject));
    }
  }
  const all = () => transact('readonly', (tx, resolve, reject) => {
    const req = tx.objectStore('slots').getAll();
    tx.oncomplete = () => resolve(req.result.sort((a, b) => b.revision - a.revision));
    tx.onabort = () => reject(tx.error || new Error('保存一覧を読めません'));
  });
  // 版が違うセーブも一覧に出す（unusable）。開かない・書き換えない。
  const schemaOf = (row) => (Number.isSafeInteger(row.data?.version) ? row.data.version : 0);
  const summary = ({ data, ...info }) => { const schema = schemaOf({ data }); return { ...info, schema, unusable: schema !== VERSION, newer: schema > VERSION }; };
  const list = async () => (await all()).map(summary);
  let queue = Promise.resolve();
  async function save(state, requested = 'auto', expectedRevision) {
    if (requested !== 'auto' && !SUCCESS_SLOTS.includes(requested)) throw new Error('保存枠が不正です');
    const data = pack(state);
    const usable = (row) => !row || schemaOf(row) === VERSION; // 空きか、今の版のセーブだけ上書きできる
    const task = queue.then(() => transact('readwrite', (tx, resolve, reject) => {
      const slots = tx.objectStore('slots'), req = slots.getAll();
      let saved;
      req.onsuccess = () => {
        const rows = req.result.sort((a, b) => b.revision - a.revision);
        const last = rows.find((s) => AUTO.includes(s.id) && usable(s)), row = (id) => rows.find((s) => s.id === id);
        // 自動: いつもは新しくない方の枠へ。そこが旧版でふさがっていれば、使える最新の枠へ。どちらも使えなければ保存しない
        const other = last?.id === 'auto0' ? 'auto1' : 'auto0';
        const id = requested === 'auto' ? (usable(row(other)) ? other : last?.id) : requested;
        if (!id || !usable(row(id))) {
          reject(Object.assign(new Error('旧版のセーブが保存枠をふさいでいます。使えない旧版のセーブを削除してください'), { code: 'blocked' }));
          tx.abort();
          return;
        }
        if (expectedRevision !== undefined && (rows.find((s) => s.id === id)?.revision ?? null) !== expectedRevision) {
          reject(new Error('このスロットは別の操作で更新されました。保存一覧から開き直してください'));
          tx.abort();
          return;
        }
        saved = { id, revision: (rows[0]?.revision || 0) + 1, savedAt: Date.now(), name: data.hero.name.join(' '),
          club: data.club?.name ?? null, season: data.season, round: data.round, phase: data.phase };
        slots.put({ ...saved, data });
      };
      tx.oncomplete = () => resolve(saved);
      tx.onabort = () => reject(tx.error || new Error('保存できませんでした。空き容量・ブラウザ設定を確認してください'));
    }));
    queue = task.catch(() => {});
    return task;
  }
  async function load(id) {
    const row = (await all()).find((s) => s.id === id);
    if (!row) throw new Error('保存データがありません');
    return unpack(row.data);
  }
  async function latest() {
    const rows = (await all()).filter((s) => AUTO.includes(s.id));
    let lastError;
    for (let i = 0; i < rows.length; i++) {
      // 最新の自動枠が使えない版なら、古い枠へ黙って戻さない（読めないセーブが新しい版でも旧版でも止める）
      if (schemaOf(rows[i]) !== VERSION) { if (i === 0) throw new SuccessVersionError(schemaOf(rows[i])); continue; }
      try { return { state: unpack(rows[i].data), recovered: i > 0 }; } catch (error) { lastError = error; }
    }
    throw lastError || new Error('サクセスの自動セーブがありません');
  }
  // 削除は本人の操作だけ（確認は画面）。ここは枠を消すだけで、版は見ない。
  async function remove(id) {
    if (!AUTO.includes(id) && !SUCCESS_SLOTS.includes(id)) throw new Error('保存枠が不正です');
    const task = queue.then(() => transact('readwrite', (tx, resolve, reject) => {
      tx.objectStore('slots').delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onabort = () => reject(tx.error || new Error('削除できませんでした'));
    }));
    queue = task.catch(() => {});
    return task;
  }
  return { list, save, load, latest, remove };
}
