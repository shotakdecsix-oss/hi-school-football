import { assertState } from './check.js';
import { SCHEMA_VERSION } from './state.js';
import { readableSchema, migrateState } from './migrate.js';
export const FORMAT = 'hsf-save';
export const BUNDLE_FORMAT = 'hsf-saves';
const MAX_BYTES = 32 * 1024 * 1024;

// 版が違うセーブ。読み込まない・書き換えない・自動で消さない（削除は利用者の操作だけ）。
export class SaveVersionError extends Error {
  constructor(schema) {
    super(schema > SCHEMA_VERSION ? '新しい版のセーブです。アプリを更新してください' : `この版のセーブは使えません（版 ${schema}）`);
    this.name = 'SaveVersionError'; this.schema = schema; this.newer = schema > SCHEMA_VERSION;
  }
}
export function checkSchema(version) {
  if (!Number.isSafeInteger(version) || version < 1) throw new Error('セーブの版が不正です');
  if (!readableSchema(version, SCHEMA_VERSION)) throw new SaveVersionError(version);
}

// ファイル形式は全体を1つにまとめた形（保存先の熱い側・冷たい側の分割は保存先だけの話）。
export function pack(state) {
  assertState(state);
  const { meta, archive, ...world } = structuredClone(state);
  return { format: FORMAT, schemaVersion: meta.schemaVersion, meta, world, archive };
}
export function unpackRaw(data) {
  if (data?.format !== FORMAT || data.schemaVersion !== data.meta?.schemaVersion ||
      !data.world || !data.archive || Object.hasOwn(data.world, 'meta') || Object.hasOwn(data.world, 'archive')) throw new Error('高校サッカー監督のセーブではありません');
  checkSchema(data.schemaVersion);
  // 版 21 以降は、現在の版まで 1 つずつ移行して返す（版 20 以下は上で「使えません」）。
  return migrateState(structuredClone({ ...data.world, meta: data.meta, archive: data.archive }), SCHEMA_VERSION);
}
export function unpack(data) { return assertState(unpackRaw(data)); }
export function serialize(state) { return JSON.stringify(pack(state)); }
export function deserialize(text) { return unpack(JSON.parse(text)); }

// 全スロットの一括書き出し。slots = [{id, state}]
export function packBundle(slots) {
  return { format: BUNDLE_FORMAT, schemaVersion: SCHEMA_VERSION, slots: slots.map(({ id, state }) => ({ id, data: pack(state) })) };
}
export function unpackBundle(data) {
  if (data?.format !== BUNDLE_FORMAT || !Array.isArray(data.slots)) throw new Error('高校サッカー監督のセーブではありません');
  checkSchema(data.schemaVersion);
  const seen = new Set();
  return data.slots.map(({ id, data: item }) => {
    if (typeof id !== 'string' || seen.has(id)) throw new Error('一括セーブの枠の指定が不正です');
    seen.add(id);
    return { id, state: unpack(item) };
  });
}
// 読み込んだデータが1件か一括かを分けて、状態の一覧にする。
export function statesOf(data) {
  return data?.format === BUNDLE_FORMAT ? unpackBundle(data) : [{ id: null, state: unpack(data) }];
}

async function gzipBlob(text) {
  if (typeof CompressionStream === 'undefined') throw new Error('このブラウザはgzip書き出しに対応していません');
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(stream).arrayBuffer()], { type: 'application/gzip' });
}
export const exportSave = state => gzipBlob(serialize(state));
export const exportBundle = slots => gzipBlob(JSON.stringify(packBundle(slots)));

export async function readSaveFile(file) {
  if (file.size > MAX_BYTES) throw new Error('読み込みファイルが大きすぎます（32MBまで）');
  const magic = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  let stream = file.stream();
  if (magic[0] === 0x1f && magic[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') throw new Error('このブラウザはgzip読み込みに対応していません');
    stream = stream.pipeThrough(new DecompressionStream('gzip'));
  }
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) throw new Error('展開したセーブが大きすぎます（32MBまで）');
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    const data = JSON.parse(text);
    // 版違い・壊れたファイルは保存領域を書き換える前に拒否する。
    statesOf(data);
    return data;
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
