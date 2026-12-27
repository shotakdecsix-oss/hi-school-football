import { FORMATIONS } from '../data/formations.js';
import { checkShape } from '../data/shape.js';
import { TACTICS } from '../data/tactics.js';
import { shapeNearest, normRoles, validZones } from './friendly.js';

export const LIBRARY_LIMIT = 30;
export const LIBRARY_NAME_MAX = 24;
export const LIBRARY_MODES = { school: '高校', pro: 'Jリーグ', national: '日本代表' };
const VERSION = 1;
const DB_NAME = 'hsf-shared';
const STORE = 'tactics';
const NO_STORAGE = 'このブラウザでは端末保存（IndexedDB）が使えません';
const INSTRUCTIONS = new Set(TACTICS.map(({ key }) => key));
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function checkedName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > LIBRARY_NAME_MAX) throw new Error('名前は1〜24文字で入力してください');
  return name;
}

function checkedInstructions(tactics) {
  if (!isObject(tactics)) throw new Error('指示の形式が不正です');
  for (const [key, value] of Object.entries(tactics)) {
    if (!INSTRUCTIONS.has(key)) throw new Error('未知の指示があるため使えません');
    if (!Number.isFinite(value) || value < -1 || value > 1) throw new Error('指示に範囲外または数値以外の値があります');
  }
  if (!Object.keys(tactics).length) throw new Error('指示が空です');
  return { ...tactics };
}

// 画面の下書きだけを更新する。選手や個人指示などは受け取り側の値を使う。
export function previewLibraryTactic(entry, mode, setup) {
  if (!Object.hasOwn(LIBRARY_MODES, mode) || entry?.version !== VERSION || !Object.hasOwn(LIBRARY_MODES, entry.mode)) {
    throw new Error('この戦術は対応していない形式です');
  }
  const tactics = { ...setup.tactics, ...checkedInstructions(entry.tactics) };
  if (typeof entry.formation !== 'string' || !entry.formation) throw new Error('陣形の形式が不正です');
  const shape = entry.shape === undefined ? undefined : checkShape(entry.shape);
  if (!Object.hasOwn(FORMATIONS, entry.formation)) {
    return { setup: { ...setup, tactics }, warning: '指示のみ反映します。陣形は現在のままです。6局面の配置・役割も反映されません。' };
  }
  const formation = shape ? shapeNearest(shape).name : entry.formation;
  if (entry.zones != null && !validZones(entry.zones)) throw new Error('ゾーン配置が不正です');
  if (entry.roles != null) { try { normRoles(formation, entry.roles, shape); } catch { throw new Error('役割が不正です'); } }
  const next = { ...setup, tactics, formation };
  if ((formation !== setup.formation || JSON.stringify(shape) !== JSON.stringify(setup.shape))) {
    // 陣形を変更するときは配置にひもづく設定を標準に戻す（戦術画面の陣形選択と同じ）。
    Object.assign(next, { shape: structuredClone(shape), roles: undefined, zones: undefined, zones10: undefined });
  }
  {
    if (entry.zones !== undefined) next.zones = entry.zones === null ? undefined : structuredClone(entry.zones);
    if (entry.roles !== undefined) next.roles = entry.roles === null ? undefined : structuredClone(entry.roles);
  }
  return { setup: next, warning: '' };
}

// 名チームの個人指示は持ち場から今の選手へ写す。既存の他選手の指示は残す。
export function previewClassicTactic(entry, mode, setup, includeInstructions = false) {
  if (!entry.modes?.includes(mode)) throw new Error('このモードでは使えません');
  const result = previewLibraryTactic({ ...entry, mode, roles: entry.roles ?? null }, mode, setup);
  if (includeInstructions && entry.instrBySlot) {
    const ids = setup.selection ?? setup.starters;
    const instr = structuredClone(setup.instr ?? {});
    for (const [slot, value] of Object.entries(entry.instrBySlot)) {
      const id = ids?.[Number(slot)];
      if (id) instr[id] = { ...(instr[id] ?? {}), ...structuredClone(value) };
    }
    result.setup.instr = instr;
  }
  return result;
}

export function createTacticsLibrary(factory = globalThis.indexedDB) {
  const available = typeof factory?.open === 'function';
  function open() {
    return new Promise((resolve, reject) => {
      if (!available) { reject(new Error(NO_STORAGE)); return; }
      const req = factory.open(DB_NAME, VERSION);
      let blocked = false;
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
      req.onsuccess = () => { if (blocked) req.result.close(); else resolve(req.result); };
      req.onerror = () => reject(req.error);
      req.onblocked = () => { blocked = true; reject(new Error('別の画面を閉じてから再試行してください')); };
    });
  }
  async function transact(mode, work) {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        let value, error;
        const set = (result) => { value = result; };
        const fail = (cause) => { error = cause; tx.abort(); };
        tx.oncomplete = () => resolve(value);
        tx.onabort = () => reject(error ?? tx.error ?? new Error('端末への保存に失敗しました'));
        try { work(tx.objectStore(STORE), set, fail); } catch (cause) { fail(cause); }
      });
    } finally {
      db.close();
    }
  }
  return {
    available,
    list: () => transact('readonly', (store, set) => {
      const req = store.getAll();
      req.onsuccess = () => set(req.result.sort((a, b) => b.savedAt - a.savedAt));
    }),
    async save(name, mode, setup) {
      if (!available) throw new Error(NO_STORAGE);
      if (!Object.hasOwn(LIBRARY_MODES, mode) || !Object.hasOwn(FORMATIONS, setup.formation)) throw new Error('保存できない陣形です');
      const instructions = Object.fromEntries(Object.entries(setup.tactics).filter(([key]) => INSTRUCTIONS.has(key)));
      if (setup.zones !== undefined && !validZones(setup.zones)) throw new Error('ゾーン配置が不正です');
      if (setup.roles !== undefined) { try { normRoles(setup.formation, setup.roles, setup.shape); } catch { throw new Error('役割が不正です'); } }
      const entry = {
        id: Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(16).padStart(8, '0')).join(''),
        name: checkedName(name), savedAt: Date.now(), mode, version: VERSION,
        tactics: checkedInstructions(instructions), formation: setup.formation,
        ...(setup.shape === undefined ? {} : { shape: structuredClone(checkShape(setup.shape)) }),
        zones: setup.zones === undefined ? null : structuredClone(setup.zones),
        roles: setup.roles === undefined ? null : structuredClone(setup.roles),
      };
      return transact('readwrite', (store, set, fail) => {
        const req = store.getAll();
        req.onsuccess = () => {
          if (req.result.length >= LIBRARY_LIMIT) { fail(new Error('ライブラリは30件までです')); return; }
          store.put(entry);
          set(entry);
        };
      });
    },
    async rename(id, value) {
      const name = checkedName(value);
      return transact('readwrite', (store, set, fail) => {
        const req = store.get(id);
        req.onsuccess = () => {
          if (!req.result) { fail(new Error('戦術が見つかりません')); return; }
          store.put({ ...req.result, name });
        };
      });
    },
    remove: (id) => transact('readwrite', (store) => store.delete(id)),
  };
}
