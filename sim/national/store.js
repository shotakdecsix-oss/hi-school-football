// B23 の端末への保存（新しいデータベース hsf-national）。高校（hsf-game）・サクセス（hsf-success）・プロ（hsf-pro）のセーブには触らない。
// 枠: 自動2（交互）＋手動3。入れ物の中身は sim/slotStore.js（共有）。
import { createSlotStore, MANUAL_SLOTS } from '../slotStore.js';
import { VERSION, pack, unpack, NationalVersionError } from './save.js';

export const DB_NAME = 'hsf-national';
export const NATIONAL_SLOTS = MANUAL_SLOTS;
export const createNationalStore = (factory = globalThis.indexedDB) => createSlotStore(factory, {
  dbName: DB_NAME, version: VERSION, pack, unpack, VersionError: NationalVersionError, empty: '日本代表監督モードの自動セーブがありません',
  meta: (data) => ({ name: data.manager.name, mode: data.pool.mode, cycle: data.cycle.no, phase: data.phase }),
});
