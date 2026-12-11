// 端末への保存。高校モード（sim/store.js の 'hsf-game'）とは別のデータベースを使い、高校のセーブには触らない。
// 枠: 自動2（交互）＋手動3。入れ物の中身は sim/slotStore.js（プロモードと共有）。
import { VERSION, READABLE } from './consts.js';
import { pack, unpack, SuccessVersionError } from './save.js';
import { createSlotStore, MANUAL_SLOTS } from '../slotStore.js';

export const DB_NAME = 'hsf-success';
export const DEBUG_DB_NAME = 'hsf-success-debug'; // テスト用（?debug=nt）。通常のセーブとは別のデータベース
export const SUCCESS_SLOTS = MANUAL_SLOTS;

export const createSuccessStore = (factory = globalThis.indexedDB, dbName = DB_NAME) => createSlotStore(factory, {
  dbName, version: VERSION, readable: READABLE, pack, unpack, VersionError: SuccessVersionError, empty: 'サクセスの自動セーブがありません',
  meta: (data) => ({ name: data.hero.name.join(' '), club: data.club?.name ?? null, season: data.season, round: data.round, phase: data.phase }),
});
