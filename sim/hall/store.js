// 殿堂の端末への保存（新しいデータベース hsf-hall。枠は1つ）。高校・サクセス・プロ・日本代表のセーブには触らない。
// 版の保護は共有の入れ物（sim/slotStore.js）のとおり: 版が違うものは読まない・上書きしない。まるごと消す口は出さない。
import { createSlotStore } from '../slotStore.js';
import { VERSION, pack, unpack, HallVersionError, emptyHall, addPlayers, removePlayer } from './save.js';

export const DB_NAME = 'hsf-hall';
const SLOT = 'manual1';

export function createHallStore(factory = globalThis.indexedDB) {
  const slots = createSlotStore(factory, { dbName: DB_NAME, version: VERSION, pack, unpack, VersionError: HallVersionError,
    empty: '殿堂は空です', meta: (data) => ({ count: data.players.length }) });
  const read = async () => {
    const row = (await slots.list()).find((s) => s.id === SLOT);
    return { hall: row ? await slots.load(SLOT) : emptyHall(), revision: row?.revision ?? null };
  };
  // 読んでから書くまでを順番に処理する。別の画面が先に書いていたら、上書きせずに例外にする。
  let queue = Promise.resolve();
  const update = (change) => {
    const task = queue.then(async () => {
      const { hall, revision } = await read(), next = change(hall);
      await slots.save(next, SLOT, revision);
      return next;
    });
    queue = task.catch(() => {});
    return task;
  };
  return {
    load: async () => (await read()).hall,
    list: async () => (await read()).hall.players,
    add: (entries) => update((hall) => addPlayers(hall, entries)), // ファイルの読み込みも同じ（id ごとに上書きで統合）
    remove: (id) => update((hall) => removePlayer(hall, id)),
  };
}
