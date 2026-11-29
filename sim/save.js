import { assertState } from './check.js';
import { migrate } from './migrate.js';
import { fillMissingShirtNumbers } from './players.js';
export const FORMAT = 'hsf-save';
export function pack(state) {
  assertState(state);
  const { meta, archive, ...world } = structuredClone(state);
  return { format: FORMAT, schemaVersion: meta.schemaVersion, meta, world, archive };
}
export function unpackRaw(data) {
  if (data?.format !== FORMAT || data.schemaVersion !== data.meta?.schemaVersion ||
      !data.world || !data.archive || Object.hasOwn(data.world, 'meta') || Object.hasOwn(data.world, 'archive')) throw new Error('高校サッカー監督のセーブではありません');
  return structuredClone({ ...data.world, meta: data.meta, archive: data.archive });
}
export function unpack(data) { return assertState(fillMissingShirtNumbers(migrate(unpackRaw(data)))); }
export function serialize(state) { return JSON.stringify(pack(state)); }
export function deserialize(text) { return unpack(JSON.parse(text)); }
export async function exportSave(state) {
  if (typeof CompressionStream === 'undefined') throw new Error('このブラウザはgzip書き出しに対応していません');
  const stream = new Blob([serialize(state)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(stream).arrayBuffer()], { type: 'application/gzip' });
}
export async function readSaveFile(file) {
  if (file.size > 32 * 1024 * 1024) throw new Error('読み込みファイルが大きすぎます（32MBまで）');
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
      if (size > 32 * 1024 * 1024) throw new Error('展開したセーブが大きすぎます（32MBまで）');
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    const data = JSON.parse(text);
    // 新版・壊れたファイルは保存領域を書き換える前に拒否する。
    unpack(data);
    return data;
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
