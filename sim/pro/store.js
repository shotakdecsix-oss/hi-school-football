// Jリーグモードの端末への保存（新しいデータベース hsf-pro）。高校・サクセスのセーブには触らない。
import { createSlotStore, MANUAL_SLOTS } from '../slotStore.js';
import { VERSION } from './consts.js';
import { pack, unpack, ProVersionError } from './save.js';

export const DB_NAME = 'hsf-pro';
export const PRO_SLOTS = MANUAL_SLOTS;
export const createProStore = (factory = globalThis.indexedDB) => createSlotStore(factory, {
  dbName: DB_NAME, version: VERSION, pack, unpack, VersionError: ProVersionError, empty: 'Jリーグモードの自動セーブがありません',
  meta: (data) => ({ name: data.club.name, season: data.season, round: data.round, phase: data.phase }),
});
